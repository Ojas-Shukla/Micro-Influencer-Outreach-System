from pydantic import BaseModel, Field


class DiscoveryRequest(BaseModel):
    query: str = Field(min_length=1, max_length=200)
    pages: int = Field(default=1, ge=1, le=5)


class DiscoveryResponse(BaseModel):
    channel_ids: int
    channel_details: int
    imported: int
    duplicates: int
