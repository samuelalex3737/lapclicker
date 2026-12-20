"""Build the Windows setup file: agent/dist/LapClicker-Setup-<version>.exe.

uv run --project agent python scripts/build_installer.py [--skip-app]

1. Builds the standalone app with scripts/build_agent.py (unless --skip-app).
2. Packs it with Inno Setup 6 (free: winget install JRSoftware.InnoSetup).

The result isn't signed: Windows may warn about it, and Smart App Control can block it. See
docs/WINDOWS_INSTALLER.md.
"""

from __future__ import annotations

import argparse
import hashlib
import os
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
AGENT = ROOT / "agent"
DIST = AGENT / "dist"
APP = DIST / "LapClicker"
ICON = AGENT / "build" / "pyinstaller" / "lapclicker.ico"
SCRIPT = AGENT / "packaging" / "installer.iss"


def find_compiler() -> Path | None:
    """Inno Setup's compiler, installed for everyone or just for this person."""
    bases = [
        os.environ.get("PROGRAMFILES(X86)"),
        os.environ.get("PROGRAMFILES"),
        str(Path(os.environ.get("LOCALAPPDATA", "")) / "Programs"),
    ]
    for base in bases:
        if base:
            compiler = Path(base) / "Inno Setup 6" / "ISCC.exe"
            if compiler.is_file():
                return compiler
    return None


def version() -> str:
    for line in (AGENT / "lapclicker" / "__init__.py").read_text(encoding="utf-8").splitlines():
        if line.startswith("__version__"):
            return line.split('"')[1]
    raise RuntimeError("no __version__ in lapclicker/__init__.py")


def compiler_args(compiler: Path, app_version: str) -> list[str]:
    return [
        str(compiler),
        "/Qp",
        f"/DAppVersion={app_version}",
        f"/DSourceDir={APP}",
        f"/DOutputDir={DIST}",
        f"/DIconFile={ICON}",
        str(SCRIPT),
    ]


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument("--skip-app", action="store_true", help="reuse agent/dist/LapClicker")
    args = parser.parse_args()
    if sys.platform != "win32":
        print("[build_installer] the setup file can only be built on Windows", file=sys.stderr)
        return 1
    compiler = find_compiler()
    if compiler is None:
        print(
            "[build_installer] Inno Setup 6 is missing: winget install JRSoftware.InnoSetup",
            file=sys.stderr,
        )
        return 1
    if not args.skip_app:
        build = [sys.executable, str(ROOT / "scripts" / "build_agent.py")]
        code = subprocess.run(build, cwd=ROOT, check=False).returncode  # noqa: S603
        if code != 0:
            return code
    app_version = version()
    command = compiler_args(compiler, app_version)
    code = subprocess.run(command, cwd=ROOT, check=False).returncode  # noqa: S603
    if code != 0:
        return code
    setup = DIST / f"LapClicker-Setup-{app_version}.exe"
    data = setup.read_bytes()
    print(f"[build_installer] built {setup} ({len(data) / 2**20:.1f} MB)")
    print(f"[build_installer] SHA-256 {hashlib.sha256(data).hexdigest()}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
