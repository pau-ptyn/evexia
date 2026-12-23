"""The photo upload has its own size limit, but the same check of who is asking as every other change."""

import pytest
from fastapi.testclient import TestClient

from tests.meals.test_reading import jpeg

APP = {"X-Evexia-App": "android"}
EVIL = {"Origin": "https://evil.example"}


@pytest.fixture
def upload(app, me):
    """Signed in, on the app as it really runs, with only the headers given."""

    def send(headers):
        return TestClient(app).post("/api/meals/read-photo", headers=headers,
                                    files={"photo": ("a.jpg", jpeg(), "image/jpeg")})

    return send


@pytest.mark.parametrize("headers", [{}, EVIL, EVIL | APP, {"X-Evexia-App": "ios"}])
def test_uploads_from_elsewhere_are_refused_unread(upload, reader, headers):
    r = upload(headers)
    assert (r.status_code, r.json()["error"]["code"]) == (403, "bad_origin")
    assert reader.seen == []


@pytest.mark.parametrize("headers", [APP, {"Origin": "http://localhost:5173"}])
def test_uploads_from_our_page_and_app_are_read(upload, reader, headers):
    assert upload(headers).status_code == 200
    assert len(reader.seen) == 1
