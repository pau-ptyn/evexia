from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app import clock
from app.deps import current_user, get_db, writable_user
from app.health import service
from app.health.schemas import ProfileIn, ProfilePage, TargetPage, WeighInIn, WeighInPage
from app.models import User

router = APIRouter()


def _target_page(db: Session, user: User) -> dict:
    profile = service.get_profile(db, user)
    return dict(target=service.current_target(db, user, clock.today()), access=service.access(profile),
                message=service.page_message(db, user))


def _profile_page(db: Session, user: User) -> dict:
    page = _target_page(db, user)
    p = service.get_profile(db, user)
    if p is None:
        return page | {"profile": None}
    kg = service.latest_kg(db, user, clock.today()) if page["access"].weight else None
    answers = {name: getattr(p, name) for name in ProfileIn.model_fields if name != "current_kg"}
    return page | {"profile": answers | {"current_kg": kg or p.start_kg}}


def _weigh_in_page(db: Session, user: User) -> dict:
    items = service.weigh_ins(db, user)
    return dict(items=items, weekly=service.weekly_averages(items))


@router.get("/profile", response_model=ProfilePage)
def read_profile(user: User = Depends(current_user), db: Session = Depends(get_db)):
    return _profile_page(db, user)


@router.put("/profile", response_model=ProfilePage)
def save_profile(data: ProfileIn, user: User = Depends(writable_user), db: Session = Depends(get_db)):
    service.save_profile(db, user, data)
    return _profile_page(db, user)


@router.get("/target", response_model=TargetPage)
def read_target(user: User = Depends(current_user), db: Session = Depends(get_db)):
    return _target_page(db, user)


@router.get("/weigh-ins", response_model=WeighInPage)
def read_weigh_ins(user: User = Depends(current_user), db: Session = Depends(get_db)):
    return _weigh_in_page(db, user)


@router.post("/weigh-ins", response_model=WeighInPage)
def add_weigh_in(data: WeighInIn, user: User = Depends(writable_user), db: Session = Depends(get_db)):
    service.add_weigh_in(db, user, data.date, data.kg, data.confirmed)
    return _weigh_in_page(db, user)
