from pydantic import BaseModel, Field


class DiscoveryRequest(BaseModel):
    query: str = Field(min_length=1, max_length=200)
    pages: int = Field(default=1, ge=1, le=5)


class DiscoveryResponse(BaseModel):
    channel_ids: int
    channel_details: int
    imported: int
    duplicates: int


class InstagramDiscoveryRequest(BaseModel):
    usernames: list[str] = Field(min_length=1, max_length=100)


class InstagramDiscoveryResponse(BaseModel):
    profiles_received: int
    imported: int
    duplicates: int


class EmailEnrichmentRequest(BaseModel):
    limit: int = Field(default=100, ge=1, le=100)


class EmailEnrichmentResponse(BaseModel):
    processed: int
    emails_found: int
    not_found_or_unavailable: int
