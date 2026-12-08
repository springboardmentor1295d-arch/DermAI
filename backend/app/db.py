"""Database engine and session setup (SQLAlchemy 2.x)."""
from sqlalchemy import create_engine, event, inspect, text
from sqlalchemy.engine import Engine
from sqlalchemy.orm import DeclarativeBase, sessionmaker


class Base(DeclarativeBase):
    pass


def make_engine(url: str) -> Engine:
    kwargs = {}
    if url.startswith("sqlite"):
        kwargs["connect_args"] = {"check_same_thread": False}
    engine = create_engine(url, **kwargs)
    if url.startswith("sqlite"):
        @event.listens_for(engine, "connect")
        def _enable_foreign_keys(dbapi_connection, _record):  # SQLite ignores foreign keys unless asked
            cursor = dbapi_connection.cursor()
            cursor.execute("PRAGMA foreign_keys=ON")
            cursor.close()
    return engine


def make_session_factory(engine: Engine) -> sessionmaker:
    return sessionmaker(bind=engine, autoflush=False, expire_on_commit=False)


def upgrade_schema(engine: Engine) -> None:
    """Add columns that newer code expects to a database created by an older version.

    `create_all` only creates MISSING tables, never new columns, so an existing development database would otherwise
    fail. This is a deliberately tiny stand-in for a migration tool (Alembic is a later decision). It is safe to run
    on every start: it does nothing when the columns already exist.
    """
    inspector = inspect(engine)
    tables = inspector.get_table_names()
    with engine.begin() as conn:
        if "case_images" in tables:
            existing = {c["name"] for c in inspector.get_columns("case_images")}
            wanted = {
                "quality_status": "VARCHAR(24)",
                "quality_json": "JSON",
                "heatmap_storage_key": "VARCHAR(255)"
            }
            for name, ddl_type in wanted.items():
                if name not in existing:
                    conn.execute(text(f"ALTER TABLE case_images ADD COLUMN {name} {ddl_type}"))

        if "predictions" in tables:
            existing_pred = {c["name"] for c in inspector.get_columns("predictions")}
            wanted_pred = {
                "all_probabilities": "JSON",
                "risk_triage_json": "JSON"
            }
            for name, ddl_type in wanted_pred.items():
                if name not in existing_pred:
                    conn.execute(text(f"ALTER TABLE predictions ADD COLUMN {name} {ddl_type}"))

        if "case_reports" in tables:
            existing_rep = {c["name"] for c in inspector.get_columns("case_reports")}
            wanted_rep = {
                "educational_content_json": "JSON",
                "llm_explanation_json": "JSON"
            }
            for name, ddl_type in wanted_rep.items():
                if name not in existing_rep:
                    conn.execute(text(f"ALTER TABLE case_reports ADD COLUMN {name} {ddl_type}"))
