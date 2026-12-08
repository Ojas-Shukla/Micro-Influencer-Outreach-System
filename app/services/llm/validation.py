import re
from collections.abc import Mapping, Sequence
from typing import Any

from pydantic import BaseModel, ConfigDict, Field

from app.services.llm.exceptions import MessageValidationError

WORD_PATTERN = re.compile(r"\b[\w]+(?:['’][\w]+)?\b", re.UNICODE)
NUMBER_PATTERN = re.compile(r"\b\d+(?:[,.]\d+)*%?\b")
PLACEHOLDER_PATTERN = re.compile(
    r"\[[^\]]+\]|\b(?:insert name|creator name|brand name|tbd)\b",
    re.IGNORECASE,
)
NON_PERSONALIZATION_WORDS = {
    "about",
    "after",
    "because",
    "brand",
    "campaign",
    "collaboration",
    "creator",
    "content",
    "could",
    "from",
    "have",
    "into",
    "love",
    "message",
    "would",
    "your",
}


class GeneratedOutreach(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)

    email_subject: str = Field(min_length=1, max_length=300)
    email_body: str = Field(min_length=1, max_length=3000)
    instagram_dm: str = Field(min_length=1, max_length=1000)


def _value(source: Any, key: str) -> Any:
    if isinstance(source, Mapping):
        return source.get(key)
    return getattr(source, key, None)


def build_profile_context(
    source: Any,
    fields: Sequence[str],
) -> dict[str, Any]:
    context: dict[str, Any] = {}
    for field in fields:
        value = _value(source, field)
        if value is not None and str(value).strip():
            context[field] = str(value).strip()
    return context


def word_count(text: str) -> int:
    return len(WORD_PATTERN.findall(text))


def validate_message_grounding(
    messages: GeneratedOutreach,
    profile_context: dict[str, Any],
    campaign_context: dict[str, Any],
) -> None:
    profile_text = " ".join(str(value) for value in profile_context.values())
    campaign_text = " ".join(str(value) for value in campaign_context.values())
    allowed_numbers = set(NUMBER_PATTERN.findall(profile_text + campaign_text))
    identity = str(
        profile_context.get("display_name")
        or profile_context.get("username")
        or ""
    )
    identity_terms = {
        token.casefold()
        for token in WORD_PATTERN.findall(identity)
        if len(token) > 1
    }
    profile_fact_text = " ".join(
        str(profile_context[field])
        for field in ("niche", "bio", "location")
        if field in profile_context
    )
    profile_terms = {
        token.casefold()
        for token in WORD_PATTERN.findall(profile_fact_text)
        if len(token) > 3
        and token.casefold() not in NON_PERSONALIZATION_WORDS
    }

    if not identity_terms or not profile_terms:
        raise MessageValidationError(
            "A creator name and usable profile evidence are required "
            "for personalized outreach."
        )

    for label, text in (
        ("email subject", messages.email_subject),
        ("email body", messages.email_body),
        ("Instagram DM", messages.instagram_dm),
    ):
        if PLACEHOLDER_PATTERN.search(text):
            raise MessageValidationError(
                f"The generated {label} contains an unresolved placeholder."
            )
        terms = {token.casefold() for token in WORD_PATTERN.findall(text)}
        if not terms.intersection(identity_terms):
            raise MessageValidationError(
                f"The generated {label} does not identify the creator."
            )

    for label, text in (
        ("email body", messages.email_body),
        ("Instagram DM", messages.instagram_dm),
    ):
        terms = {token.casefold() for token in WORD_PATTERN.findall(text)}
        if not terms.intersection(profile_terms):
            raise MessageValidationError(
                f"The generated {label} is not grounded in a supplied "
                "creator profile fact."
            )
        unsupported_numbers = (
            set(NUMBER_PATTERN.findall(text)) - allowed_numbers
        )
        if unsupported_numbers:
            raise MessageValidationError(
                f"The generated {label} contains unsupported numeric claims."
            )
