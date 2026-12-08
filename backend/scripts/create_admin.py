"""Create/promote an administrator from environment variables (never CLI args)."""
from __future__ import annotations

import os
from datetime import datetime, timezone
from uuid import uuid4

from app.main import database_session, initialize_storage
from app.security import hash_password, valid_email


def main() -> None:
    initialize_storage()
    email = os.getenv("DERMAI_BOOTSTRAP_ADMIN_EMAIL", "").strip().lower()
    password = os.getenv("DERMAI_BOOTSTRAP_ADMIN_PASSWORD", "")
    if not valid_email(email):
        raise SystemExit("Set DERMAI_BOOTSTRAP_ADMIN_EMAIL to a valid email address.")
    now = datetime.now(timezone.utc).isoformat()
    with database_session() as connection:
        user = connection.execute("SELECT user_id FROM users WHERE email=?", (email,)).fetchone()
        if user is None:
            if len(password) < 12:
                raise SystemExit("A new administrator password must be at least 12 characters.")
            user_id = uuid4().hex
            connection.execute("INSERT INTO users (user_id, email, password_hash, created_at) VALUES (?, ?, ?, ?)",
                               (user_id, email, hash_password(password), now))
        else:
            user_id = user["user_id"]
        connection.execute("INSERT OR IGNORE INTO user_roles (user_id, role_id, granted_at) VALUES (?, 'admin', ?)",
                           (user_id, now))
    print("Administrator role is ready for the configured account.")


if __name__ == "__main__":
    main()
