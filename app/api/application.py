from contextlib import asynccontextmanager

from fastapi import FastAPI

from app.api.router import api_router
from app.db.base import Base
from app.db.session import engine


@asynccontextmanager
async def lifespan(_: FastAPI):
    Base.metadata.create_all(bind=engine)
    yield


def create_app() -> FastAPI:
    app = FastAPI(
        title="Micro Influencer Outreach API",
        description="Local API for discovery, review, and outreach tracking.",
        version="1.0.0",
        lifespan=lifespan,
    )
    app.include_router(api_router)
    return app
