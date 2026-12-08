from datetime import datetime

from pydantic import BaseModel, ConfigDict, Field

from app.api.schemas.influencer import InfluencerSummary


class MessageResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    influencer_id: int
    campaign_id: int
    channel: str
    subject: str | None
    body: str
    status: str
    created_at: datetime
    approved_at: datetime | None
    sent_at: datetime | None


class MessageWithInfluencerResponse(MessageResponse):
    influencer: InfluencerSummary


class GenerationResponse(BaseModel):
    messages: list[MessageResponse]


class MessageUpdate(BaseModel):
    subject: str | None = Field(default=None, max_length=300)
    body: str = Field(min_length=1, max_length=3000)
