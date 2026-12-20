"""What the laptop does for the Android app: challenge and proof login, its fixed id, the
app's page origin, and CORS for sending files."""

from __future__ import annotations

import hashlib
import hmac
import re
from pathlib import Path

import httpx
import pytest
from fastapi.testclient import TestClient
from starlette.websockets import WebSocketDisconnect

from lapclicker.identity import AGENT_ID_FILE
from lapclicker.security.pairing import auth_proof, hash_token
from lapclicker.server import APP_ORIGIN, origin_allowed

from .wsclient import make_app, pair_new, phone, proof_for

# Shared with web/tests/unit/proof.test.ts: both sides must compute exactly these.
VECTORS = [
    (
        "lapclicker-test-token",
        "ab" * 32,
        "57ba0368f2f58bf7095fafe3355d1c569e31a3d6f35ff9828b2e3b130733fe93",
    ),
    (
        "pässwörd ✓",
        "0123456789abcdef" * 4,
        "035812cb2d8c54429c9aff71e6ac41e1332fcd75bd2acabbed71de2e707e7e0a",
    ),
]


@pytest.mark.parametrize(("token", "nonce", "expected"), VECTORS)
def test_proof_matches_the_documented_formula(token: str, nonce: str, expected: str) -> None:
    # Spelled out from PROTOCOL.md, independently of auth_proof().
    key = hashlib.sha256(token.encode("utf-8")).digest()
    by_hand = hmac.new(key, nonce.encode("utf-8"), hashlib.sha256).hexdigest()
    assert by_hand == expected
    assert auth_proof(hash_token(token), nonce) == expected


def test_every_socket_starts_with_a_fresh_challenge(isolated_home: Path) -> None:
    app = make_app(isolated_home)
    with TestClient(app) as client, phone(client) as first, phone(client) as second:
        assert re.fullmatch(r"[0-9a-f]{64}", first.challenge)
        assert first.challenge != second.challenge


def test_the_app_reconnects_with_a_proof_and_learns_the_laptop_id(isolated_home: Path) -> None:
    app = make_app(isolated_home)
    with TestClient(app) as client:
        device_id, token, _ = pair_new(client, app)
        with phone(client) as p:
            reply = p.prove(device_id, token)
        assert reply["type"] == "auth.ok", reply
        payload = reply["payload"]
        assert payload["deviceId"] == device_id
        assert "token" not in payload or payload["token"] is None  # never sent again
        laptop_id = (isolated_home / AGENT_ID_FILE).read_text(encoding="ascii").strip()
        assert payload["agentId"] == laptop_id
        assert re.fullmatch(r"[0-9a-f]{16}", laptop_id)


def test_a_wrong_proof_is_refused_and_the_nonce_is_used_up(isolated_home: Path) -> None:
    app = make_app(isolated_home)
    with TestClient(app) as client:
        device_id, token, _ = pair_new(client, app)
        with phone(client) as p:
            assert p.prove(device_id, "not-the-token")["payload"] == {"reason": "bad_token"}
        with phone(client) as p:
            # One try per socket: even the right proof fails after a wrong one.
            p.send("auth.prove", {"deviceId": device_id, "proof": proof_for("wrong", p.challenge)})
            p.recv()
            assert p.prove(device_id, token)["payload"] == {"reason": "bad_token"}


def test_a_proof_for_another_socket_cannot_be_replayed(isolated_home: Path) -> None:
    app = make_app(isolated_home)
    with TestClient(app) as client:
        device_id, token, _ = pair_new(client, app)
        with phone(client) as first:
            seen = proof_for(token, first.challenge)  # what someone on the Wi-Fi could record
            assert first.prove(device_id, token)["type"] == "auth.ok"
        with phone(client) as second:
            second.send("auth.prove", {"deviceId": device_id, "proof": seen})
            assert second.recv()["payload"] == {"reason": "bad_token"}


