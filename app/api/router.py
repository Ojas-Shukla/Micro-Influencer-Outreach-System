from fastapi import APIRouter

from app.api.routes import (
    campaigns,
    discovery,
    exports,
    health,
    influencers,
    messages,
    outreach,
)

api_router = APIRouter()

api_router.include_router(health.router)
api_router.include_router(discovery.router)
api_router.include_router(influencers.router)
api_router.include_router(campaigns.router)
api_router.include_router(messages.router)
api_router.include_router(outreach.router)
api_router.include_router(exports.router)
