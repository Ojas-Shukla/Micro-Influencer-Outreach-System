from fastapi import APIRouter, Depends
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.auth import require_dashboard_token
from app.db.models import Influencer
from app.db.session import get_db
from app.services.filtering.pipeline import process_influencer
from app.api.responses import csv_response
from app.api.routes.outreach import list_outreach_logs

router = APIRouter(
    prefix="/exports",
    tags=["exports"],
    dependencies=[Depends(require_dashboard_token)],
)


@router.get("/influencers")
def export_influencers(db: Session = Depends(get_db)):
    influencers = db.scalars(
        select(Influencer).order_by(Influencer.id)
    ).all()
    rows = []
    for influencer in influencers:
        rows.append(
            {
                "id": influencer.id,
                "platform": influencer.platform,
                "username": influencer.username,
                "display_name": influencer.display_name,
                "profile_url": influencer.profile_url,
                "niche": influencer.niche,
                "followers_count": influencer.followers_count,
                "engagement_rate": influencer.engagement_rate,
                "email": influencer.email,
                "source": influencer.source,
                "qualification": process_influencer(influencer)["overall_status"],
            }
        )
    return csv_response(rows, "influencers.csv")


@router.get("/outreach")
def export_outreach(db: Session = Depends(get_db)):
    logs = list_outreach_logs(limit=500, db=db)
    rows = [log.model_dump(mode="json") for log in logs]
    return csv_response(rows, "outreach_history.csv")
