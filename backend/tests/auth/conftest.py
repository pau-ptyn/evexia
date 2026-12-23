import pytest
from fastapi.testclient import TestClient

from app.auth import service
from app.auth.origin import OriginCheck
from app.config import settings

PASSWORD = "correct horse"
TERMS = service.TERMS


@pytest.fixture
def app(app):
    app.add_middleware(OriginCheck)
    return app


@pytest.fixture
def browser(app):
    """browser() is a new device with its own cookies. HTTPS, because the cookie is Secure."""

    def new(origin: str | None = settings().web_origin) -> TestClient:
        return TestClient(app, base_url="https://testserver", headers={"Origin": origin} if origin else {})

    return new


@pytest.fixture
def signup(db, browser):
    """signup(email) returns (client, recovery_code) for a new account."""

    def new(email: str = "ana@example.com") -> tuple[TestClient, str]:
        c = browser()
        r = c.post("/api/auth/signup", json=dict(
            email=email, password=PASSWORD, invite_code=service.create_invite(db), is_adult=True, terms=TERMS))
        assert r.status_code == 201, r.text
        return c, r.json()["recovery_code"]

    return new
