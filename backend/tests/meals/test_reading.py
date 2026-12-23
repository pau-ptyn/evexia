import io
import tempfile

import pytest
from PIL import Image
from sqlalchemy import select

from app.ai.reader import ReaderBusy, ReaderLimit, ReadFood
from app.config import settings
from app.meals import service
from app.models import AiUsage


def jpeg(noise=False):
    im = Image.effect_noise((2000, 2000), 100) if noise else Image.new("RGB", (400, 300), "white")
    out = io.BytesIO()
    im.save(out, "JPEG", quality=95)
    return out.getvalue()


def send(me, data=None, **form):
    return me.post("/api/meals/read-photo", files={"photo": ("a.jpg", data or jpeg(), "image/jpeg")}, data=form)


def counts(db):
    return sorted(db.scalars(select(AiUsage.count)))


def code(response):
    return response.status_code, response.json()["error"]["code"]


def test_photo(me, reader, table):
    r = send(me, hint="kanin")
    assert r.status_code == 200, r.text
    body = r.json()
    [i] = body["items"]
    # 100 to 200 g, widened by 25%
    assert (i["read_name"], i["grams_low"], i["grams_likely"], i["grams_high"]) == ("rice", 75, 150, 250)
    assert i["item"]["food"] == {"id": table["rice"].id, "name": "rice", "source_label": "USDA", "kcal_100g": 100,
                                 "portions": [{"label": "1 cup", "grams": 158}]}
    assert i["item"]["kcal"] == [67.5, 275]
    assert (i["check"], i["check_reason"]) == (False, None)
    assert body["total"]["kcal"] == [67.5, 275]
    assert body["scans_left"] == settings().scans_per_user - 1
    assert reader.seen[0][0][:2] == b"\xff\xd8" and reader.seen[0][1] == "kanin"


def test_large_photo_never_touches_the_disk(me, monkeypatch):
    def fail(*_a, **_k):
        raise AssertionError("photo written to disk")

    monkeypatch.setattr(tempfile, "TemporaryFile", fail)
    monkeypatch.setattr(tempfile.SpooledTemporaryFile, "rollover", fail)
    data = jpeg(noise=True)
    assert len(data) > 1024 * 1024
    assert send(me, data).status_code == 200


def test_bad_uploads_do_not_use_a_scan(me, db, reader):
    assert code(send(me, b"hello")) == (422, "not_a_photo")
    assert code(send(me, b"x" * (8 * 1024 * 1024 + 1))) == (413, "photo_too_big")
    assert code(send(me, b"x" * (9 * 1024 * 1024 + 1))) == (413, "photo_too_big")
    assert code(me.post("/api/meals/read-photo", data={"hint": "x"})) == (422, "not_a_photo")
    assert code(me.post("/api/meals/read-photo", files={"other": b"x"})) == (422, "not_a_photo")
    assert code(send(me, hint="x" * 101)) == (422, "hint_too_long")
    assert counts(db) == [] and reader.seen == []


@pytest.mark.parametrize("text, status", [("", 422), ("  ", 422), ("x" * 501, 422), ("rice", 200)])
def test_text(me, text, status):
    assert me.post("/api/meals/read-text", json={"text": text}).status_code == status


def test_no_food_gives_a_clear_message(me, reader):
    reader.foods = []
    assert code(send(me)) == (422, "no_food")
    assert code(me.post("/api/meals/read-text", json={"text": "hello"})) == (422, "no_food")


def test_consent_is_needed(me, user, db, reader):
    user.ai_consent_at = None
    db.commit()
    assert code(send(me)) == (403, "ai_consent_needed")
    assert code(me.post("/api/meals/read-text", json={"text": "rice"})) == (403, "ai_consent_needed")
    assert reader.seen == [] and counts(db) == []


def test_demo_user_cannot_use_the_ai(sign_in, make_user, reader):
    me = sign_in(make_user(is_demo=True))
    assert code(send(me)) == (403, "demo_read_only")
    assert reader.seen == []


@pytest.mark.parametrize("error, expected, left", [
    (ReaderBusy(used=False), (503, "reader_busy"), [0, 0]),
    (ReaderBusy(used=True), (503, "reader_busy"), [1, 1]),
    (ReaderLimit(), (429, "scan_limit"), [0, 0]),
])
def test_failed_read(me, reader, db, error, expected, left):
    reader.foods = error
    assert code(send(me)) == expected
    assert counts(db) == left


def test_user_limit(me, db, reader, monkeypatch):
    monkeypatch.setattr(settings(), "scans_per_user", 2)
    assert [send(me).status_code for _ in range(3)] == [200, 200, 429]
    assert counts(db) == [2, 2] and len(reader.seen) == 2


def test_app_limit_covers_everyone(me, sign_in, make_user, user, db, monkeypatch):
    monkeypatch.setattr(settings(), "scans_per_app", 1)
    assert send(me).json()["scans_left"] == 0
    other = make_user()
    other.ai_consent_at = user.ai_consent_at
    db.commit()
    assert code(send(sign_in(other))) == (429, "scan_limit")
    assert counts(db) == [1, 1]  # nothing is counted for the second user


def read(me, *foods, reader, photo=True):
    reader.foods = list(foods)
    r = send(me) if photo else me.post("/api/meals/read-text", json={"text": "x"})
    return r.json()["items"][0]


def test_check_when_match_is_weak(me, reader, matches):
    matches["rice"].weak = True
    i = read(me, ReadFood("rice", [], 1, 2, 3), reader=reader)
    assert i["check"] and i["check_reason"] == service.CHOOSE and i["item"]


def test_check_when_there_is_no_match(me, reader):
    i = read(me, ReadFood("unknown", [], 1, 2, 3), reader=reader)
    assert i["check"] and i["check_reason"] == service.CHOOSE and i["item"] is None


@pytest.mark.parametrize("other, check", [("brown rice", False), ("fried rice", True), ("unknown", False)])
def test_check_when_other_names_differ_by_over_20_percent(me, reader, other, check):
    assert read(me, ReadFood("rice", [other], 1, 2, 3), reader=reader)["check"] is check


@pytest.mark.parametrize("photo", [True, False])
def test_check_mixed_dish_only_from_a_photo(me, reader, photo):
    assert read(me, ReadFood("adobo", [], 1, 2, 3), reader=reader, photo=photo)["check"] is photo


def test_typed_grams_are_not_widened(me, reader):
    i = read(me, ReadFood("rice", [], 150, 150, 150), reader=reader, photo=False)
    assert (i["grams_low"], i["grams_high"]) == (150, 150)
    assert i["item"]["kcal"] == [135, 165]  # only the food's own 10% spread is left


def test_typed_names_are_trusted_more(me, reader, table):
    """A typed name is only doubted when the other food differs by over half."""
    i = read(me, ReadFood("rice", ["fried rice"], 1, 2, 3), reader=reader, photo=False)
    assert i["check"] is True  # 160 against 100
    table["fried rice"].kcal = 140
    i = read(me, ReadFood("rice", ["fried rice"], 1, 2, 3), reader=reader, photo=False)
    assert i["check"] is False
    assert read(me, ReadFood("rice", ["fried rice"], 1, 2, 3), reader=reader)["check"] is True
