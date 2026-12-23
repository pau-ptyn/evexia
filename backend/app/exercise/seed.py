"""Load the exercise list: python -m app.exercise.seed. Safe to run again."""

import json
from pathlib import Path

from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.orm import Session

from app.models import Exercise

FILE = Path(__file__).resolve().parents[2] / "data" / "exercises" / "exercises.json"
FILE_ONLY = {"source_id", "ours"}  # where the text came from, kept in the file


def read() -> list[dict]:
    return json.loads(FILE.read_text(encoding="utf-8"))["exercises"]


def load(db: Session) -> int:
    rows = [{k: v for k, v in r.items() if k not in FILE_ONLY} for r in read()]
    q = insert(Exercise).values(rows)
    q = q.on_conflict_do_update(index_elements=["id"],
                                set_={k: q.excluded[k] for k in rows[0] if k != "id"})
    db.execute(q)
    db.commit()
    return len(rows)


if __name__ == "__main__":
    from app.db import session

    with session() as s:
        print(f"{load(s)} exercises saved")
