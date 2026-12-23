"""The data files are sound, and a replay works without a key or a network."""
import json
import os
import sys
import uuid
from pathlib import Path

os.environ.update(APP_ENV="test", READER="fake", GEMINI_API_KEY="")
HERE = Path(__file__).resolve().parents[1]
sys.path[:0] = [str(HERE), str(HERE.parent / "backend")]

import httpx
import pytest
import run
from sqlalchemy import text
from sqlalchemy.orm import Session

from app import db as appdb
from app.foods import embed
from app.foods.seed import read_foods, seed
from app.models import Base

SETS = ("text", "n5k", "filipino")


def items(name):
    return run.load(run.DATA / f"{name}.json", [])


@pytest.fixture(scope="module")
def db():
    """The food table in a new database, removed afterwards."""
    outside = os.environ.get("TEST_DATABASE_URL")
    name = f"evals_{uuid.uuid4().hex[:12]}"
    admin = appdb.make_engine(appdb.normalise(outside) if outside else appdb.local_url())
    with admin.execution_options(isolation_level="AUTOCOMMIT").connect() as c:
        c.execute(text(f"CREATE DATABASE {name}"))
    e = appdb.make_engine(admin.url.set(database=name))
    with e.begin() as c:
        c.execute(text("CREATE EXTENSION IF NOT EXISTS vector"))
        Base.metadata.create_all(c)
    with Session(e) as s:
        seed(s)
        yield s
    e.dispose()
    with admin.execution_options(isolation_level="AUTOCOMMIT").connect() as c:
        c.execute(text(f"DROP DATABASE {name} WITH (FORCE)"))
    admin.dispose()


@pytest.mark.parametrize("name", SETS)
def test_every_entry_is_in_one_part(name):
    ids = [i["id"] for i in items(name)]
    assert len(ids) == len(set(ids))
    assert {i["part"] for i in items(name)} == {"tuning", "final"}


def test_no_photo_or_sentence_is_in_both_parts():
    for name, field in (("text", "text"), ("filipino", "page")):
        values = [i[field] for i in items(name)]
        assert len(values) == len(set(values))


@pytest.mark.parametrize("name", ["text", "filipino"])
def test_right_foods_exist_in_our_table(name):
    known = {f["slug"] for f in read_foods()}
    assert {s for i in items(name) for f in i["foods"] for s in f["slugs"]} <= known


def test_every_photo_has_its_credit():
    for i in items("filipino"):
        assert all(i[k] for k in ("title", "author", "licence", "page")), i["id"]
        assert i["licence"].startswith(("CC", "Public domain"))


def test_saved_answers_hold_only_food_names_and_grams():
    for name in ("text", "filipino", "n5k"):
        answers = run.load(run.ANSWERS / f"{name}-tuning.json", {"meals": {}})
        for foods in answers["meals"].values():
            for f in foods:
                assert set(f) == {"name", "other_names", "grams_low", "grams_likely", "grams_high"}


@pytest.mark.parametrize("name", SETS)
def test_replay_uses_no_network(name, db, monkeypatch):
    def no_network(*_, **__):
        raise AssertionError("a replay must not use the network")
    monkeypatch.setattr(httpx.HTTPTransport, "handle_request", no_network)
    monkeypatch.setattr(embed, "embed_query", run.Vectors())
    tuning = [i for i in items(name) if i["part"] == "tuning"]
    answers = run.load(run.ANSWERS / f"{name}-tuning.json", None)
    result = run.evaluate(db, name, tuning, answers)
    assert len(result["meals"]) == len(answers["meals"]) > 0
    assert any("Answered" in x for x in run.report(name, len(tuning), result))


def test_our_own_daily_limit_stops_before_asking(tmp_path, monkeypatch):
    file = tmp_path / "requests.json"
    file.write_text(json.dumps({str(run.clock.today()): run.DAY_LIMIT}))
    monkeypatch.setattr(run, "REQUESTS", file)
    with pytest.raises(run.Stop):
        run.Counted().handle_request(httpx.Request("GET", "https://example.com"))


def test_saving_keeps_the_answers(tmp_path):
    data = {"model": "m", "meals": {"t01": [{"name": "piña"}]}, "baseline": {}}
    run.save(tmp_path / "a.json", data)
    assert run.load(tmp_path / "a.json", None) == data
