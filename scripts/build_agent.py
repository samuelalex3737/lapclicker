"""Build the LapClicker desktop app: a one-folder PyInstaller bundle in agent/dist/LapClicker/.

uv run --project agent python scripts/build_agent.py [--skip-web]

1. Builds the Remote web app into agent/lapclicker/static/ (unless --skip-web and it exists).
2. Bundles the agent with the web build, the dashboard page and shared/*.default.json
   (as lapclicker/defaults/) so the app runs without the repo.

On Windows and macOS the app has no console window: pairing happens through the tray icon
and the dashboard. On Linux it keeps a console.
"""

from __future__ import annotations

import argparse
import os
import subprocess
import sys
from pathlib import Path

from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
AGENT = ROOT / "agent"
PACKAGE = AGENT / "lapclicker"
STATIC = PACKAGE / "static"
WORK = AGENT / "build" / "pyinstaller"
DIST = AGENT / "dist"
NAME = "LapClicker"

# Imported lazily or by name at runtime, so PyInstaller's analysis can't see them.
HIDDEN = [
    "lapclicker.media.windows",
    "lapclicker.media.macos",
    "lapclicker.media.linux",
    "lapclicker.tray",
    "lapclicker.server",
]
COLLECT_SUBMODULES = ["uvicorn", "lapclicker", "zeroconf"]
COLLECT_ALL_WINDOWS = ["winrt", "pycaw", "comtypes", "screen_brightness_control"]


def run(args: list[str], cwd: Path) -> int:
    print("[build_agent]", " ".join(args))
    return subprocess.run(args, cwd=cwd, check=False).returncode  # noqa: S603 - fixed tools


def build_web() -> int:
    return run([sys.executable, str(ROOT / "scripts" / "build_web.py")], ROOT)


def windows_icon() -> Path:
    WORK.mkdir(parents=True, exist_ok=True)
    target = WORK / "lapclicker.ico"
    source = STATIC / "icons" / "icon-512.png"
    with Image.open(source) as image:
        image.save(target, sizes=[(16, 16), (32, 32), (48, 48), (64, 64), (128, 128), (256, 256)])
    return target


def windows_version_info() -> Path:
    """What Windows shows for the program in Properties, Task Manager and the firewall."""
    source = (PACKAGE / "__init__.py").read_text(encoding="utf-8")
    version = source.split('__version__ = "')[1].split('"')[0]
    numbers = ", ".join([*version.split("."), "0"])
    fields = {
        "CompanyName": NAME,
        "FileDescription": NAME,
        "FileVersion": version,
        "InternalName": NAME,
        "LegalCopyright": "MIT License",
        "OriginalFilename": f"{NAME}.exe",
        "ProductName": NAME,
        "ProductVersion": version,
    }
    strings = ", ".join(f"StringStruct({k!r}, {v!r})" for k, v in fields.items())
    WORK.mkdir(parents=True, exist_ok=True)
    target = WORK / "version_info.txt"
    target.write_text(
        f"VSVersionInfo(ffi=FixedFileInfo(filevers=({numbers}), prodvers=({numbers})), kids=["
        f"StringFileInfo([StringTable('040904B0', [{strings}])]), "
        "VarFileInfo([VarStruct('Translation', [1033, 1200])])])\n",
        encoding="utf-8",
    )
    return target


def pyinstaller_args() -> list[str]:
    sep = os.pathsep
    args = [
        sys.executable,
        "-m",
        "PyInstaller",
        "--noconfirm",
        "--clean",
        "--onedir",
        "--name",
        NAME,
        "--distpath",
        str(DIST),
        "--workpath",
        str(WORK),
        "--specpath",
        str(WORK),
        "--add-data",
        f"{STATIC}{sep}lapclicker/static",
        "--add-data",
        f"{PACKAGE / 'assets'}{sep}lapclicker/assets",
    ]
    for default in sorted((ROOT / "shared").glob("*.default.json")):
        args += ["--add-data", f"{default}{sep}lapclicker/defaults"]
    for module in HIDDEN:
        args += ["--hidden-import", module]
    for package in COLLECT_SUBMODULES:
        args += ["--collect-submodules", package]
    if sys.platform == "win32":
        for package in COLLECT_ALL_WINDOWS:
            args += ["--collect-all", package]
        args += ["--windowed", "--icon", str(windows_icon())]
        args += ["--version-file", str(windows_version_info())]
    elif sys.platform == "darwin":
        args += ["--windowed"]
    args.append(str(AGENT / "packaging" / "entry.py"))
    return args


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument("--skip-web", action="store_true", help="reuse the existing web build")
    args = parser.parse_args()
    if not (args.skip_web and (STATIC / "index.html").is_file()):
        code = build_web()
        if code != 0:
            return code
    code = run(pyinstaller_args(), AGENT)
    if code != 0:
        return code
    exe = DIST / NAME / (f"{NAME}.exe" if sys.platform == "win32" else NAME)
    if not exe.exists():
        print(f"[build_agent] PyInstaller finished but {exe} is missing", file=sys.stderr)
        return 1
    size = sum(f.stat().st_size for f in (DIST / NAME).rglob("*") if f.is_file())
    print(f"[build_agent] built {exe} ({size / 2**20:.0f} MB folder)")
    return 0


if __name__ == "__main__":
    sys.exit(main())
