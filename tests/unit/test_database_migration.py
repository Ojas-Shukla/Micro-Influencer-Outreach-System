from datetime import datetime, timezone

import pytest
from sqlalchemy import create_engine, select
from sqlalchemy.orm import Session

from app.db.base import Base
from app.db.models import (
    Campaign,
    Influencer,
    OutreachLog,
    OutreachMessage,
)
from scripts.migrate_sqlite_to_postgres import (
    copy_sqlite_data,
    normalize_sqlite_row,
)


def test_normalize_sqlite_row_marks_utc_timestamps_as_utc():
    timestamp = datetime(2025, 1, 1)

    row = normalize_sqlite_row(
        Campaign.__table__,
        {
            "id": 1,
            "name": "Launch",
            "niche": "fitness",
            "description": None,
            "status": "draft",
            "created_at": timestamp,
        },
    )

    assert row["created_at"] == timestamp.replace(tzinfo=timezone.utc)


def test_copy_sqlite_data_preserves_ids_and_relationships(tmp_path):
    source_engine = create_engine(
        f"sqlite:///{tmp_path / 'source.db'}"
    )
    target_engine = create_engine(
        f"sqlite:///{tmp_path / 'target.db'}"
    )
    Base.metadata.create_all(source_engine)

    with Session(source_engine) as session:
        campaign = Campaign(id=15, name="Launch", niche="fitness")
        influencer = Influencer(
            id=27,
            platform="youtube",
            username="creator",
        )
        session.add_all((campaign, influencer))
        session.flush()
        message = OutreachMessage(
            id=39,
            campaign_id=campaign.id,
            influencer_id=influencer.id,
            channel="email",
            body="Hello",
        )
        session.add(message)
        session.flush()
        session.add(
            OutreachLog(
                id=51,
                message_id=message.id,
                event_type="created",
            )
        )
        session.commit()

    counts = copy_sqlite_data(source_engine, target_engine)

    with Session(target_engine) as session:
        message = session.scalar(
            select(OutreachMessage).where(OutreachMessage.id == 39)
        )
        log = session.scalar(
            select(OutreachLog).where(OutreachLog.id == 51)
        )

        assert message is not None
        assert message.campaign_id == 15
        assert message.influencer_id == 27
        assert log is not None
        assert log.message_id == message.id

    assert counts == {
        "campaigns": 1,
        "influencers": 1,
        "outreach_messages": 1,
        "outreach_logs": 1,
    }
    source_engine.dispose()
    target_engine.dispose()


def test_copy_sqlite_data_refuses_to_overwrite_target(tmp_path):
    source_engine = create_engine(
        f"sqlite:///{tmp_path / 'source.db'}"
    )
    target_engine = create_engine(
        f"sqlite:///{tmp_path / 'target.db'}"
    )
    Base.metadata.create_all(source_engine)
    Base.metadata.create_all(target_engine)

    with Session(target_engine) as session:
        session.add(Campaign(name="Existing", niche="fitness"))
        session.commit()

    with pytest.raises(ValueError, match="Target database tables must be empty"):
        copy_sqlite_data(source_engine, target_engine)

    source_engine.dispose()
    target_engine.dispose()
