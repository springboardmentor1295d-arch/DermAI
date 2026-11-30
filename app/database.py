from collections.abc import Generator

from sqlalchemy import create_engine
from sqlalchemy.orm import DeclarativeBase, Session, sessionmaker

from app.config import BACKEND_ROOT, settings

connect_args = {}
db_url = settings.database_url
if db_url.startswith("sqlite"):
    connect_args = {"check_same_thread": False}
    if db_url.startswith("sqlite:///./"):
        db_path = (BACKEND_ROOT / db_url.replace("sqlite:///./", "")).resolve()
        db_url = f"sqlite:///{db_path.as_posix()}"

engine = create_engine(db_url, connect_args=connect_args)
SessionLocal = sessionmaker(bind=engine, autoflush=False, autocommit=False)


class Base(DeclarativeBase):
    pass


def auto_migrate():
    """Ensure newly introduced profile and audit columns exist in SQLite tables."""
    try:
        with engine.connect() as conn:
            # 1. users table
            res = conn.exec_driver_sql("PRAGMA table_info(users)").fetchall()
            user_cols = [r[1] for r in res] if res else []
            if user_cols:
                if "full_name" not in user_cols:
                    conn.exec_driver_sql("ALTER TABLE users ADD COLUMN full_name VARCHAR(255)")
                if "age" not in user_cols:
                    conn.exec_driver_sql("ALTER TABLE users ADD COLUMN age INTEGER")
                if "gender" not in user_cols:
                    conn.exec_driver_sql("ALTER TABLE users ADD COLUMN gender VARCHAR(32)")
                if "doctor_id" not in user_cols:
                    conn.exec_driver_sql("ALTER TABLE users ADD COLUMN doctor_id VARCHAR(64)")

            # 2. cases table
            c_res = conn.exec_driver_sql("PRAGMA table_info(cases)").fetchall()
            case_cols = [r[1] for r in c_res] if c_res else []
            if case_cols:
                if "reviewed_by_name" not in case_cols:
                    conn.exec_driver_sql("ALTER TABLE cases ADD COLUMN reviewed_by_name VARCHAR(255)")
                if "reviewed_by_doctor_id" not in case_cols:
                    conn.exec_driver_sql("ALTER TABLE cases ADD COLUMN reviewed_by_doctor_id VARCHAR(64)")
                if "reviewed_by_email" not in case_cols:
                    conn.exec_driver_sql("ALTER TABLE cases ADD COLUMN reviewed_by_email VARCHAR(255)")
            conn.commit()
    except Exception as e:
        # Non-fatal if database is locked or permissions are controlled
        print(f"[Migration Note] Automatic schema check: {e}")


def get_db() -> Generator[Session, None, None]:
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()
