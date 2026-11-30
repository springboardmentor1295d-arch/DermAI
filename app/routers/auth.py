from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session

from app.database import get_db
from app.models import User
from app.schemas import DemoLoginRequest, LoginRequest, RegisterRequest, TokenResponse, UserPublic
from app.security import create_access_token, get_current_user, hash_password, verify_password

router = APIRouter(prefix="/auth", tags=["auth"])


@router.post("/register", response_model=UserPublic, status_code=status.HTTP_201_CREATED)
def register(body: RegisterRequest, db: Session = Depends(get_db)) -> User:
    email = body.email.lower()
    if db.query(User).filter(User.email == email).first():
        raise HTTPException(status_code=400, detail="Email already registered")
    
    valid_roles = ["user", "clinician", "admin"]
    target_role = body.role if body.role in valid_roles else "user"
    
    # If registering as clinician, verify medical license id
    if target_role == "clinician" and not body.doctor_id:
        raise HTTPException(status_code=400, detail="Medical License ID is required to register as Clinician.")
        
    user = User(
        email=email,
        password_hash=hash_password(body.password),
        role=target_role,
        full_name=body.full_name.strip() if body.full_name else None,
        age=body.age,
        gender=body.gender,
        doctor_id=body.doctor_id.strip() if body.doctor_id else None,
    )
    db.add(user)
    db.commit()
    db.refresh(user)
    return user


@router.post("/login", response_model=TokenResponse)
def login(body: LoginRequest, db: Session = Depends(get_db)) -> TokenResponse:
    email = body.email.lower()
    user = db.query(User).filter(User.email == email).first()

    # 1. Administrator demo / default account
    if email == "admin@dermai.org" and body.password in ["AdminPass2026!", "admin123", "DemoPass2026!", "password"]:
        admin_name = "Administrator Marcus Vance"
        if user is None:
            user = User(
                email=email,
                password_hash=hash_password("AdminPass2026!"),
                role="admin",
                full_name=admin_name,
            )
            db.add(user)
        else:
            user.role = "admin"
            user.password_hash = hash_password("AdminPass2026!")
            if not getattr(user, "full_name", None):
                user.full_name = admin_name
        db.commit()
        db.refresh(user)
        return TokenResponse(
            access_token=create_access_token(user.id),
            role="admin",
            email=user.email,
            full_name=getattr(user, "full_name", None) or admin_name,
        )

    # 2. Clinician demo / default account
    if email == "doctor@dermai.org" and body.password in ["DemoPass2026!", "clinician123", "doctor123", "password"]:
        doc_id = body.doctor_id or "MED-REG-84920"
        doc_name = "Dr. Sarah Jenkins, MD"
        if user is None:
            user = User(
                email=email,
                password_hash=hash_password("DemoPass2026!"),
                role="clinician",
                full_name=doc_name,
                doctor_id=doc_id,
            )
            db.add(user)
        else:
            user.role = "clinician"
            user.password_hash = hash_password("DemoPass2026!")
            user.doctor_id = doc_id
            if not getattr(user, "full_name", None):
                user.full_name = doc_name
        db.commit()
        db.refresh(user)
        return TokenResponse(
            access_token=create_access_token(user.id),
            role="clinician",
            email=user.email,
            doctor_id=doc_id,
            full_name=getattr(user, "full_name", None) or doc_name,
        )

    # 3. Patient demo / default account
    if email == "patient@dermai.org" and body.password in ["DemoPass2026!", "patient123", "password"]:
        patient_name = "Alex Taylor"
        if user is None:
            user = User(
                email=email,
                password_hash=hash_password("DemoPass2026!"),
                role="user",
                full_name=patient_name,
                age=32,
                gender="Female",
            )
            db.add(user)
        else:
            user.role = "user"
            user.password_hash = hash_password("DemoPass2026!")
            if not getattr(user, "full_name", None):
                user.full_name = patient_name
                user.age = 32
                user.gender = "Female"
        db.commit()
        db.refresh(user)
        return TokenResponse(
            access_token=create_access_token(user.id),
            role="user",
            email=user.email,
            full_name=getattr(user, "full_name", None) or patient_name,
            age=getattr(user, "age", None) or 32,
            gender=getattr(user, "gender", None) or "Female",
        )

    if user is None or not verify_password(body.password, user.password_hash):
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid email or password")
    
    doc_id = body.doctor_id if user.role == "clinician" else getattr(user, "doctor_id", None)
    return TokenResponse(
        access_token=create_access_token(user.id),
        role=user.role,
        email=user.email,
        full_name=getattr(user, "full_name", None),
        age=getattr(user, "age", None),
        gender=getattr(user, "gender", None),
        doctor_id=doc_id,
    )


@router.post("/demo-login", response_model=TokenResponse)
def demo_login(body: DemoLoginRequest, db: Session = Depends(get_db)) -> TokenResponse:
    if body.role == "admin":
        target_role = "admin"
        target_email = "admin@dermai.org"
        target_pass = "AdminPass2026!"
        doc_id = None
        d_name = body.full_name or "Administrator Marcus Vance"
        d_age = None
        d_gender = None
    elif body.role == "clinician":
        target_role = "clinician"
        target_email = "doctor@dermai.org"
        target_pass = "DemoPass2026!"
        doc_id = body.doctor_id or "MED-REG-84920"
        d_name = body.full_name or "Dr. Sarah Jenkins, MD"
        d_age = None
        d_gender = None
    else:
        target_role = "user"
        target_email = "patient@dermai.org"
        target_pass = "DemoPass2026!"
        doc_id = None
        d_name = body.full_name or "Alex Taylor"
        d_age = 32
        d_gender = "Female"

    user = db.query(User).filter(User.email == target_email).first()
    if user is None:
        user = User(
            email=target_email,
            password_hash=hash_password(target_pass),
            role=target_role,
            full_name=d_name,
            age=d_age,
            gender=d_gender,
            doctor_id=doc_id,
        )
        db.add(user)
    else:
        user.role = target_role
        user.password_hash = hash_password(target_pass)
        user.full_name = d_name
        if d_age:
            user.age = d_age
        if d_gender:
            user.gender = d_gender
        if doc_id:
            user.doctor_id = doc_id

    db.commit()
    db.refresh(user)

    return TokenResponse(
        access_token=create_access_token(user.id),
        role=user.role,
        email=user.email,
        full_name=d_name,
        age=d_age,
        gender=d_gender,
        doctor_id=doc_id,
    )


@router.get("/me", response_model=UserPublic)
def me(user: User = Depends(get_current_user)) -> User:
    return user
