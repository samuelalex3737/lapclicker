"""Entry point for the packaged (PyInstaller) LapClicker app."""

import sys

from lapclicker.__main__ import main

if __name__ == "__main__":
    sys.exit(main())
