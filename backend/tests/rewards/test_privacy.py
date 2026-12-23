"""Who can see a request, and where its picture, proof and email address must never appear."""
import io
import json
import logging
import uuid

import httpx
import pytest
from PIL import Image
from sqlalchemy import func, select

from app import db as appdb
from app.auth import service as accounts
from app.config import settings
from app.models import RewardRequest, User
from app.rewards import mail
from tests.rewards.test_at_once import full_weeks, picture

SECRET = "MyPhoneMaker"


@pytest.fixture(autouse=True)
def ready(db, monkeypatch):
    """The email's own session stays inside the test, and no email is sent."""
    monkeypatch.setattr(appdb, "engine", lambda: db.get_bind())
    monkeypatch.setattr(settings(), "resend_api_key", "")
    monkeypatch.setattr(settings(), "rewards_month_pesos", 200)


@pytest.fixture
def people(db, make_user, monkeypatch):
    """The owner, a person with a request in mind, and somebody else. All have 1,000 points."""
    users = [make_user(goal="gain") for _ in range(3)]
    db.add_all(row for u in users for row in full_weeks(u, 10))
    db.commit()
    monkeypatch.setattr(settings(), "owner_email", users[0].email.upper())  # capital letters do not matter
    return users


def ask(client, photo=None):
    return client.post("/api/rewards/requests", files={"photo": ("qr.jpg", photo or picture(), "image/jpeg")},
                       data={"pesos": "50", "client_id": str(uuid.uuid4())})


@pytest.fixture
def made(people, sign_in) -> str:
    r = ask(sign_in(people[1]))
    assert r.status_code == 201, r.text
    return r.json()["request"]["id"]


def error(r):
    return r.status_code, r.json()["error"]["code"]


def owner_calls(client, request_id):
    return [client.get("/api/rewards/owner"), client.get(f"/api/rewards/owner/{request_id}/qr"),
            client.post(f"/api/rewards/owner/{request_id}", json={"decision": "paid", "note": None})]


def test_somebody_else_cannot_see_cancel_or_open_it(db, people, made, sign_in):
    other = sign_in(people[2])
    r = other.get("/api/rewards")
    assert r.json()["requests"] == [] and made not in r.text
    assert error(other.delete(f"/api/rewards/requests/{made}")) == (404, "request_not_found")
    assert [error(r) for r in owner_calls(other, made)] == [(404, "not_found")] * 3
    assert db.scalar(select(RewardRequest.status)) == "asked"


def test_the_person_who_asked_is_not_the_owner(people, made, sign_in):
    me = sign_in(people[1])
    assert [error(r) for r in owner_calls(me, made)] == [(404, "not_found")] * 3
    mine = me.get("/api/rewards").json()["requests"]
    assert [r["id"] for r in mine] == [made]
    assert not {"email", "proof", "qr", "has_qr", "emailed_at"} & set(mine[0])


@pytest.mark.parametrize("path", ["", "/{id}/qr", "/{id}"])
def test_owner_paths_look_the_same_for_a_wrong_id(people, made, sign_in, path):
    """A person who guesses must not learn which requests exist."""
    other, method = sign_in(people[2]), "POST" if path == "/{id}" else "GET"
    body = {"json": {"decision": "paid", "note": None}} if method == "POST" else {}
    real, guess = (other.request(method, f"/api/rewards/owner{path.format(id=i)}", **body) for i in (made, uuid.uuid4()))
    assert error(real) == (404, "not_found") and real.json() == guess.json()


def test_a_wrong_body_does_not_show_the_owner_paths(people, made, sign_in):
    r = sign_in(people[2]).post(f"/api/rewards/owner/{made}", json={"decision": "maybe"})
    assert error(r) == (404, "not_found")


def test_nobody_is_the_owner_without_the_setting(db, people, made, sign_in, make_user, monkeypatch):
    monkeypatch.setattr(settings(), "owner_email", "")
    nameless = make_user(goal="gain")
    nameless.email = ""
    db.commit()
    for user in (people[0], nameless):
        client = sign_in(user)
        assert [error(r) for r in owner_calls(client, made)] == [(404, "not_found")] * 3
        assert client.get("/api/auth/me").json()["user"]["is_owner"] is False
    data = sign_in(people[2]).get("/api/rewards").json()
    assert data["can_request"] is False and data["why_not"]
    assert error(ask(sign_in(people[2]))) == (409, "no_owner")


