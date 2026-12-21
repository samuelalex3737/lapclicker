"""Wires the mouse and keyboard into the router: input.* and key.* handlers."""

from __future__ import annotations

import asyncio
import contextlib
import time
from collections import Counter
from collections.abc import Awaitable, Callable, Sequence
from dataclasses import dataclass, field
from typing import Any

from lapclicker.connection import Connection
from lapclicker.core import Agent
from lapclicker.input.keyboard import Keyboard, PynputKeyboard, UnsupportedKeyError
from lapclicker.input.mouse import Mouse, PynputMouse
from lapclicker.logging_setup import get_logger, log_event
from lapclicker.protocol import (
    Button,
    InputAbsClick,
    InputButton,
    InputMove,
    InputScroll,
    InputZoom,
    KeyHold,
    KeyPress,
    KeyText,
    Modifier,
    OsName,
    Toast,
)
from lapclicker.router import ActionError
from lapclicker.system.permissions import (
    InputPermission,
    input_permission,
    mac_accessibility_trusted,
)
from lapclicker.system.platform_info import DisplayServer

log = get_logger("input")

# Keys held for games: let go when not asked for again within this time, and at most this many.
HOLD_TIMEOUT_S = 2.0
MAX_HELD_KEYS = 6


@dataclass
class InputDevices:
    mouse: Mouse | None
    keyboard: Keyboard | None
    permission: InputPermission


@dataclass
class DryRunBackend:
    """Records what would have been sent instead of moving the real cursor (``--input-dry-run``)."""

    calls: Counter[str] = field(default_factory=Counter)

    def _record(self, action: str, **fields: Any) -> None:
        self.calls[action] += 1
        log_event(log, "dry_run_input", action=action, **fields)

    def move(self, dx: int, dy: int) -> None:
        self._record("move", dx=dx, dy=dy)

    def move_to(self, x: int, y: int) -> None:
        self._record("move_to", x=x, y=y)

    def press(self, key: object) -> None:
        self._record("press", key=str(key))

    def release(self, key: object) -> None:
        self._record("release", key=str(key))

    def scroll(self, dx: float, dy: float) -> None:
        self._record("scroll", dx=round(dx, 4), dy=round(dy, 4))

    def resolve(self, name: str) -> object:
        return name

    def type(self, text: str) -> None:
        # Typed text is never logged, only its length.
        self._record("type", textLength=len(text))


def detect_input_devices(
    os_name: OsName, display_server: DisplayServer | None, *, dry_run: bool = False
) -> InputDevices:
    if dry_run:
        backend = DryRunBackend()
        return InputDevices(
            Mouse(backend, os_name), Keyboard(backend, os_name), InputPermission(True, None)
        )
    permission = input_permission(os_name, display_server, mac_accessibility_trusted())
    if not permission.available:
        return InputDevices(None, None, permission)
    try:
        mouse = Mouse(PynputMouse(), os_name)
        keyboard = Keyboard(PynputKeyboard(), os_name)
    except Exception as exc:  # any backend failure means "input unavailable"
        log_event(log, "input_backend_failed", level=40, error=repr(exc))
        return InputDevices(
            None, None, InputPermission(False, "Couldn't start mouse and keyboard control.")
        )
    return InputDevices(mouse, keyboard, permission)


@dataclass(frozen=True)
class ScreenRect:
    left: int
    top: int
    width: int
    height: int


MonitorsProvider = Callable[[], Awaitable[list[ScreenRect]]]


def absolute_point(rect: ScreenRect, x: float, y: float) -> tuple[int, int]:
    """Normalised 0..1 coordinates on a monitor to physical virtual-desktop pixels."""
    px = rect.left + round(min(1.0, max(0.0, x)) * (rect.width - 1))
    py = rect.top + round(min(1.0, max(0.0, y)) * (rect.height - 1))
    return px, py


