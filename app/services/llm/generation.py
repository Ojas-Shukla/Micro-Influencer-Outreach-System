import json
from datetime import datetime, timezone
from typing import Any

from pydantic import ValidationError
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.db.models.campaign import Campaign
from app.db.models.influencer import Influencer
from app.db.models.outreach_log import OutreachLog
from app.db.models.outreach_message import OutreachMessage
from app.services.llm.base import LLMProvider
from app.services.llm.exceptions import MessageValidationError
from app.services.llm.factory import create_llm_provider
from app.services.llm.prompts.prompt_builder import build_prompts
from app.services.llm.validation import (
    GeneratedOutreach,
    build_profile_context,
    validate_message_grounding,
    word_count,
)

PROMPT_VERSION = "outreach-v1"


def generate_messages(
    influencer: Any,
    campaign: Any,
    provider: LLMProvider | None = None,
) -> GeneratedOutreach:
    profile_context = build_profile_context(
        influencer,
        (
            "display_name",
            "username",
            "platform",
            "niche",
            "bio",
            "location",
        ),
    )
    campaign_context = build_profile_context(
        campaign,
        ("name", "niche", "description"),
    )
    system_prompt, user_prompt = build_prompts(
        campaign=campaign_context,
        profile=profile_context,
    )
    selected_provider = provider or create_llm_provider()

    try:
        generated = GeneratedOutreach.model_validate_json(
            selected_provider.generate(system_prompt, user_prompt)
        )
    except (ValidationError, TypeError) as exc:
        raise MessageValidationError(
            "The provider response did not match the required JSON schema."
        ) from exc
    except json.JSONDecodeError as exc:
        raise MessageValidationError(
            "The provider response was not valid JSON."
        ) from exc

    email_words = word_count(generated.email_body)
    if not 60 <= email_words <= 90:
        raise MessageValidationError(
            f"The email body must contain 60-90 words; got {email_words}."
        )

    dm_words = word_count(generated.instagram_dm)
    if not 15 <= dm_words <= 30:
        raise MessageValidationError(
            f"The Instagram DM must contain 15-30 words; got {dm_words}."
        )

    validate_message_grounding(
        generated,
        profile_context,
        campaign_context,
    )
    return generated


def generate_messages_for_qualified_influencers(
    db: Session,
    campaign: Campaign,
    influencers: list[Influencer],
    provider: LLMProvider | None = None,
) -> list[OutreachMessage]:
    """Create validated, review-required drafts for qualified creators."""
    messages: list[OutreachMessage] = []
    try:
        selected_provider = provider
        for influencer in influencers:
            existing = db.scalars(
                select(OutreachMessage).where(
                    OutreachMessage.campaign_id == campaign.id,
                    OutreachMessage.influencer_id == influencer.id,
                )
            ).all()
            existing_by_channel = {
                message.channel: message for message in existing
            }
            email = existing_by_channel.get("email")
            dm = existing_by_channel.get("instagram_dm")

            new_messages: list[OutreachMessage] = []
            if email is None or dm is None:
                if selected_provider is None:
                    selected_provider = create_llm_provider()
                generated = generate_messages(
                    influencer,
                    campaign,
                    selected_provider,
                )
                if email is None:
                    email = OutreachMessage(
                        influencer_id=influencer.id,
                        campaign_id=campaign.id,
                        channel="email",
                        subject=generated.email_subject,
                        body=generated.email_body,
                        status="draft",
                    )
                    db.add(email)
                    new_messages.append(email)
                if dm is None:
                    dm = OutreachMessage(
                        influencer_id=influencer.id,
                        campaign_id=campaign.id,
                        channel="instagram_dm",
                        body=generated.instagram_dm,
                        status="draft",
                    )
                    db.add(dm)
                    new_messages.append(dm)
                db.flush()
                audit_details = json.dumps(
                    {
                        "provider": type(selected_provider).__name__,
                        "model": getattr(selected_provider, "model", None),
                        "prompt_version": PROMPT_VERSION,
                    },
                    sort_keys=True,
                )
                for message in new_messages:
                    db.add(
                        OutreachLog(
                            message_id=message.id,
                            event_type="generated",
                            details=audit_details,
                        )
                    )

            messages.extend((email, dm))

        db.commit()
        return messages
    except Exception:
        db.rollback()
        raise


def approve_outreach_message(
    db: Session,
    message_id: int,
) -> OutreachMessage:
    message = db.get(OutreachMessage, message_id)
    if message is None:
        raise LookupError(f"Outreach message {message_id} was not found.")
    if message.status == "approved":
        return message
    if message.status != "draft":
        raise ValueError(
            f"Cannot approve an outreach message in '{message.status}' status."
        )

    message.status = "approved"
    message.approved_at = datetime.now(timezone.utc)
    db.add(
        OutreachLog(
            message_id=message.id,
            event_type="approved",
        )
    )
    db.commit()
    db.refresh(message)
    return message
