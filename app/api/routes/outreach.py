from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.auth import require_dashboard_token
from app.db.models import Campaign, Influencer, OutreachLog, OutreachMessage
from app.db.session import get_db
from app.services.outreach.exceptions import (
    DuplicateOutreachError,
    OutreachConfigurationError,
    OutreachDeliveryError,
    OutreachOutcomeUnknown,
)
from app.services.outreach.service import (
    approve_and_send_email,
    dry_run_outreach_message,
    mark_instagram_dm_sent,
    reconcile_delivery,
)
from app.api.schemas.message import MessageResponse
from app.api.schemas.outreach import OutreachLogResponse, ReconcileRequest

router = APIRouter(
    prefix="/outreach",
    tags=["outreach"],
    dependencies=[Depends(require_dashboard_token)],
)


@router.post("/{message_id}/dry-run", response_model=MessageResponse)
def dry_run_message(message_id: int, db: Session = Depends(get_db)):
    try:
        return dry_run_outreach_message(db, message_id)
    except LookupError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc
    except DuplicateOutreachError as exc:
        raise HTTPException(status_code=409, detail=str(exc)) from exc
    except ValueError as exc:
        raise HTTPException(status_code=409, detail=str(exc)) from exc


@router.post("/{message_id}/send", response_model=MessageResponse)
def send_message(message_id: int, db: Session = Depends(get_db)):
    try:
        return approve_and_send_email(db, message_id)
    except LookupError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc
    except DuplicateOutreachError as exc:
        raise HTTPException(status_code=409, detail=str(exc)) from exc
    except ValueError as exc:
        raise HTTPException(status_code=409, detail=str(exc)) from exc
    except OutreachConfigurationError as exc:
        raise HTTPException(status_code=503, detail=str(exc)) from exc
    except OutreachDeliveryError as exc:
        raise HTTPException(status_code=502, detail=str(exc)) from exc
    except OutreachOutcomeUnknown as exc:
        raise HTTPException(status_code=503, detail=str(exc)) from exc


@router.post("/{message_id}/mark-dm-sent", response_model=MessageResponse)
def mark_dm_sent(message_id: int, db: Session = Depends(get_db)):
    try:
        return mark_instagram_dm_sent(db, message_id)
    except LookupError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc
    except DuplicateOutreachError as exc:
        raise HTTPException(status_code=409, detail=str(exc)) from exc
    except ValueError as exc:
        raise HTTPException(status_code=409, detail=str(exc)) from exc


@router.post("/{message_id}/reconcile", response_model=MessageResponse)
def reconcile_message(
    message_id: int,
    request: ReconcileRequest,
    db: Session = Depends(get_db),
):
    try:
        return reconcile_delivery(
            db,
            message_id,
            confirmed_not_sent=request.confirmed_not_sent,
        )
    except LookupError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc
    except ValueError as exc:
        raise HTTPException(status_code=409, detail=str(exc)) from exc


@router.get("/logs", response_model=list[OutreachLogResponse])
def list_outreach_logs(
    limit: int = Query(default=100, ge=1, le=500),
    db: Session = Depends(get_db),
):
    rows = db.execute(
        select(OutreachLog, OutreachMessage, Influencer, Campaign)
        .join(OutreachMessage, OutreachMessage.id == OutreachLog.message_id)
        .join(Influencer, Influencer.id == OutreachMessage.influencer_id)
        .join(Campaign, Campaign.id == OutreachMessage.campaign_id)
        .order_by(OutreachLog.created_at.desc(), OutreachLog.id.desc())
        .limit(limit)
    ).all()

    return [
        OutreachLogResponse(
            id=log.id,
            message_id=message.id,
            event_type=log.event_type,
            details=log.details,
            created_at=log.created_at,
            campaign=campaign.name,
            creator=influencer.display_name or influencer.username,
            channel=message.channel,
            message_status=message.status,
        )
        for log, message, influencer, campaign in rows
    ]
