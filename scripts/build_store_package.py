"""Build the Microsoft Store package: agent/dist/LapClicker-<version>-store.msix.

uv run --project agent python scripts/build_store_package.py [--skip-app] [--check]

Needs agent/packaging/store_identity.json, with the values Partner Center shows under
"Product identity" once the app's name is reserved (docs/MICROSOFT_STORE.md):

    {"name": "...", "publisher": "CN=...", "publisherDisplayName": "..."}

--check builds with a made-up identity into agent/build/, only to prove the package is valid.

The package isn't signed here: Microsoft signs it when the Store publishes it. The tools
(makeappx, makepri) come from the NuGet package Microsoft.Windows.SDK.BuildTools, unpacked into
agent/build/sdk-tools/, or from an installed Windows SDK.
"""

from __future__ import annotations

import argparse
import json
import os
import shutil
import subprocess
import sys
from dataclasses import dataclass
from pathlib import Path
from string import Template
from xml.sax.saxutils import escape

from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
AGENT = ROOT / "agent"
DIST = AGENT / "dist"
APP = DIST / "LapClicker"
BUILD = AGENT / "build"
STAGE = BUILD / "store"
MANIFEST = AGENT / "packaging" / "AppxManifest.xml"
IDENTITY = AGENT / "packaging" / "store_identity.json"
ICON = AGENT / "lapclicker" / "static" / "icons" / "icon-512.png"


@dataclass(frozen=True)
class Identity:
    name: str
    publisher: str
    publisher_display_name: str


CHECK_IDENTITY = Identity("LapClicker.PackageCheck", "CN=LapClicker package check", "LapClicker")


def read_identity(path: Path) -> Identity:
    data = json.loads(path.read_text(encoding="utf-8"))
    identity = Identity(data["name"], data["publisher"], data["publisherDisplayName"])
    if not identity.publisher.startswith("CN="):
        raise ValueError('"publisher" must be the whole CN=... value from Partner Center')
    return identity


def app_version() -> str:
    source = (AGENT / "lapclicker" / "__init__.py").read_text(encoding="utf-8")
    return source.split('__version__ = "')[1].split('"')[0]


def manifest(identity: Identity, version: str) -> str:
    # Comments aside, every $value sits in an attribute or text: escape for both.
    values = {
        "name": identity.name,
        "publisher": identity.publisher,
        "publisher_display_name": identity.publisher_display_name,
        # The Store keeps the fourth number for itself: it must be 0.
        "version": f"{version}.0",
    }
    escaped = {key: escape(value, {'"': "&quot;"}) for key, value in values.items()}
    return Template(MANIFEST.read_text(encoding="utf-8")).safe_substitute(escaped)


def find_tool(name: str) -> Path | None:
    places = [BUILD / "sdk-tools" / "bin"]
    if kits := os.environ.get("PROGRAMFILES(X86)"):
        places.append(Path(kits) / "Windows Kits" / "10" / "bin")
    for place in places:
        found = sorted(place.glob(f"*/x64/{name}.exe"))
        if found:
            return found[-1]
    return None


def write_images(folder: Path) -> None:
    """The icon at every size Windows asks for (Start, taskbar, Store, startup apps)."""
    folder.mkdir(parents=True, exist_ok=True)
    with Image.open(ICON) as source:
        icon = source.convert("RGBA")

    def square(size: int) -> Image.Image:
        return icon.resize((size, size), Image.Resampling.LANCZOS)

    for base, size in (("StoreLogo", 50), ("Square150x150Logo", 150), ("Square44x44Logo", 44)):
        for scale in (100, 200, 400):
            square(size * scale // 100).save(folder / f"{base}.scale-{scale}.png")
    for size in (16, 24, 32, 48, 256):
        for form in ("", "_altform-unplated", "_altform-lightunplated"):
            square(size).save(folder / f"Square44x44Logo.targetsize-{size}{form}.png")
    for scale in (100, 200):
        width, height = 310 * scale // 100, 150 * scale // 100
        wide = Image.new("RGBA", (width, height), (0, 0, 0, 0))
        mark = square(height * 2 // 3)
        wide.paste(mark, ((width - mark.width) // 2, (height - mark.height) // 2))
        wide.save(folder / f"Wide310x150Logo.scale-{scale}.png")


def run(args: list[str]) -> int:
    done = subprocess.run(  # noqa: S603 - Microsoft's tools, with paths built here
        args, cwd=STAGE, check=False, capture_output=True, text=True, errors="replace"
    )
    if done.returncode != 0:
        print(done.stdout[-3000:], done.stderr[-1000:], file=sys.stderr)
    return done.returncode


def pack(identity: Identity, target: Path) -> int:
    makeappx, makepri = find_tool("makeappx"), find_tool("makepri")
    if makeappx is None or makepri is None:
        print(
            "[build_store_package] makeappx and makepri are missing: unpack bin/*/x64 of the "
            "NuGet package Microsoft.Windows.SDK.BuildTools into agent/build/sdk-tools/",
            file=sys.stderr,
        )
        return 1
    if STAGE.exists():
        shutil.rmtree(STAGE)
    shutil.copytree(APP, STAGE)
    write_images(STAGE / "Assets")
    stage_manifest = STAGE / "AppxManifest.xml"
    stage_manifest.write_text(manifest(identity, app_version()), encoding="utf-8")
    config = BUILD / "priconfig.xml"
    steps = [
        [str(makepri), "createconfig", "/cf", str(config), "/dq", "en-US", "/o"],
        [
            *[str(makepri), "new", "/pr", str(STAGE), "/cf", str(config)],
            *["/mn", str(stage_manifest), "/of", str(STAGE / "resources.pri"), "/o"],
        ],
        [str(makeappx), "pack", "/d", str(STAGE), "/p", str(target), "/o"],
    ]
    target.parent.mkdir(parents=True, exist_ok=True)
    for step in steps:
        code = run(step)
        if code != 0:
            print(f"[build_store_package] {Path(step[0]).name} {step[1]} failed", file=sys.stderr)
            return code
    print(f"[build_store_package] built {target} ({target.stat().st_size / 2**20:.1f} MB)")
    return 0


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument("--skip-app", action="store_true", help="reuse agent/dist/LapClicker")
    parser.add_argument("--check", action="store_true", help="validate with a made-up identity")
    args = parser.parse_args()
    if args.check:
        identity, target = CHECK_IDENTITY, BUILD / "LapClicker-check.msix"
    else:
        try:
            identity = read_identity(IDENTITY)
        except FileNotFoundError:
            print(
                f"[build_store_package] {IDENTITY} is missing: see docs/MICROSOFT_STORE.md "
                "(or use --check to only validate the package)",
                file=sys.stderr,
            )
            return 1
        target = DIST / f"LapClicker-{app_version()}-store.msix"
    if not args.skip_app:
        build = [sys.executable, str(ROOT / "scripts" / "build_agent.py")]
        code = subprocess.run(build, cwd=ROOT, check=False).returncode  # noqa: S603
        if code != 0:
            return code
    return pack(identity, target)


if __name__ == "__main__":
    sys.exit(main())
