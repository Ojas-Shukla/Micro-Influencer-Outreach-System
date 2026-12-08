import re
from urllib.parse import quote

import httpx

from app.core.config import get_settings

APIFY_API_BASE = "https://api.apify.com/v2"
EMAIL_PATTERN = re.compile(r"[^@\s]+@[^@\s]+\.[^@\s]+")


class ApifyError(Exception):
    """Raised when Apify cannot return scraper results."""


class ApifyInstagramError(ApifyError):
    """Raised when Apify cannot return Instagram profile data."""


def normalize_username(value: str) -> str:
    value = value.strip()
    marker = "instagram.com/"
    index = value.lower().find(marker)
    if index >= 0:
        value = value[index + len(marker):].split("?", 1)[0]
    return value.strip("/@ ")


def normalize_profile(profile: dict) -> dict | None:
    username = profile.get("username") or profile.get("userName")
    if not username:
        return None
    username = normalize_username(str(username))
    if not username:
        return None

    bio = profile.get("biography") or profile.get("bio") or ""
    explicit_email = (
        profile.get("publicEmail")
        or profile.get("email")
        or profile.get("businessEmail")
    )
    email = str(explicit_email).strip().lower() if explicit_email else None
    if email and not EMAIL_PATTERN.fullmatch(email):
        email = None

    followers = profile.get("followersCount", profile.get("followers"))
    following = profile.get("followsCount", profile.get("following"))
    posts = profile.get("postsCount", profile.get("posts"))
    category = (
        profile.get("businessCategoryName")
        or profile.get("businessCategory")
        or profile.get("categoryName")
        or profile.get("category")
    )
    url = profile.get("url") or profile.get("profileUrl")

    return {
        "platform": "instagram",
        "platform_user_id": str(profile.get("id") or profile.get("userId") or "") or None,
        "username": username.lower(),
        "display_name": profile.get("fullName") or profile.get("name") or username,
        "profile_url": url or f"https://www.instagram.com/{username}/",
        "niche": str(category).strip()[:100] if category else None,
        "bio": str(bio).strip()[:1000] or None,
        "followers_count": _optional_int(followers),
        "following_count": _optional_int(following),
        "posts_count": _optional_int(posts),
        # A profile-only response does not provide enough evidence to infer engagement.
        "avg_likes": None,
        "avg_comments": None,
        "engagement_rate": None,
        "email": email,
        "location": None,
        "is_verified": bool(profile.get("verified", profile.get("isVerified", False))),
        "source": "apify_instagram_profile_scraper",
    }


def _optional_int(value):
    try:
        number = int(value)
        return number if number >= 0 else None
    except (TypeError, ValueError):
        return None


def fetch_instagram_profiles(usernames: list[str]) -> list[dict]:
    settings = get_settings()
    if not settings.apify_api_token:
        raise ApifyInstagramError(
            "APIFY_API_TOKEN is missing. Add it to the backend environment."
        )

    cleaned = list(dict.fromkeys(filter(None, (normalize_username(x) for x in usernames))))
    if not cleaned:
        raise ValueError("Enter at least one Instagram username or profile URL.")

    actor_id = quote(settings.apify_instagram_actor_id, safe="~")
    url = f"{APIFY_API_BASE}/acts/{actor_id}/run-sync-get-dataset-items"
    try:
        response = httpx.post(
            url,
            headers={"Authorization": f"Bearer {settings.apify_api_token}"},
            json={
                "usernames": cleaned,
                "includeContacts": True,
                "includeAbout": False,
                "includeRelated": False,
            },
            timeout=300.0,
        )
        response.raise_for_status()
        items = response.json()
    except httpx.TimeoutException as exc:
        raise ApifyInstagramError("Apify profile lookup timed out.") from exc
    except httpx.HTTPStatusError as exc:
        code = exc.response.status_code
        raise ApifyInstagramError(
            f"Apify profile lookup failed (HTTP {code}). Check the token, actor access, and usage limits."
        ) from exc
    except (httpx.RequestError, ValueError) as exc:
        raise ApifyInstagramError("Could not retrieve profile results from Apify.") from exc

    if not isinstance(items, list):
        raise ApifyInstagramError("Apify returned an unexpected dataset format.")
    return [record for item in items if (record := normalize_profile(item))]