def test_unknown_devices_and_malformed_proofs_get_nowhere(isolated_home: Path) -> None:
    app = make_app(isolated_home)
    with TestClient(app) as client:
        _device_id, token, _ = pair_new(client, app)
        with phone(client) as p:
            assert p.prove("0" * 16, token)["payload"] == {"reason": "bad_token"}
        with phone(client) as p:
            p.send("auth.prove", {"deviceId": "x", "proof": "short"})
            reply = p.recv()
            assert reply["type"] in {"ack", "auth.fail"}
            assert reply["type"] != "auth.ok"
            # Still not signed in: anything else is refused.
            p.send("volume.set", {"level": 10})
            assert p.recv()["type"] in {"ack", "auth.fail"}


def test_the_old_resume_still_works(isolated_home: Path) -> None:
    app = make_app(isolated_home)
    with TestClient(app) as client:
        device_id, token, _ = pair_new(client, app)
        with phone(client) as p:
            reply = p.resume(device_id, token)
        assert reply["type"] == "auth.ok"
        assert reply["payload"]["agentId"]


def test_only_the_app_origin_is_added() -> None:
    assert APP_ORIGIN == "http://localhost"
    assert origin_allowed("http://localhost", "192.168.1.33:7777") is True
    for other in (
        "http://localhost:5173",
        "https://localhost",
        "http://localhost.evil.test",
        "http://evil.test",
        "capacitor://localhost",
        "null",
    ):
        assert origin_allowed(other, "192.168.1.33:7777") is False, other


def test_the_app_page_can_open_a_socket_and_others_cannot(isolated_home: Path) -> None:
    app = make_app(isolated_home)
    with TestClient(app) as client:
        device_id, token, _ = pair_new(client, app)
        with phone(client, origin=APP_ORIGIN) as p:
            assert p.prove(device_id, token)["type"] == "auth.ok"
        with (
            pytest.raises(WebSocketDisconnect),
            client.websocket_connect("/ws", headers={"origin": "http://evil.test"}) as ws,
        ):
            ws.receive_json()


def _upload(client: TestClient, device: tuple[str, str], origin: str) -> httpx.Response:
    response: httpx.Response = client.post(
        "/api/upload",
        content=b"hello",
        headers={
            "X-LapClicker-Device": device[0],
            "Authorization": f"Bearer {device[1]}",
            "X-LapClicker-Filename": "note.txt",
            "Origin": origin,
        },
    )
    return response


def test_upload_answers_the_app_preflight_only(isolated_home: Path, tmp_path: Path) -> None:
    app = make_app(isolated_home, upload_folder=tmp_path / "in")
    with TestClient(app) as client:
        device_id, token, _ = pair_new(client, app)
        preflight = client.options(
            "/api/upload",
            headers={
                "Origin": APP_ORIGIN,
                "Access-Control-Request-Method": "POST",
                "Access-Control-Request-Headers": "authorization, x-lapclicker-device",
            },
        )
        assert preflight.status_code == 204
        assert preflight.headers["access-control-allow-origin"] == APP_ORIGIN
        assert preflight.headers["access-control-allow-methods"] == "POST"
        assert "x-lapclicker-filename" in preflight.headers["access-control-allow-headers"]
        assert "access-control-allow-credentials" not in preflight.headers
        refused = client.options("/api/upload", headers={"Origin": "http://evil.test"})
        assert refused.status_code == 403
        assert "access-control-allow-origin" not in refused.headers

        sent = _upload(client, (device_id, token), APP_ORIGIN)
        assert sent.json()["ok"] is True
        assert sent.headers["access-control-allow-origin"] == APP_ORIGIN
        # The browser version (same origin) gets no CORS headers, as before.
        same = _upload(client, (device_id, token), "http://testserver")
        assert same.json()["ok"] is True
        assert "access-control-allow-origin" not in same.headers
        # Errors reach the app too, so it can show them.
        bad = _upload(client, (device_id, "wrong"), APP_ORIGIN)
        assert bad.status_code == 401
        assert bad.headers["access-control-allow-origin"] == APP_ORIGIN
        assert _upload(client, (device_id, token), "http://evil.test").status_code == 403
