from datetime import datetime

from pydantic import BaseModel


class ReconcileRequest(BaseModel):
    confirmed_not_sent: bool = False


class OutreachLogResponse(BaseModel):
    id: int
    message_id: int
    event_type: str
    details: str | None
    created_at: datetime
    campaign: str
    creator: str
    channel: str
    message_status: str
