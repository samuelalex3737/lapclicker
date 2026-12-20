"""What the Windows setup file relies on: --start-at-login, opening a second time, the script."""

from __future__ import annotations

import re
import sys
import webbrowser
from pathlib import Path

import httpx
import pytest

from lapclicker import __main__ as entry
from lapclicker import __version__
from lapclicker.config import Config

ROOT = Path(__file__).resolve().parents[2]
SCRIPT = (ROOT / "agent" / "packaging" / "installer.iss").read_text(encoding="utf-8")


class Login:
    """Start at login for this copy; another copy's entry reads as not enabled."""

    def __init__(self, *, enabled: bool = False, broken: bool = False) -> None:
        self.enabled = enabled
        self.broken = broken
        self.calls: list[str] = []

    def is_enabled(self) -> bool:
        return self.enabled

    def enable(self) -> None:
        self.calls.append("enable")
        if self.broken:
            raise OSError("denied")
        self.enabled = True

    def disable(self) -> None:
        self.calls.append("disable")
        self.enabled = False


def test_start_at_login_from_the_installer(monkeypatch: pytest.MonkeyPatch) -> None:
    login = Login()
    monkeypatch.setattr(entry, "create_autostart", lambda _os: login)
    # It only changes the setting: nothing is served and no config is read.
    monkeypatch.setattr(entry, "load_config", lambda: pytest.fail("started the agent"))
    assert entry.main(["--start-at-login", "on"]) == 0
    assert login.enabled is True
    assert entry.main(["--start-at-login", "off"]) == 0
    assert login.calls == ["enable", "disable"]


def test_uninstalling_leaves_another_copys_start_at_login_alone(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    login = Login(enabled=False)
    monkeypatch.setattr(entry, "create_autostart", lambda _os: login)
    assert entry.main(["--start-at-login", "off"]) == 0
    assert login.calls == []


def test_a_refused_change_is_reported(
    monkeypatch: pytest.MonkeyPatch, capsys: pytest.CaptureFixture[str]
) -> None:
    monkeypatch.setattr(entry, "create_autostart", lambda _os: Login(broken=True))
    assert entry.main(["--start-at-login", "on"]) == 1
    assert "denied" in capsys.readouterr().err


def _reply(body: object) -> httpx.Response:
    return httpx.Response(200, json=body, request=httpx.Request("GET", "http://127.0.0.1"))


@pytest.mark.parametrize(
    ("body", "expected"),
    [
        ({"ok": True, "version": "1.1.0", "uptime": 3.5}, True),
        ({"ok": True}, False),
        (["something else"], False),
    ],
)
def test_recognises_itself_on_the_port(
    monkeypatch: pytest.MonkeyPatch, body: object, expected: bool
) -> None:
    monkeypatch.setattr(httpx, "get", lambda *_a, **_k: _reply(body))
    assert entry.already_running(7777, https=False) is expected


def test_nothing_or_no_json_on_the_port_is_not_lapclicker(monkeypatch: pytest.MonkeyPatch) -> None:
    def refuse(*_a: object, **_k: object) -> httpx.Response:
        raise httpx.ConnectError("refused")

    monkeypatch.setattr(httpx, "get", refuse)
    assert entry.already_running(7777, https=True) is False
    page = httpx.Response(200, text="<html>", request=httpx.Request("GET", "http://127.0.0.1"))
    monkeypatch.setattr(httpx, "get", lambda *_a, **_k: page)
    assert entry.already_running(7777, https=False) is False


def _busy(monkeypatch: pytest.MonkeyPatch, *, ours: bool) -> list[str]:
    opened: list[str] = []
    monkeypatch.setattr(entry, "load_config", Config)
    monkeypatch.setattr(entry, "port_problem", lambda _port: "port 7777 is already in use.")
    monkeypatch.setattr(entry, "already_running", lambda _port, https: ours)
    monkeypatch.setattr(webbrowser, "open", opened.append)
    return opened


def test_opening_it_again_shows_the_running_copy(monkeypatch: pytest.MonkeyPatch) -> None:
    opened = _busy(monkeypatch, ours=True)
    assert entry.main([]) == 0
    assert opened == ["http://127.0.0.1:7777/desktop"]


def test_another_program_on_the_port_is_an_error(
    monkeypatch: pytest.MonkeyPatch, capsys: pytest.CaptureFixture[str]
) -> None:
    opened = _busy(monkeypatch, ours=False)
    assert entry.main([]) == 2
    assert opened == []
    assert "already in use" in capsys.readouterr().err


def test_the_setup_script_keeps_its_promises() -> None:
    # An update must be recognised as the same program for ever.
    assert "AppId={{7C1B5E0A-5D0B-4B39-9A63-2F6C0E8D4A17}" in SCRIPT
    # LapClicker itself never runs elevated, though setup does.
    launches = [
        line
        for line in SCRIPT.split("[Run]")[1].split("[UninstallRun]")[0].splitlines()
        if line.startswith('Filename: "{app}')
    ]
    assert len(launches) == 3
    assert all("runasoriginaluser" in line for line in launches)
    # The firewall opens for this program and the local network only.
    [rule] = re.findall(r"advfirewall firewall add rule.*", SCRIPT)
    assert 'program=""{app}' in rule
    assert "remoteip=localsubnet" in rule
    # Uninstalling keeps paired phones unless the person says otherwise.
    assert "MB_DEFBUTTON2, IDNO) = IDYES" in SCRIPT


def test_one_version_everywhere() -> None:
    pyproject = (ROOT / "agent" / "pyproject.toml").read_text(encoding="utf-8")
    package = (ROOT / "web" / "package.json").read_text(encoding="utf-8")
    assert f'version = "{__version__}"' in pyproject
    assert f'"version": "{__version__}"' in package


@pytest.mark.skipif(sys.platform != "win32", reason="the message box is Windows only")
def test_no_message_box_when_run_from_source(capsys: pytest.CaptureFixture[str]) -> None:
    entry.tell("a reason")
    assert "a reason" in capsys.readouterr().err