def test_the_owner_sees_it(people, made, sign_in):
    owner = sign_in(people[0])
    [request] = owner.get("/api/rewards/owner").json()["requests"]
    assert request["id"] == made and request["email"] == people[1].email and request["has_qr"] is True
    assert "qr" not in request
    assert request["proof"]["earned"] == 1000
    assert not {"kg", "kcal", "weight"} & set(json.dumps(request).replace('"', " ").split())


def test_the_picture_is_made_again(people, sign_in):
    exif = Image.Exif()
    exif[0x010F] = SECRET
    exif.get_ifd(0x8825)[1] = "N"
    photo = picture(exif=exif.tobytes(), comment=b"my home")
    assert SECRET.encode() in photo
    made = ask(sign_in(people[1]), photo).json()["request"]["id"]
    r = sign_in(people[0]).get(f"/api/rewards/owner/{made}/qr")
    assert r.status_code == 200 and r.headers["content-type"] == "image/jpeg"
    assert r.headers["cache-control"] == "no-store"
    assert SECRET.encode() not in r.content and b"my home" not in r.content
    im = Image.open(io.BytesIO(r.content))
    assert im.format == "JPEG" and not im.getexif()


def test_export_has_the_requests_without_the_picture(db, people, made, sign_in):
    r = sign_in(people[1]).get("/api/auth/export")
    assert r.status_code == 200
    [row] = r.json()["reward_requests"]
    assert row["id"] == made and row["proof"]["earned"] == 1000
    assert not isinstance(row.get("qr"), str)  # no raw bytes in any spelling
    assert "JFIF" not in r.text and people[0].email not in r.text
    assert sign_in(people[2]).get("/api/auth/export").json()["reward_requests"] == []


def test_deleting_the_account_removes_the_requests(db, people, made, sign_in):
    person = db.get_one(User, people[1].id)
    person.password_hash = accounts._hasher.hash("correct horse")
    db.commit()
    r = sign_in(person).request("DELETE", "/api/auth/me", json={"password": "correct horse"})
    assert r.status_code == 204, r.text
    assert db.scalar(select(func.count(RewardRequest.id))) == 0
    assert sign_in(people[0]).get("/api/rewards/owner").json()["requests"] == []


def fail(request):
    raise httpx.ConnectError(f"no connection {request.content!r}")


@pytest.mark.parametrize("answer", [
    lambda r: httpx.Response(200, json={"id": "1"}),
    lambda r: httpx.Response(422, text=r.content.decode()),  # a service can repeat what we sent
    fail,
])
def test_logs_hold_nothing_private(db, people, sign_in, monkeypatch, caplog, capfd, answer):
    monkeypatch.setattr(settings(), "resend_api_key", "secret-mail-key")
    sent = []
    transport = httpx.MockTransport(lambda r: sent.append(r) or answer(r))
    monkeypatch.setattr(mail, "_http", lambda: httpx.Client(transport=transport))
    caplog.set_level(logging.DEBUG)
    client = sign_in(people[1])
    r = ask(client)
    assert r.status_code == 201  # a failed email never breaks the request
    made = r.json()["request"]["id"]
    owner = sign_in(people[0])
    [seen] = owner.get("/api/rewards/owner").json()["requests"]
    assert owner.get(f"/api/rewards/owner/{made}/qr").status_code == 200
    assert owner.post(f"/api/rewards/owner/{made}", json={"decision": "refused", "note": "A private reason"}).is_success

    assert sent, "the email was tried"
    qr = db.scalar(select(func.count(RewardRequest.id)).where(RewardRequest.qr.isnot(None)))
    assert qr == 0
    out = capfd.readouterr()
    logs = caplog.text + "".join(str(r.__dict__) for r in caplog.records) + out.out + out.err
    for private in (people[1].email, people[0].email, "plank_seconds", "spent_before", "8000", "JFIF", "secret-mail-key",
                    "A private reason", settings().owner_email):
        assert private not in logs, private
    for request in sent:
        assert b"JFIF" not in request.content and b"image" not in request.content
    assert (seen["emailed_at"] is not None) == (answer is not fail and answer(sent[0]).status_code == 200)


def test_without_activity_access_you_cannot_ask_but_can_cancel(db, people, made, sign_in):
    people[1].profile.pregnant_or_breastfeeding = True
    db.commit()
    me = sign_in(people[1])
    assert error(me.get("/api/rewards")) == (403, "not_available")
    assert error(ask(me)) == (403, "not_available")
    assert me.delete(f"/api/rewards/requests/{made}").status_code == 204
    status, qr = db.execute(select(RewardRequest.status, RewardRequest.qr)).one()
    assert (status, qr) == ("cancelled", None)
    assert error(ask(me)) == (403, "not_available")
