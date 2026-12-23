from typing import Annotated

from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session

from app.deps import current_user, get_db
from app.foods import service
from app.foods.schemas import FoodList, FoodOut

router = APIRouter()


@router.get("/foods", dependencies=[Depends(current_user)])
def find_foods(q: Annotated[str, Query(max_length=100)], db: Session = Depends(get_db)) -> FoodList:
    if len(q.strip()) < 2:
        return FoodList(items=[])
    return FoodList(items=[FoodOut.of(f) for f in service.search(db, q)])
