from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.auth import require_dashboard_token
from app.db.models import Campaign
from app.db.session import get_db
from app.services.filtering.rules import TARGET_NICHE
from app.api.schemas.campaign import CampaignCreate, CampaignResponse

router = APIRouter(
    prefix="/campaigns",
    tags=["campaigns"],
    dependencies=[Depends(require_dashboard_token)],
)


@router.get("", response_model=list[CampaignResponse])
def list_campaigns(db: Session = Depends(get_db)):
    return db.scalars(
        select(Campaign).order_by(Campaign.created_at.desc())
    ).all()


@router.post("", response_model=CampaignResponse, status_code=201)
def create_campaign(request: CampaignCreate, db: Session = Depends(get_db)):
    if request.niche.strip().casefold() != TARGET_NICHE.casefold():
        raise HTTPException(
            status_code=400,
            detail=f"Only the '{TARGET_NICHE}' niche is currently supported.",
        )

    campaign = Campaign(
        name=request.name.strip(),
        niche=TARGET_NICHE,
        description=request.description.strip() if request.description else None,
    )
    db.add(campaign)
    db.commit()
    db.refresh(campaign)
    return campaign
