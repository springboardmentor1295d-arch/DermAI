"""Simple login: register with e-mail + password, log in, receive a bearer token."""
import logging

from fastapi import APIRouter, Depends, Request
from fastapi.security import OAuth2PasswordRequestForm
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError, SQLAlchemyError
from sqlalchemy.orm import Session

from .deps import get_current_user, get_db
from .errors import AppError
from .models import Role, User, utcnow
from .passwords import dummy_hash, hash_password, verify_password
from .schemas import ChangePasswordRequest, ErrorResponse, RegisterRequest, TokenOut, UserOut
from .tokens import create_access_token

log = logging.getLogger("dermai")
router = APIRouter(prefix="/api/v1/auth", tags=["auth"])


@router.post("/register", status_code=201, response_model=UserOut, summary="Create an account",
             responses={409: {"model": ErrorResponse, "description": "E-mail already registered."},
                        422: {"model": ErrorResponse, "description": "Invalid e-mail or password too short."}})
def register(body: RegisterRequest, db: Session = Depends(get_db)):
    # Self-registration always creates the lowest-privilege role. Other roles are assigned by an administrator.
    role = db.scalar(select(Role).where(Role.name == "patient"))
    if role is None:
        log.error("role 'patient' is missing: roles were not seeded")
        raise AppError(503, "service_not_ready", "The service is not ready. Please try again later.")
    user = User(email=body.email, password_hash=hash_password(body.password), role_id=role.id)
    db.add(user)
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        raise AppError(409, "email_already_registered", "An account with this e-mail already exists.")
    except SQLAlchemyError:
        db.rollback()
        log.exception("database failure during registration")
        raise AppError(503, "database_unavailable", "The account could not be created. Please try again.")
    return UserOut(user_id=user.id, email=user.email, role=role.name)


@router.post("/login", response_model=TokenOut, summary="Log in (form fields: username = e-mail, password)",
             responses={401: {"model": ErrorResponse, "description": "Incorrect e-mail or password."}})
def login(request: Request, form: OAuth2PasswordRequestForm = Depends(), db: Session = Depends(get_db)):
    email = form.username.strip().lower()
    user = db.scalar(select(User).where(User.email == email))
    # Always run one password check, even for unknown e-mails, so timing does not reveal which e-mails exist.
    password_ok = verify_password(form.password, user.password_hash if user else dummy_hash())
    if user is None or not password_ok or not user.is_active:
        raise AppError(401, "invalid_credentials", "Incorrect e-mail or password.",
                       headers={"WWW-Authenticate": "Bearer"})
    user.last_login_at = utcnow()
    try:
        db.commit()
    except SQLAlchemyError:  # recording the login time is not essential
        db.rollback()
        log.warning("could not record last_login_at")
    settings = request.app.state.settings
    token = create_access_token(user.id, secret_key=settings.secret_key, minutes=settings.token_minutes)
    return TokenOut(access_token=token, expires_in=settings.token_minutes * 60)


@router.get("/me", response_model=UserOut, summary="Who am I?",
            responses={401: {"model": ErrorResponse, "description": "Missing or invalid token."}})
def me(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    role = db.get(Role, user.role_id)
    return UserOut(user_id=user.id, email=user.email, role=role.name if role else "unknown")


@router.post("/change-password", summary="Change current password",
             responses={400: {"model": ErrorResponse, "description": "Current password incorrect or new password invalid."},
                        401: {"model": ErrorResponse, "description": "Not authenticated."}})
def change_password(body: ChangePasswordRequest, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    if not verify_password(body.current_password, user.password_hash):
        raise AppError(400, "invalid_current_password", "Current password does not match.")
    user.password_hash = hash_password(body.new_password)
    try:
        db.commit()
    except SQLAlchemyError:
        db.rollback()
        raise AppError(503, "database_unavailable", "Could not update password. Please try again.")
    return {"message": "Password updated successfully."}
