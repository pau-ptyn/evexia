"""Load data/foods/foods.json into the database. Safe to run again: a food keeps its id.

    python -m app.foods.seed
"""

import json
from pathlib import Path
from typing import Literal

from sqlalchemy import select
from sqlalchemy.orm import Session

from app import db as appdb
from app.foods import embed
from app.models import Food

DATA = Path(__file__).resolve().parents[2] / "data" / "foods"
FIELDS = ("name", "source", "source_id", "source_label", "kcal", "protein", "carbs", "fat", "mixed", "aliases",
          "portions")


def read_foods() -> list[dict]:
    return json.loads((DATA / "foods.json").read_text(encoding="utf-8"))["foods"]


def seed(db: Session, foods: list[dict] | None = None, vectors: dict | None | Literal["file"] = "file") -> int:
    """`vectors` is what embed.load() returns. By default it is read from the file; None means no vectors."""
    foods = read_foods() if foods is None else foods
    if vectors == "file":
        vectors = embed.load()
    now = {f.slug: f for f in db.scalars(select(Food))}
    for data in foods:
        food = now.pop(data["slug"], None)
        if food is None:
            food = Food(slug=data["slug"])
            db.add(food)
        for field in FIELDS:
            setattr(food, field, data[field])
        text, vector = (vectors or {}).get(data["slug"], ("", None))
        food.embedding = vector if text == embed.food_text(data) else None
    for gone in now.values():
        db.delete(gone)  # saved meals keep their own copy of the nutrition
    db.commit()
    return len(foods)


def main() -> None:
    with appdb.session() as s:
        print(f"{seed(s)} foods are in the table")


if __name__ == "__main__":
    main()
