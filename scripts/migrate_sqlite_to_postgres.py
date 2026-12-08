import argparse
from collections.abc import Mapping
from datetime import datetime, timezone
from pathlib import Path

from sqlalchemy import DateTime, Table, create_engine, func, inspect, select, text
from sqlalchemy.engine import Engine

from app.core.config import get_settings
from app.db.base import Base
from app.db import models  # noqa: F401
from app.db.session import normalize_database_url


def normalize_sqlite_row(
    table: Table,
    row: Mapping[str, object],
) -> dict[str, object]:
    values = dict(row)
    for column in table.columns:
        value = values[column.name]
        if (
            isinstance(column.type, DateTime)
            and column.type.timezone
            and isinstance(value, datetime)
            and value.utcoffset() is None
        ):
            values[column.name] = value.replace(tzinfo=timezone.utc)
    return values


def copy_sqlite_data(
    source_engine: Engine,
    target_engine: Engine,
) -> dict[str, int]:
    if source_engine.dialect.name != "sqlite":
        raise ValueError("The source database must be SQLite.")

    tables = Base.metadata.sorted_tables
    source_tables = set(inspect(source_engine).get_table_names())
    missing_tables = {table.name for table in tables} - source_tables
    if missing_tables:
        raise ValueError(
            "SQLite database is missing application tables: "
            + ", ".join(sorted(missing_tables))
        )

    Base.metadata.create_all(target_engine)

    with source_engine.connect() as source, target_engine.begin() as target:
        occupied_tables = [
            table.name
            for table in tables
            if target.execute(
                select(*table.primary_key.columns).limit(1)
            ).first()
        ]
        if occupied_tables:
            raise ValueError(
                "Target database tables must be empty: "
                + ", ".join(occupied_tables)
            )

        copied_counts = {}
        for table in tables:
            rows = source.execute(select(table)).mappings()
            copied = 0
            while batch := rows.fetchmany(500):
                target.execute(
                    table.insert(),
                    [normalize_sqlite_row(table, row) for row in batch],
                )
                copied += len(batch)
            copied_counts[table.name] = copied

        if target_engine.dialect.name == "postgresql":
            for table in tables:
                for column in table.primary_key.columns:
                    max_id = target.scalar(select(func.max(column)))
                    if max_id is not None:
                        target.execute(
                            text(
                                "SELECT setval("
                                "pg_get_serial_sequence(:table_name, :column_name), "
                                ":max_id, true)"
                            ),
                            {
                                "table_name": table.name,
                                "column_name": column.name,
                                "max_id": max_id,
                            },
                        )

    return copied_counts


def main() -> None:
    parser = argparse.ArgumentParser(
        description="Copy the application data from SQLite to PostgreSQL."
    )
    parser.add_argument(
        "--source",
        type=Path,
        default=Path("data/micro_influencer.db"),
        help="Path to the source SQLite database.",
    )
    args = parser.parse_args()
    if not args.source.is_file():
        parser.error(f"SQLite database not found: {args.source}")

    target_url = normalize_database_url(get_settings().database_url)
    target_engine = create_engine(target_url, pool_pre_ping=True)
    if target_engine.dialect.name != "postgresql":
        target_engine.dispose()
        parser.error("DATABASE_URL must point to a PostgreSQL database.")

    source_engine = create_engine(
        f"sqlite:///{args.source.resolve().as_posix()}"
    )
    try:
        counts = copy_sqlite_data(source_engine, target_engine)
    finally:
        source_engine.dispose()
        target_engine.dispose()

    print(
        "Copied rows: "
        + ", ".join(
            f"{table}={count}" for table, count in counts.items()
        )
    )


if __name__ == "__main__":
    main()
