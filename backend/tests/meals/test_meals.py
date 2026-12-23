import uuid
from datetime import UTC, date, datetime

import pytest
from sqlalchemy import func, select

from app import clock
from app.meals import service
from app.models import Meal, MealItem

DAY = "2026-12-23"


@pytest.fixture(autouse=True)
def half_past_midnight_in_manila(monkeypatch):
    monkeypatch.setattr(clock, "now", lambda: datetime(2026, 12, 22, 16, 30, tzinfo=UTC))


def meal(food, client_id=None, day=DAY, method="search", **change):
    item = {"food_id": food.id, "grams_low": 100, "grams_high": 200, "confirmed": True} | change
    return {"client_id": client_id or str(uuid.uuid4()), "date": day, "method": method, "items": [item]}


def save(me, *a, **k):
    return me.post("/api/meals", json=meal(*a, **k))


def code(response):
    return response.status_code, response.json()["error"]["code"]


def test_save_and_list(me, table):
    r = save(me, table["rice"])
    assert r.status_code == 201, r.text
    m = r.json()["meal"]
    assert (m["date"], m["method"]) == (DAY, "search")
    [i] = m["items"]
    assert (i["food_id"], i["name"], i["source_label"], i["grams_low"], i["grams_high"]) == (
        table["rice"].id, "rice", "USDA", 100, 200)
    assert i["kcal"] == [90, 220] and m["total"]["kcal"] == [90, 220]
    save(me, table["adobo"])
    save(me, table["adobo"], day="2026-12-22")
    body = me.get("/api/meals", params={"date": DAY}).json()
    assert [x["items"][0]["name"] for x in body["meals"]] == ["rice", "adobo"]
    assert body["total"] == {"kcal": [270, 660], "protein": [18, 44], "carbs": [36, 88], "fat": [9, 22]}


def test_preview_saves_nothing(me, table, db):
    items = [{"food_id": table[n].id, "grams_low": 100, "grams_high": 100} for n in ("rice", "adobo")]
    body = me.post("/api/meals/preview", json={"items": items}).json()
    assert [i["food"]["name"] for i in body["items"]] == ["rice", "adobo"]
    assert body["total"]["kcal"] == [270, 330]
    assert db.scalar(select(func.count(Meal.id))) == 0


def test_same_client_id_saves_once(me, table, db):
    key = str(uuid.uuid4())
    first, again = save(me, table["rice"], key), save(me, table["adobo"], key)
    assert again.status_code == 201 and first.json() == again.json()
    assert db.scalar(select(func.count(MealItem.id))) == 1


def test_two_people_can_have_the_same_client_id(me, table, sign_in, make_user):
    key = str(uuid.uuid4())
    first = save(me, table["rice"], key).json()["meal"]["id"]
    assert save(sign_in(make_user()), table["rice"], key).json()["meal"]["id"] != first


def test_unconfirmed_item_is_refused(me, table, db):
    assert code(save(me, table["rice"], confirmed=False)) == (422, "please_check")
    body = meal(table["rice"])
    del body["items"][0]["confirmed"]
    assert me.post("/api/meals", json=body).status_code == 422
    assert db.scalar(select(func.count(Meal.id))) == 0


@pytest.mark.parametrize("change", [
    {"grams_low": 0}, {"grams_low": 201}, {"grams_high": 5001}, {"grams_low": "NaN"}, {"grams_high": "Infinity"}])
def test_bad_grams(me, table, change):
    assert save(me, table["rice"], **change).status_code == 422


def test_bad_meals(me, table):
    assert code(save(me, table["rice"], food_id=999999)) == (422, "food_not_found")
    assert code(save(me, table["rice"], food_id=2**40)) == (422, "invalid")
    assert code(save(me, table["rice"], day="2026-12-24")) == (422, "future_date")
    assert save(me, table["rice"], method="magic").status_code == 422
    assert me.post("/api/meals", json=meal(table["rice"]) | {"items": []}).status_code == 422


def test_other_users_meal_is_private(me, table, sign_in, make_user, user):
    key = save(me, table["rice"]).json()["meal"]["id"]
    other = sign_in(make_user())
    assert other.get("/api/meals", params={"date": DAY}).json()["meals"] == []
    assert code(other.delete(f"/api/meals/{key}")) == (404, "meal_not_found")
    me = sign_in(user)
    assert me.delete(f"/api/meals/{key}").status_code == 204
    assert me.get("/api/meals", params={"date": DAY}).json()["meals"] == []


def test_saved_values_stay_when_the_food_table_changes(me, table, db):
    save(me, table["rice"])
    before = me.get("/api/meals", params={"date": DAY}).json()
    table["rice"].kcal, table["rice"].name = 999, "changed"
    db.commit()
    db.expire_all()
    assert me.get("/api/meals", params={"date": DAY}).json() == before


def test_day_total_just_after_midnight_in_manila(me, table, db, user):
    assert save(me, table["rice"]).status_code == 201  # the 23rd in Manila, still the 22nd in UTC
    assert service.day_total(db, user, clock.today()).kcal == (90, pytest.approx(220))
    assert service.day_total(db, user, date(2026, 12, 22)).kcal == (0, 0)


def test_logged_days_counts_each_day_once(me, table, db, user, make_user):
    for day in ("2026-12-20", "2026-12-21", "2026-12-21", "2026-12-23"):
        save(me, table["rice"], day=day)
    assert service.logged_days(db, user, date(2026, 12, 21), date(2026, 12, 23)) == 2
    assert service.logged_days(db, make_user(), date(2026, 12, 1), date(2026, 12, 31)) == 0


def test_demo_user_can_look_but_not_change(sign_in, make_user, table, reader):
    me = sign_in(make_user(is_demo=True))
    assert me.get("/api/meals", params={"date": DAY}).status_code == 200
    assert code(save(me, table["rice"])) == (403, "demo_read_only")
    assert code(me.delete(f"/api/meals/{uuid.uuid4()}")) == (403, "demo_read_only")


def test_every_route_is_closed_when_the_food_log_is_not_allowed(me, table, allowed, reader):
    allowed.food_log = False
    item = {"food_id": table["rice"].id, "grams_low": 1, "grams_high": 2}
    for r in (
        me.get("/api/meals", params={"date": DAY}), save(me, table["rice"]),
        me.delete(f"/api/meals/{uuid.uuid4()}"), me.post("/api/meals/preview", json={"items": [item]}),
        me.post("/api/meals/read-text", json={"text": "rice"}),
        me.post("/api/meals/read-photo", files={"photo": b"x"}),
    ):
        assert code(r) == (403, "not_available")
    assert reader.seen == []


def test_sign_in_is_needed(client):
    assert code(client.get("/api/meals", params={"date": DAY})) == (401, "not_signed_in")
