from fastapi import APIRouter, Depends, Query
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.auth import require_dashboard_token
from app.db.models import Influencer
from app.db.session import get_db
from app.services.filtering.pipeline import process_influencer
from app.api.schemas.influencer import InfluencerResponse

router = APIRouter(
    prefix="/influencers",
    tags=["influencers"],
    dependencies=[Depends(require_dashboard_token)],
)


@router.get("", response_model=list[InfluencerResponse])
def list_influencers(
    search: str = "",
    platform: str | None = None,
    qualification: str | None = None,
    limit: int = Query(default=100, ge=1, le=500),
    db: Session = Depends(get_db),
):
    statement = select(Influencer).order_by(Influencer.id.desc())
    if platform:
        statement = statement.where(Influencer.platform == platform.lower())

    influencers = db.scalars(statement.limit(limit)).all()
    query = search.strip().casefold()
    results = []

    for influencer in influencers:
        profile_text = " ".join(
            str(value or "")
            for value in (
                influencer.username,
                influencer.display_name,
                influencer.niche,
                influencer.bio,
            )
        ).casefold()
        if query and query not in profile_text:
            continue

        result = process_influencer(influencer)
        if qualification and result["overall_status"] != qualification:
            continue

        results.append(
            InfluencerResponse(
                id=influencer.id,
                platform=influencer.platform,
                platform_user_id=influencer.platform_user_id,
                username=influencer.username,
                display_name=influencer.display_name,
                profile_url=influencer.profile_url,
                niche=influencer.niche,
                bio=influencer.bio,
                followers_count=influencer.followers_count,
                following_count=influencer.following_count,
                posts_count=influencer.posts_count,
                avg_likes=influencer.avg_likes,
                avg_comments=influencer.avg_comments,
                engagement_rate=influencer.engagement_rate,
                email=influencer.email,
                location=influencer.location,
                source=influencer.source,
                discovered_at=influencer.discovered_at,
                qualification={
                    key: value
                    for key, value in result.items()
                    if key != "profile"
                },
            )
        )
    return results
