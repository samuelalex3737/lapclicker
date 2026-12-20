"""The Microsoft Store version: start at sign-in through Windows, and the package itself."""

from __future__ import annotations

import importlib.util
import json
import sys
import xml.etree.ElementTree as ET
from pathlib import Path
from types import ModuleType

import pytest
from fastapi.testclient import TestClient

from lapclicker import __version__, autostart
from lapclicker.autostart import (
    STARTUP_TASK_ID,
    PackagedAutostart,
    StartupOffInWindowsError,
    WindowsAutostart,
    create_autostart,
    in_store_package,
)

from .test_phase9 import LOCAL, WRITE
from .wsclient import make_app

ROOT = Path(__file__).resolve().parents[2]
NS = {
    "f": "http://schemas.microsoft.com/appx/manifest/foundation/windows10",
    "uap5": "http://schemas.microsoft.com/appx/manifest/uap/windows10/5",
    "desktop2": "http://schemas.microsoft.com/appx/manifest/desktop/windows10/2",
}


def parse(text: str) -> ET.Element:
    return ET.fromstring(text)  # noqa: S314 - our own manifest


class FakeStartupTask:
    def __init__(self, state: str = "ENABLED", *, locked: bool = False) -> None:
        self.now = state
        self.locked = locked
        self.reads = 0

    def state(self) -> str:
        self.reads += 1
        return self.now

    def request_enable(self) -> str:
        if not self.locked:
            self.now = "ENABLED"
        return self.now

    def disable(self) -> None:
        self.now = "DISABLED"


def test_start_at_sign_in_is_windows_own_setting() -> None:
    time = [0.0]
    task = FakeStartupTask()
    auto = PackagedAutostart(task, clock=lambda: time[0])
    assert auto.is_enabled() is True
    assert auto.is_enabled() is True
    assert task.reads == 1  # the dashboard asks every few seconds
    auto.disable()
    assert auto.is_enabled() is False
    auto.enable()
    assert auto.is_enabled() is True
    # Turned off in Windows' startup apps: noticed after the short cache.
    task.now = "DISABLED_BY_USER"
    time[0] += 31
    assert auto.is_enabled() is False


def test_what_the_person_turned_off_in_windows_stays_off(isolated_home: Path) -> None:
    auto = PackagedAutostart(FakeStartupTask("DISABLED_BY_USER", locked=True))
    with pytest.raises(StartupOffInWindowsError):
        auto.enable()
    app = make_app(isolated_home, autostart=auto)
    with TestClient(app):
        local = TestClient(app, **LOCAL)  # type: ignore[arg-type]
        reply = local.post("/desktop/api/autostart", json={"enabled": True}, headers=WRITE)
    assert reply.status_code == 400
    assert "Settings > Apps > Startup" in reply.json()["error"]


def test_only_the_store_version_uses_it(monkeypatch: pytest.MonkeyPatch) -> None:
    assert in_store_package() is False
    assert isinstance(create_autostart("windows", ["x.exe"]), WindowsAutostart)
    monkeypatch.setattr(autostart, "in_store_package", lambda: True)
    assert isinstance(create_autostart("windows", ["x.exe"]), PackagedAutostart)


@pytest.mark.skipif(sys.platform != "win32", reason="Windows' startup setting")
def test_outside_a_package_windows_refuses_cleanly() -> None:
    with pytest.raises(OSError, match="startup setting"):
        autostart.PackageStartupTask().state()


@pytest.fixture(scope="module")
def builder() -> ModuleType:
    path = ROOT / "scripts" / "build_store_package.py"
    spec = importlib.util.spec_from_file_location("build_store_package", path)
    assert spec is not None
    assert spec.loader is not None
    module = importlib.util.module_from_spec(spec)
    sys.modules[spec.name] = module
    spec.loader.exec_module(module)
    return module


def test_the_manifest_carries_the_store_identity(builder: ModuleType) -> None:
    identity = builder.Identity("1234Sam.LapClicker", "CN=AB-12", 'Sam & "Co"')
    root = parse(builder.manifest(identity, __version__))
    found = root.find("f:Identity", NS)
    assert found is not None
    assert found.get("Name") == "1234Sam.LapClicker"
    assert found.get("Publisher") == "CN=AB-12"
    assert found.get("Version") == f"{__version__}.0"
    assert root.findtext("f:Properties/f:PublisherDisplayName", namespaces=NS) == 'Sam & "Co"'
    assert "$" not in "".join(root.itertext())


def test_the_manifest_matches_the_program(builder: ModuleType) -> None:
    root = parse(builder.manifest(builder.CHECK_IDENTITY, __version__))
    task = root.find(".//uap5:StartupTask", NS)
    assert task is not None
    assert task.get("TaskId") == STARTUP_TASK_ID
    rules = [
        (r.get("IPProtocol"), r.get("LocalPortMin"), r.get("LocalPortMax"), r.get("Direction"))
        for r in root.findall(".//desktop2:Rule", NS)
    ]
    assert rules == [("TCP", "7777", "7777", "in"), ("UDP", "5353", "5353", "in")]


def test_a_wrong_identity_file_is_refused(builder: ModuleType, tmp_path: Path) -> None:
    path = tmp_path / "store_identity.json"
    good = {"name": "n", "publisher": "CN=x", "publisherDisplayName": "Sam"}
    path.write_text(json.dumps(good), encoding="utf-8")
    assert builder.read_identity(path).publisher == "CN=x"
    path.write_text(json.dumps({**good, "publisher": "x"}), encoding="utf-8")
    with pytest.raises(ValueError, match="CN="):
        builder.read_identity(path)
