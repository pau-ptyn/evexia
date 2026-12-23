import json

import httpx
import pytest

from app.config import settings
from app.foods import embed


class Fake:
    """Stands in for Google: answers with one vector, or with the given failures first."""

    def __init__(self, *fail):
        self.fail, self.sent = list(fail), []

    def __call__(self, request):
        self.sent.append(request)
        if self.fail:
            code = self.fail.pop(0)
            if code == "timeout":
                raise httpx.ReadTimeout("slow")
            return httpx.Response(code, json={"error": {"message": "no"}})
        body = json.loads(request.content)
        one = {"values": [0.5] * 768}
        return httpx.Response(200, json={"embeddings": [one] * len(body["requests"])})


@pytest.fixture
def google(monkeypatch):
    def use(*fail):
        fake = Fake(*fail)
        monkeypatch.setattr(embed, "client", lambda timeout: httpx.Client(transport=httpx.MockTransport(fake)))
        monkeypatch.setattr(embed.time, "sleep", lambda s: None)
        monkeypatch.setattr(settings(), "gemini_api_key", "secret-key")
        return fake

    return use


def test_query(google):
    fake = google()
    assert len(embed.embed_query("pritong isda")) == 768
    r = fake.sent[0]
    assert "secret-key" not in str(r.url)
    body = json.loads(r.content)["requests"][0]
    assert body["content"]["parts"] == [{"text": "task: search result | query: pritong isda"}]


@pytest.mark.parametrize("problem", [429, 500, 403, "timeout"])
def test_query_failure_is_silent(google, problem, caplog):
    google(problem)
    assert embed.embed_query("isda") is None
    assert "isda" not in caplog.text


def test_no_key_means_no_call(google, monkeypatch):
    fake = google()
    monkeypatch.setattr(settings(), "gemini_api_key", "")
    assert embed.embed_query("isda") is None
    assert fake.sent == []


FOODS = [dict(slug=f"f{i}", name=f"Food {i}", aliases=[]) for i in range(50)]


def test_stops_at_a_rate_limit_and_continues_later(google, tmp_path):
    out = tmp_path / "e.json"
    first = google()
    embed.run(FOODS[:20], out)
    google(429)
    assert embed.run(FOODS, out) == (20, 50)
    fake = google()
    assert embed.run(FOODS, out) == (50, 50)
    assert sum(len(json.loads(r.content)["requests"]) for r in fake.sent) == 30
    assert len(first.sent) == 1
    saved = embed.load(out)
    assert saved["f3"][0] == embed.food_text(FOODS[3])
    assert saved["f3"][1] == pytest.approx([0.5] * 768)


def test_changed_food_is_made_again(google, tmp_path):
    out = tmp_path / "e.json"
    google()
    embed.run(FOODS[:2], out)
    fake = google()
    embed.run([FOODS[0], FOODS[1] | {"name": "New"}], out)
    assert len(json.loads(fake.sent[0].content)["requests"]) == 1


def test_missing_file(tmp_path):
    assert embed.load(tmp_path / "none.json") == {}
