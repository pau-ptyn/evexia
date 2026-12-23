from pydantic import BaseModel

from app.models import Food


class Portion(BaseModel):
    label: str
    grams: float


class FoodOut(BaseModel):
    id: int
    name: str
    source_label: str
    kcal_100g: float
    portions: list[Portion]

    @classmethod
    def of(cls, food: Food) -> "FoodOut":
        return cls(id=food.id, name=food.name, source_label=food.source_label,
                   kcal_100g=food.kcal, portions=food.portions)


class FoodList(BaseModel):
    items: list[FoodOut]