class InputService:
    def __init__(
        self, agent: Agent, devices: InputDevices, monitors: MonitorsProvider | None = None
    ) -> None:
        self._agent = agent
        self._devices = devices
        self._monitors = monitors
        # Buttons each connection is holding, so a dropped phone never leaves a button stuck.
        self._held: dict[str, set[Button]] = {}
        # Keys held for games, per connection, with when each was last asked for. A key not
        # asked for again within HOLD_TIMEOUT_S is let go, so a key can never stay stuck.
        self._held_keys: dict[str, dict[str, float]] = {}
        self._watchdog: asyncio.Task[None] | None = None
        self.clock: Callable[[], float] = time.monotonic

    def register(self) -> None:
        permission = self._devices.permission
        mouse, keyboard = self._devices.mouse, self._devices.keyboard
        if not permission.available or mouse is None or keyboard is None:
            self._agent.set_feature("input", False, permission.reason)
            self._agent.on_connect.append(self._warn_unavailable)
            log_event(log, "input_unavailable", reason=permission.reason)
            return
        self._agent.set_feature("input", True)
        router = self._agent.router
        router.register("input.move", self._move)
        router.register("input.click", self._click)
        router.register("input.down", self._down)
        router.register("input.up", self._up)
        router.register("input.scroll", self._scroll)
        router.register("input.zoom", self._zoom)
        if self._monitors is not None:
            router.register("input.absclick", self._absclick)
        router.register("key.press", self._key_press)
        router.register("key.text", self._key_text)
        router.register("key.down", self._key_down)
        router.register("key.up", self._key_up)
        self._agent.on_disconnect.append(self._release_for)

    @property
    def _mouse(self) -> Mouse:
        mouse = self._devices.mouse
        if mouse is None:
            raise ActionError("Mouse control isn't available on this laptop.")
        return mouse

    @property
    def _keyboard(self) -> Keyboard:
        keyboard = self._devices.keyboard
        if keyboard is None:
            raise ActionError("Keyboard control isn't available on this laptop.")
        return keyboard

    async def _warn_unavailable(self, conn: Connection) -> None:
        reason = self._devices.permission.reason
        if reason and conn.role == "owner":
            await conn.send("toast", Toast(level="warn", message=reason[:300]))

    async def _move(self, _conn: Connection, p: InputMove) -> None:
        self._mouse.move(p.dx, p.dy)

    async def _click(self, conn: Connection, p: InputButton) -> None:
        self._mouse.click(p.button)
        self._held.get(conn.conn_id, set()).discard(p.button)

    async def _down(self, conn: Connection, p: InputButton) -> None:
        self._mouse.down(p.button)
        self._held.setdefault(conn.conn_id, set()).add(p.button)

    async def _up(self, conn: Connection, p: InputButton) -> None:
        self._mouse.up(p.button)
        self._held.get(conn.conn_id, set()).discard(p.button)

    async def _scroll(self, _conn: Connection, p: InputScroll) -> None:
        self._mouse.scroll(p.dx, p.dy)

    async def _zoom(self, _conn: Connection, p: InputZoom) -> None:
        self._keyboard.zoom(p.dir)

    async def _absclick(self, _conn: Connection, p: InputAbsClick) -> None:
        provider = self._monitors
        if provider is None:
            raise ActionError("Tap-to-click isn't available on this laptop.")
        monitors = await provider()
        if not 0 <= p.monitor < len(monitors):
            raise ActionError("That screen isn't connected anymore.")
        x, y = absolute_point(monitors[p.monitor], p.x, p.y)
        self._mouse.click_at(x, y, p.button)

    async def press_key(self, key: str, modifiers: Sequence[Modifier] = ()) -> None:
        try:
            self._keyboard.press(key, modifiers)
        except UnsupportedKeyError as exc:
            raise ActionError(f"The {key} key isn't available on this laptop.") from exc

    async def type_text(self, text: str) -> None:
        # Typing up to 2000 characters takes a moment, so keep the event loop free.
        await asyncio.to_thread(self._keyboard.type_text, text)

    async def _key_press(self, _conn: Connection, p: KeyPress) -> None:
        await self.press_key(p.key, p.modifiers)

    async def _key_text(self, _conn: Connection, p: KeyText) -> None:
        await self.type_text(p.text)

    async def _key_down(self, conn: Connection, p: KeyHold) -> None:
        keys = self._held_keys.setdefault(conn.conn_id, {})
        if p.key not in keys:
            if len(keys) >= MAX_HELD_KEYS:
                raise ActionError(f"At most {MAX_HELD_KEYS} keys can be held at once.")
            try:
                self._keyboard.hold(p.key)
            except UnsupportedKeyError as exc:
                raise ActionError(f"The {p.key} key isn't available on this laptop.") from exc
        keys[p.key] = self.clock()
        if self._watchdog is None or self._watchdog.done():
            self._watchdog = asyncio.get_running_loop().create_task(self._watch_keys())

    async def _key_up(self, conn: Connection, p: KeyHold) -> None:
        keys = self._held_keys.get(conn.conn_id, {})
        if keys.pop(p.key, None) is not None:
            self._keyboard.let_go(p.key)

    def release_stale_keys(self) -> list[str]:
        """Let go of keys nobody asked to keep held lately; returns the keys let go."""
        now = self.clock()
        gone: list[str] = []
        for conn_id, keys in list(self._held_keys.items()):
            for key, seen in list(keys.items()):
                if now - seen > HOLD_TIMEOUT_S:
                    del keys[key]
                    self._let_go(key)
                    gone.append(key)
            if not keys:
                del self._held_keys[conn_id]
        if gone:
            log_event(log, "released_quiet_keys", keys=sorted(gone))
        return gone

    async def _watch_keys(self) -> None:
        while self._held_keys:
            await asyncio.sleep(HOLD_TIMEOUT_S / 4)
            self.release_stale_keys()

    def _let_go(self, key: str) -> None:
        keyboard = self._devices.keyboard
        if keyboard is not None:
            with contextlib.suppress(UnsupportedKeyError):
                keyboard.let_go(key)

    async def _release_for(self, conn: Connection) -> None:
        keys = self._held_keys.pop(conn.conn_id, {})
        for key in keys:
            self._let_go(key)
        if keys:
            log_event(log, "released_keys", conn=conn.conn_id, keys=sorted(keys))
        held = self._held.pop(conn.conn_id, set())
        if not held or self._devices.mouse is None:
            return
        for button in held:
            self._devices.mouse.up(button)
        log_event(log, "released_buttons", conn=conn.conn_id, buttons=sorted(held))


def register_input(
    agent: Agent, devices: InputDevices, monitors: MonitorsProvider | None = None
) -> InputService:
    service = InputService(agent, devices, monitors)
    service.register()
    return service
