from fastapi import APIRouter

router = APIRouter(tags=["system"])


@router.get("/")
def home() -> dict[str, str]:
    return {"message": "Micro Influencer Outreach System", "status": "Running"}


@router.get("/health")
def health_check() -> dict[str, str]:
    return {"status": "healthy"}
