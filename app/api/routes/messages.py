from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.auth import require_dashboard_token
from app.db.models import Campaign, Influencer, OutreachLog, OutreachMessage
from app.db.session import get_db
from app.services.filtering.pipeline import process_influencer
from app.services.filtering.rules import TARGET_NICHE
from app.services.llm.exceptions import (
    LLMConfigurationError,
    LLMProviderError,
    MessageValidationError,
)
from app.services.llm.generation import (
    approve_outreach_message,
    generate_messages_for_qualified_influencers,
)
from app.api.schemas.influencer import InfluencerSummary
from app.api.schemas.message import (
    GenerationResponse,
    MessageResponse,
    MessageUpdate,
    MessageWithInfluencerResponse,
)

router = APIRouter(tags=["messages"], dependencies=[Depends(require_dashboard_token)])


@router.get("/messages", response_model=list[MessageWithInfluencerResponse])
def list_messages(
    campaign_id: int | None = None,
    db: Session = Depends(get_db),
):
    statement = (
        select(OutreachMessage, Influencer)
        .join(Influencer, Influencer.id == OutreachMessage.influencer_id)
        .order_by(OutreachMessage.created_at.desc())
    )
    if campaign_id is not None:
        statement = statement.where(
            OutreachMessage.campaign_id == campaign_id
        )

    return [
        MessageWithInfluencerResponse(
            **MessageResponse.model_validate(message).model_dump(),
            influencer=InfluencerSummary(
                id=influencer.id,
                username=influencer.username,
                display_name=influencer.display_name,
                email=influencer.email,
                profile_url=influencer.profile_url,
            ),
        )
        for message, influencer in db.execute(statement).all()
    ]


@router.patch("/messages/{message_id}", response_model=MessageResponse)
def update_message(
    message_id: int,
    request: MessageUpdate,
    db: Session = Depends(get_db),
):
    message = db.get(OutreachMessage, message_id)
    if message is None:
        raise HTTPException(status_code=404, detail="Message not found.")
    if message.status != "draft":
        raise HTTPException(
            status_code=409,
            detail="Only draft messages can be edited.",
        )
    if message.channel == "email" and not (request.subject or "").strip():
        raise HTTPException(
            status_code=400,
            detail="Email subject cannot be empty.",
        )

    message.body = request.body.strip()
    if message.channel == "email":
        message.subject = (request.subject or "").strip()
    db.add(
        OutreachLog(
            message_id=message.id,
            event_type="edited",
            details="Message edited through the authenticated API.",
        )
    )
    db.commit()
    db.refresh(message)
    return message


@router.post(
    "/campaigns/{campaign_id}/messages/generate",
    response_model=GenerationResponse,
)
def generate_campaign_messages(
    campaign_id: int,
    db: Session = Depends(get_db),
):
    campaign = db.get(Campaign, campaign_id)
    if campaign is None:
        raise HTTPException(status_code=404, detail="Campaign not found.")
    if campaign.niche.casefold() != TARGET_NICHE.casefold():
        raise HTTPException(
            status_code=400,
            detail=f"Only the '{TARGET_NICHE}' niche is currently supported.",
        )

    qualified = [
        influencer
        for influencer in db.scalars(select(Influencer)).all()
        if process_influencer(influencer)["overall_status"] == "accepted"
    ]
    try:
        messages = generate_messages_for_qualified_influencers(
            db,
            campaign,
            qualified,
        )
    except LLMConfigurationError as exc:
        raise HTTPException(status_code=503, detail=str(exc)) from exc
    except (LLMProviderError, MessageValidationError) as exc:
        raise HTTPException(status_code=502, detail=str(exc)) from exc
    return GenerationResponse(messages=messages)


@router.post("/messages/{message_id}/approve", response_model=MessageResponse)
def approve_message(message_id: int, db: Session = Depends(get_db)):
    try:
        return approve_outreach_message(db, message_id)
    except LookupError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc
    except ValueError as exc:
        raise HTTPException(status_code=409, detail=str(exc)) from exc
