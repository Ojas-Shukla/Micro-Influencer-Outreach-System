from fastapi import APIRouter, Depends, HTTPException, Request
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.auth import require_dashboard_token
from app.db.models import Influencer
from app.db.session import get_db
from app.repositories.influencer_repository import save_influencers
from app.services.discovery.csv_importer import import_csv_content
from app.services.discovery.youtube_client import (
    YouTubeAPIError,
    fetch_channel_details,
    normalize_channel,
    search_channels,
)
from app.api.schemas.discovery import (
    DiscoveryRequest,
    DiscoveryResponse,
    InstagramDiscoveryRequest,
    InstagramDiscoveryResponse,
    EmailEnrichmentRequest,
    EmailEnrichmentResponse,
)
from app.services.discovery.apify_instagram import (
    ApifyError,
    ApifyInstagramError,
    fetch_instagram_profiles,
)

router = APIRouter(
    prefix="/discovery",
    tags=["discovery"],
    dependencies=[Depends(require_dashboard_token)],
)


@router.post("/import-csv")
async def import_csv(request: Request, db: Session = Depends(get_db)):
    content = await request.body()
    try:
        return import_csv_content(content, db)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


@router.post("/youtube", response_model=DiscoveryResponse)
def discover_youtube(
    request: DiscoveryRequest,
    db: Session = Depends(get_db),
):
    try:
        channel_ids = search_channels(request.query, max_pages=request.pages)
        channels = fetch_channel_details(channel_ids)
    except (YouTubeAPIError, ValueError) as exc:
        raise HTTPException(status_code=502, detail=str(exc)) from exc

    influencers = [
        normalized
        for channel in channels
        if (normalized := normalize_channel(channel)) is not None
    ]
    result = save_influencers(db, influencers)
    return DiscoveryResponse(
        channel_ids=len(channel_ids),
        channel_details=len(channels),
        imported=result["imported"],
        duplicates=result["duplicates"],
    )


@router.post("/instagram/apify", response_model=InstagramDiscoveryResponse)
def discover_instagram_apify(
    request: InstagramDiscoveryRequest,
    db: Session = Depends(get_db),
):
    try:
        influencers = fetch_instagram_profiles(request.usernames)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    except ApifyInstagramError as exc:
        raise HTTPException(status_code=502, detail=str(exc)) from exc

    result = save_influencers(db, influencers)
    return InstagramDiscoveryResponse(
        profiles_received=len(influencers),
        imported=result["imported"],
        duplicates=result["duplicates"],
    )


@router.post("/emails/instagram", response_model=EmailEnrichmentResponse)
def enrich_public_emails(
    request: EmailEnrichmentRequest,
    db: Session = Depends(get_db),
):
    statement = (
        select(Influencer)
        .where(
            Influencer.platform == "instagram",
            Influencer.email.is_(None),
        )
        .order_by(Influencer.id)
        .limit(request.limit + 1)
    )
    candidates = db.scalars(statement).all()
    selected = candidates[:request.limit]
    if not selected:
        return EmailEnrichmentResponse(
            processed=0,
            emails_found=0,
            not_found_or_unavailable=0,
        )

    try:
        profiles = fetch_instagram_profiles(
            [creator.username for creator in selected]
        )
        emails = {
            profile["username"]: profile["email"]
            for profile in profiles
            if profile.get("email")
        }
    except (ApifyError, ValueError) as exc:
        raise HTTPException(status_code=502, detail=str(exc)) from exc

    for creator in selected:
        if email := emails.get(creator.username.lower()):
            creator.email = email
    try:
        db.commit()
    except Exception:
        db.rollback()
        raise

    found_count = sum(bool(emails.get(creator.username.lower())) for creator in selected)
    return EmailEnrichmentResponse(
        processed=len(selected),
        emails_found=found_count,
        not_found_or_unavailable=len(selected) - found_count,
    )
