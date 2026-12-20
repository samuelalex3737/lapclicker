"""This laptop's fixed id: made once, kept in the data folder.

Phones and other laptops use it to recognise this laptop whatever address the network
gives it. It is random and says nothing about the person or the computer.
"""

from __future__ import annotations

import secrets
from pathlib import Path

AGENT_ID_FILE = "agent-id"


def agent_id(data_dir: Path) -> str:
    """A random id for this laptop, made once and kept in the data folder."""
    path = data_dir / AGENT_ID_FILE
    try:
        value = path.read_text(encoding="ascii").strip()
        if len(value) == 16 and all(c in "0123456789abcdef" for c in value):
            return value
    except OSError:
        pass
    value = secrets.token_hex(8)
    data_dir.mkdir(parents=True, exist_ok=True)
    path.write_text(value, encoding="ascii")
    return value
