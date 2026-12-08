from fastapi import APIRouter, Depends, HTTPException, Request
from sqlalchemy.orm import Session

from app.core.auth import require_dashboard_token
from app.db.session import get_db
from app.repositories.influencer_repository import save_influencers
from app.services.discovery.csv_importer import import_csv_content
from app.services.discovery.youtube_client import (
    YouTubeAPIError,
    fetch_channel_details,
    normalize_channel,
    search_channels,
)
from app.api.schemas.discovery import DiscoveryRequest, DiscoveryResponse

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
