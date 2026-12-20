"""The mouse pointer drawn into preview frames (the capture has none of its own)."""

from __future__ import annotations

import io
import sys

import pytest
from PIL import Image

from lapclicker.preview.capture import (
    MssGrabber,
    cursor_fraction,
    encode_frame,
    read_cursor,
)

MAIN = {"left": 0, "top": 0, "width": 1920, "height": 1080}
SECOND = {"left": 1920, "top": -200, "width": 1280, "height": 1024}


def test_pointer_position_as_a_fraction_of_its_monitor() -> None:
    assert cursor_fraction(MAIN, (960, 540)) == (0.5, 0.5)
    assert cursor_fraction(MAIN, (0, 0)) == (0.0, 0.0)
    assert cursor_fraction(SECOND, (1920 + 640, -200 + 512)) == (0.5, 0.5)
    # On another monitor, off the edge, or unknown (lock screen): nothing is drawn.
    assert cursor_fraction(MAIN, (2000, 500)) is None
    assert cursor_fraction(MAIN, (1920, 500)) is None
    assert cursor_fraction(SECOND, (960, 540)) is None
    assert cursor_fraction(MAIN, None) is None


def _decode(jpeg: bytes) -> Image.Image:
    return Image.open(io.BytesIO(jpeg)).convert("RGB")


def _black(width: int, height: int) -> bytes:
    return bytes(width * height * 3)


def test_the_pointer_is_drawn_where_it_is() -> None:
    frame = encode_frame(_black(1920, 1080), (1920, 1080), 480, 90, cursor=(0.5, 0.5))
    img = _decode(frame.jpeg)
    assert img.size == (480, 270)
    # Inside the arrow, just below and right of its tip at (240, 135): white.
    r, g, b = img.getpixel((242, 141))
    assert min(r, g, b) > 200
    # Far from it: still the black screen.
    assert max(img.getpixel((60, 60))) < 30
    assert max(img.getpixel((235, 130))) < 30


def test_no_pointer_means_an_untouched_picture() -> None:
    frame = encode_frame(_black(1920, 1080), (1920, 1080), 480, 90)
    img = _decode(frame.jpeg)
    assert max(img.tobytes()) < 30


def test_a_pointer_at_the_edge_stays_inside_the_picture() -> None:
    frame = encode_frame(_black(640, 360), (640, 360), 480, 90, cursor=(0.999, 0.999))
    assert _decode(frame.jpeg).size == (480, 270)


@pytest.mark.skipif(sys.platform != "win32", reason="reading the real pointer is Windows only")
def test_the_real_pointer_is_read_on_windows() -> None:
    position = read_cursor()
    assert position is not None
    assert all(isinstance(v, int) for v in position)


def test_the_grabber_can_leave_the_pointer_out() -> None:
    # Tests and other systems pass no reader: frames are encoded as captured.
    assert MssGrabber(cursor=None)._cursor is None
