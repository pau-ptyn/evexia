import uuid
from datetime import timedelta

import pytest

from app import clock
from app.auth.service import TERMS, create_invite
from app.config import settings
from app.models import RewardRequest
from app.rewards import service
from app.rewards.service import is_owner

URL = "/api/rewards/owner"


@pytest.fixture
def owner(make_user, monkeypatch):
    user = make_user()
    monkeypatch.setattr(settings(), "owner_email", f" {user.email.upper()} ")
    return user


@pytest.fixture
def boss(sign_in, owner):
    return sign_in(owner)


@pytest.fixture
def add(db):
    def new(user, status="asked", **more):
        fields = dict(user_id=user.id, client_id=uuid.uuid4(), pesos=50, points=500, status=status,
                      asked_at=clock.now(), decided_at=None if status == "asked" else clock.now(),
                      proof={"earned": 600, "spent_before": 0, "days": []}, qr=b"jpeg" if status == "asked" else None)
        r = RewardRequest(**fields | more)
        db.add(r)
        db.commit()
        return r

    return new


def code(r):
    return r.status_code, r.json()["error"]["code"]


def test_who_is_the_owner(owner, me, make_user, monkeypatch):
    assert is_owner(owner) and not is_owner(me)
    demo = make_user(is_demo=True)
    monkeypatch.setattr(settings(), "owner_email", demo.email)
    assert not is_owner(demo)
    nobody = make_user()
    nobody.email = ""
    for empty in ("", "  "):
        monkeypatch.setattr(settings(), "owner_email", empty)
        assert not is_owner(nobody) and not is_owner(owner)


def test_me_says_who_is_the_owner(sign_in, owner, me):
    assert sign_in(owner).get("/api/auth/me").json()["user"]["is_owner"] is True
    assert sign_in(me).get("/api/auth/me").json()["user"]["is_owner"] is False


def test_nobody_else_sees_that_it_exists(sign_in, owner, me, add):
    r = add(me)
    api = sign_in(me)
    for answer in (api.get(URL), api.get(f"{URL}/{r.id}/qr"),
                   api.post(f"{URL}/{r.id}", json={"decision": "paid"}), api.post(f"{URL}/{r.id}", json={})):
        assert code(answer) == (404, "not_found")
    assert r.status == "asked"


def test_open_requests_come_first_then_the_newest(boss, me, make_user, add):
    now = clock.now()
    old = add(me, asked_at=now - timedelta(days=3))
    paid = add(me, "paid", asked_at=now)
    refused = add(me, "refused", asked_at=now - timedelta(days=1), note="No")
    new = add(make_user(), asked_at=now - timedelta(days=2))
    rows = boss.get(URL).json()["requests"]
    assert [r["id"] for r in rows] == [str(r.id) for r in (new, old, paid, refused)]
    assert rows[1] == {"id": str(old.id), "pesos": 50, "points": 500, "status": "asked", "note": None,
                       "asked_at": "2026-12-20T04:00:00Z", "decided_at": None, "email": me.email,
                       "proof": old.proof, "emailed_at": None, "has_qr": True}
    assert rows[2]["has_qr"] is False


def test_at_most_fifty(boss, me, add):
    for _ in range(51):
        add(me, "paid")
    assert len(boss.get(URL).json()["requests"]) == 50


def test_the_qr_code(boss, me, add):
    r = boss.get(f"{URL}/{add(me).id}/qr")
    assert (r.status_code, r.content) == (200, b"jpeg")
    assert (r.headers["content-type"], r.headers["cache-control"]) == ("image/jpeg", "no-store")
    assert code(boss.get(f"{URL}/{add(me, 'paid').id}/qr")) == (404, "request_not_found")
    assert code(boss.get(f"{URL}/{uuid.uuid4()}/qr")) == (404, "request_not_found")


@pytest.mark.parametrize("decision, note, saved", [
    ("paid", None, None), ("paid", "  ", None), ("refused", " Wrong code ", "Wrong code")])
def test_deciding_deletes_the_picture(boss, db, me, add, decision, note, saved):
    r = add(me)
    answer = boss.post(f"{URL}/{r.id}", json={"decision": decision, "note": note})
    assert answer.status_code == 200
    out = answer.json()["request"]
    assert (out["status"], out["note"], out["has_qr"], out["email"]) == (decision, saved, False, me.email)
    assert out["decided_at"] == "2026-12-23T04:00:00Z"
    db.refresh(r, ["qr"])
    assert r.qr is None
    again = boss.post(f"{URL}/{r.id}", json={"decision": "refused", "note": "Late"})
    assert code(again) == (409, "already_decided")
    assert boss.get(URL).json()["requests"][0]["status"] == decision


def test_a_payment_counts_although_the_person_just_removed_the_request(boss, db, me, add):
    r = add(me)
    service.cancel(db, me, r.id)
    assert code(boss.post(f"{URL}/{r.id}", json={"decision": "refused", "note": "Late"})) == (409, "already_decided")
    assert boss.post(f"{URL}/{r.id}", json={"decision": "paid"}).json()["request"]["status"] == "paid"
    assert service.overview(db, me)["points"]["spent"] == r.points
    assert code(boss.post(f"{URL}/{r.id}", json={"decision": "paid"})) == (409, "already_decided")


def test_nobody_can_sign_up_with_the_owner_email(client, db, monkeypatch):
    monkeypatch.setattr(settings(), "owner_email", "Owner@example.com")
    body = dict(password="a long password 12", is_adult=True, terms=TERMS, invite_code=create_invite(db))
    r = client.post("/api/auth/signup", json=body | {"email": "OWNER@example.com"})
    assert code(r) == (403, "owner_email")
    assert client.post("/api/auth/signup", json=body | {"email": "ana@example.com"}).status_code == 201


def test_wrong_decisions_are_refused(boss, me, add):
    r = add(me)
    url = f"{URL}/{r.id}"
    for body in ({"decision": "refused"}, {"decision": "refused", "note": " "}, {"decision": "paid", "note": "x" * 201},
                 {"decision": "refused", "note": "a\x00b"}):
        answer = boss.post(url, json=body)
        assert code(answer) == (422, "invalid") and answer.json()["error"]["fields"] == ["note"]
    assert code(boss.post(url, json={"decision": "cancelled"})) == (422, "invalid")
    assert code(boss.post(f"{URL}/{uuid.uuid4()}", json={"decision": "paid"})) == (404, "request_not_found")
    assert r.status == "asked"
