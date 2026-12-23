import logging
import traceback

import httpx
import pytest

from app.telegram import client, setup
from tests.jobs.conftest import SECRET, TOKEN


@pytest.fixture
def telegram(monkeypatch, bot):
    """telegram(handler) answers in place of Telegram. Nothing leaves this computer."""

    def use(handler):
        monkeypatch.setattr(client, "_http", lambda: httpx.Client(transport=httpx.MockTransport(handler)))

    return use


def fail(error):
    def handler(request):
        raise error(f"failed at {request.url}", request=request)

    return handler


@pytest.mark.parametrize("hour, silent", [(7, "false"), (20, "false"), (0, "true"), (23, "true")])
def test_sends_plain_text_and_makes_no_sound_at_night(telegram, at, hour, silent):
    at(2026, 12, 28, hour, 17)
    seen = []
    telegram(lambda r: seen.append(r) or httpx.Response(200, json={"ok": True}))
    client.send("100", "Hello")
    assert seen[0].url.path == f"/bot{TOKEN}/sendMessage"
    assert seen[0].read() == f'{{"chat_id":"100","text":"Hello","disable_notification":{silent}}}'.encode()


@pytest.mark.parametrize("handler, kind", [
    (lambda r: httpx.Response(403), client.Blocked),
    (lambda r: httpx.Response(400), client.NotSent),
    (lambda r: httpx.Response(429), client.NotSent),
    (lambda r: httpx.Response(502), client.Unknown),
    (fail(httpx.ConnectError), client.NotSent),
    (fail(httpx.ReadTimeout), client.Unknown),
    (fail(httpx.RemoteProtocolError), client.Unknown),
])
def test_errors_say_if_it_was_sent_and_hide_the_token(telegram, handler, kind, caplog):
    caplog.set_level(logging.DEBUG)
    telegram(handler)
    with pytest.raises(client.TelegramError) as e:
        client.send("100", "Hello")
    assert type(e.value) is kind
    assert e.value.__context__ is None and e.value.__cause__ is None
    assert TOKEN not in "".join(traceback.format_exception(e.value)) + caplog.text


def test_a_good_send_does_not_log_the_token(telegram, caplog):
    caplog.set_level(logging.DEBUG)
    telegram(lambda r: httpx.Response(200, json={"ok": True}))
    client.send("100", "Hello")
    assert TOKEN not in caplog.text


def test_setup_registers_the_webhook(telegram, capsys):
    seen = []
    telegram(lambda r: seen.append(r) or httpx.Response(200, json={"ok": True}))
    setup.main(["https://evexia.example/"])
    assert seen[0].url.path.endswith("/setWebhook")
    body = seen[0].read().decode()
    assert '"url":"https://evexia.example/api/telegram/webhook"' in body and SECRET in body
    out = capsys.readouterr()
    assert TOKEN not in out.out + out.err and SECRET not in out.out + out.err


@pytest.mark.parametrize("args", [[], ["http://evexia.example"]])
def test_setup_needs_an_https_address(telegram, args):
    telegram(fail(AssertionError))
    with pytest.raises(SystemExit) as e:
        setup.main(args)
    assert e.value.code


def test_setup_failure_hides_the_token(telegram):
    telegram(lambda r: httpx.Response(401))
    with pytest.raises(SystemExit) as e:
        setup.main(["https://evexia.example"])
    assert e.value.code and TOKEN not in str(e.value.code)
