"""Helpers for driving the agent's /ws endpoint in tests."""

from __future__ import annotations

import itertools
import json
from collections.abc import Callable, Iterator
from contextlib import contextmanager
from pathlib import Path
from typing import Any

from fastapi import FastAPI
from fastapi.testclient import TestClient
from starlette.testclient import WebSocketTestSession

from lapclicker.ai.providers import ChatProvider
from lapclicker.apps import AppSource
from lapclicker.autostart import Autostart
from lapclicker.clipboard import ClipboardBackend
from lapclicker.config import Config
from lapclicker.core import Agent
from lapclicker.input.service import InputDevices, detect_input_devices
from lapclicker.media.base import MediaBackend, NoSessionBackend
from lapclicker.preview.capture import Grabber
from lapclicker.security.pairing import auth_proof, hash_token
from lapclicker.security.ratelimit import Limits
from lapclicker.server import create_app
from lapclicker.shortcuts import IconFetcher, Launcher
from lapclicker.system.brightness import BrightnessBackend
from lapclicker.system.context import ForegroundReader
from lapclicker.system.power import PowerBackend
from lapclicker.system.volume import VolumeBackend

from .fakes import (
    FakeApps,
    FakeAutostart,
    FakeClipboard,
    FakeLauncher,
    FakePower,
    FakeVolume,
)

ORIGIN = "http://testserver"


def make_app(
    home: Path,
    *,
    limits: Limits | None = None,
    auth_timeout: float = 5.0,
    static_dir: Path | None = None,
    input_devices: InputDevices | None = None,
    media_backend: MediaBackend | None = None,
    volume_backend: VolumeBackend | None = None,
    foreground_reader: ForegroundReader | None = None,
    grabber: Grabber | None = None,
    brightness_backend: BrightnessBackend | None = None,
    power_backend: PowerBackend | None = None,
    launcher: Launcher | None = None,
    ai_provider: ChatProvider | None = None,
    autostart: Autostart | None = None,
    app_source: AppSource | None = None,
    clipboard: ClipboardBackend | None = None,
    site_icon: IconFetcher | None = None,
    wol_sender: Callable[[str, list[str]], None] | None = None,
    upload_folder: Path | None = None,
    lan_ip: str | None = "127.0.0.1",
) -> FastAPI:
    # Never inject real input from tests: default to the dry-run backend.
    devices = input_devices or detect_input_devices("windows", None, dry_run=True)
    return create_app(
        Config(),
        home=home,
        static_dir=static_dir or home / "no-static",
        # A fixed address unless a test watches it change (None detects it).
        lan_ip=lan_ip,
        advertise=False,
        print_banner=False,
        console_log=False,
        limits=limits,
        auth_timeout=auth_timeout,
        input_devices=devices,
        # Never touch the real media sessions or system volume from tests by default.
        media_backend=media_backend or NoSessionBackend(),
        volume_backend=volume_backend or FakeVolume(),
        # Tests never read the real foreground window unless they pass a reader.
        foreground_reader=foreground_reader,
        # Tests never capture the real screen unless they pass a grabber.
        grabber=grabber,
        brightness_backend=brightness_backend,
        # Never the real power or launcher backends from tests.
        power_backend=power_backend or FakePower(),
        launcher=launcher or FakeLauncher(),
        # Never a real AI model from tests: off unless a scripted provider is passed.
        ai_provider=ai_provider,
        # Never the real login items from tests.
        autostart=autostart or FakeAutostart(),
        # Never the real installed apps, clipboard, network or Downloads folder.
        app_source=app_source or FakeApps(),
        clipboard=clipboard or FakeClipboard(),
        site_icon=site_icon,
        wol_sender=wol_sender or (lambda _mac, _targets: None),
        upload_folder=lambda: upload_folder or home / "uploads",
    )


def agent_of(app: FastAPI) -> Agent:
    agent: Agent = app.state.agent
    return agent


class Phone:
    """A fake phone speaking the LapClicker protocol over a TestClient WebSocket."""

    def __init__(self, ws: WebSocketTestSession) -> None:
        self.ws = ws
        self._ids = itertools.count(1)
        # Every socket starts with the agent's auth.challenge (the nonce for auth.prove).
        first: dict[str, Any] = ws.receive_json()
        assert first["type"] == "auth.challenge", first
        self.challenge: str = first["payload"]["nonce"]

    def send(self, type_: str, payload: dict[str, Any] | None = None) -> str:
        msg_id = f"c{next(self._ids)}"
        self.ws.send_text(
            json.dumps({"v": 1, "id": msg_id, "type": type_, "payload": payload or {}})
        )
        return msg_id

    def send_raw(self, text: str) -> None:
        self.ws.send_text(text)

    def recv(self) -> dict[str, Any]:
        message: dict[str, Any] = self.ws.receive_json()
        return message

    def recv_type(self, type_: str, limit: int = 20) -> dict[str, Any]:
        for _ in range(limit):
            message = self.recv()
            if message["type"] == type_:
                return message
        msg = f"no {type_!r} message within {limit} messages"
        raise AssertionError(msg)

    def ack_for(self, msg_id: str, limit: int = 20) -> dict[str, Any]:
        for _ in range(limit):
            message = self.recv()
            if message["type"] == "ack" and message["payload"]["id"] == msg_id:
                payload: dict[str, Any] = message["payload"]
                return payload
        msg = f"no ack for {msg_id}"
        raise AssertionError(msg)

    def ack_with(self, msg_id: str, limit: int = 20) -> tuple[dict[str, Any], list[dict[str, Any]]]:
        """The ack for msg_id plus every other message that arrived before it."""
        others: list[dict[str, Any]] = []
        for _ in range(limit):
            message = self.recv()
            if message["type"] == "ack" and message["payload"]["id"] == msg_id:
                payload: dict[str, Any] = message["payload"]
                return payload, others
            others.append(message)
        msg = f"no ack for {msg_id}"
        raise AssertionError(msg)

    def pair(self, code: str, name: str = "Test phone") -> dict[str, Any]:
        self.send("auth.pair", {"code": code, "deviceName": name, "platform": "ios"})
        return self.recv()

    def resume(self, device_id: str, token: str) -> dict[str, Any]:
        self.send("auth.resume", {"deviceId": device_id, "token": token})
        return self.recv()

    def prove(self, device_id: str, token: str, nonce: str | None = None) -> dict[str, Any]:
        """Reconnect the way the Android app does: an HMAC over the nonce, never the token."""
        self.send(
            "auth.prove",
            {"deviceId": device_id, "proof": proof_for(token, nonce or self.challenge)},
        )
        return self.recv()


def proof_for(token: str, nonce: str) -> str:
    return auth_proof(hash_token(token), nonce)


@contextmanager
def phone(client: TestClient, origin: str = ORIGIN) -> Iterator[Phone]:
    with client.websocket_connect("/ws", headers={"origin": origin}) as ws:
        yield Phone(ws)


def pair_new(client: TestClient, app: FastAPI, name: str = "Test phone") -> tuple[str, str, str]:
    """Pair a device and return (device_id, token, role)."""
    code = agent_of(app).pairing.current()[0]
    with phone(client) as p:
        reply = p.pair(code, name)
    assert reply["type"] == "auth.ok", reply
    payload = reply["payload"]
    return payload["deviceId"], payload["token"], payload["role"]
