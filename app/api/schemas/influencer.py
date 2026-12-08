from datetime import datetime
from typing import Any

from pydantic import BaseModel, ConfigDict


class InfluencerResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    platform: str
    platform_user_id: str | None
    username: str
    display_name: str | None
    profile_url: str | None
    niche: str | None
    bio: str | None
    followers_count: int | None
    following_count: int | None
    posts_count: int | None
    avg_likes: float | None
    avg_comments: float | None
    engagement_rate: float | None
    email: str | None
    location: str | None
    source: str | None
    discovered_at: datetime
    qualification: dict[str, Any]


class InfluencerSummary(BaseModel):
    id: int
    username: str
    display_name: str | None
    email: str | None
    profile_url: str | None
