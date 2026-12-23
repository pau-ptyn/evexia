from app.auth import service
from tests.auth.conftest import PASSWORD

NEW = "a new password"


def change(client, password=PASSWORD, new=NEW):
    return client.post("/api/auth/password", json=dict(password=password, new_password=new))


def login(client, password):
    return client.post("/api/auth/login", json=dict(email="ana@example.com", password=password))


def test_change_keeps_this_device_and_ends_the_others(signup, browser):
    here, old_code = signup()
    other = browser()
    assert login(other, PASSWORD).status_code == 200

    r = change(here)
    assert r.status_code == 200 and r.json()["recovery_code"] != old_code
    assert here.get("/api/auth/me").status_code == 200
    assert other.get("/api/auth/me").status_code == 401
    assert login(browser(), PASSWORD).status_code == 401
    assert login(browser(), NEW).status_code == 200


def test_wrong_or_short_passwords_change_nothing(signup, browser):
    client, _ = signup()
    r = change(client, password="wrong password")
    assert (r.status_code, r.json()["error"]["code"]) == (403, "wrong_password")
    assert change(client, new="short").status_code == 422
    assert login(browser(), PASSWORD).status_code == 200


def test_guesses_are_limited(signup):
    client, _ = signup()
    for _ in range(5):
        change(client, password="wrong password")
    assert change(client).status_code == 429


def test_demo_account_cannot_change_it(db, browser):
    service.create_demo_user(db)
    client = browser()
    client.post("/api/auth/demo")
    assert change(client).status_code == 403
