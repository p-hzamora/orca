"""File locks, file swaps and command lines that behave the same on Windows and POSIX."""

import asyncio
import os
import shlex
import sys
import time
from collections.abc import Callable
from pathlib import Path

_IN_USE_SECONDS = 3.0
_POLL_SECONDS = 0.02

if sys.platform == "win32":
    import errno
    import msvcrt

    def _lock(fd: int) -> None:
        # LK_LOCK gives up after ten tries, so poll to wait as long as flock does.
        while True:
            try:
                msvcrt.locking(fd, msvcrt.LK_NBLCK, 1)
                return
            except OSError as error:
                if error.errno in {errno.EBADF, errno.EINVAL}:
                    raise
            time.sleep(_POLL_SECONDS)

    def _unlock(fd: int) -> None:
        # Windows may release a closed handle's lock late, so unlock it first.
        msvcrt.locking(fd, msvcrt.LK_UNLCK, 1)
else:
    import fcntl

    def _lock(fd: int) -> None:
        fcntl.flock(fd, fcntl.LOCK_EX)

    def _unlock(fd: int) -> None:
        fcntl.flock(fd, fcntl.LOCK_UN)


def _acquire(path: Path) -> int:
    fd = os.open(path, os.O_RDWR | os.O_CREAT, 0o666)
    try:
        _lock(fd)
    except BaseException:
        os.close(fd)
        raise
    return fd


def _release(fd: int) -> None:
    try:
        _unlock(fd)
    finally:
        os.close(fd)


async def acquire_lock(path: Path) -> Callable[[], None]:
    """Wait for the exclusive lock on a file, creating it if needed.

    Returns:
        The function that releases the lock.

    Raises:
        OSError: If the lock file cannot be opened or locked.
    """
    # Locking blocks, so wait off the event loop. If the wait is cancelled, the thread still
    # takes the lock later: release it as soon as it arrives.
    pending = asyncio.ensure_future(asyncio.to_thread(_acquire, path))
    try:
        fd = await asyncio.shield(pending)
    except asyncio.CancelledError:
        pending.add_done_callback(
            lambda done: _release(done.result()) if not done.exception() else None
        )
        raise
    return lambda: _release(fd)


def retry_in_use[T](action: Callable[[], T]) -> T:
    """Run a file action, waiting briefly on Windows while another process has the file open.

    POSIX lets a file be replaced or deleted while it is being read; Windows refuses.
    """
    if sys.platform != "win32":
        return action()
    deadline = time.monotonic() + _IN_USE_SECONDS
    while True:
        try:
            return action()
        except PermissionError:
            if time.monotonic() >= deadline:
                raise
        time.sleep(_POLL_SECONDS)


def replace_file(source: str | Path, target: Path) -> None:
    """Move a file over another one atomically."""
    retry_in_use(lambda: os.replace(source, target))


def remove_file(path: Path) -> None:
    """Delete a file; one that is already gone is fine."""
    retry_in_use(lambda: path.unlink(missing_ok=True))


def split_command(command: str) -> list[str]:
    """Split a configured command line; on Windows a backslash is a path separator."""
    lexer = shlex.shlex(command, posix=True, punctuation_chars=False)
    lexer.whitespace_split = True
    lexer.commenters = ""
    if sys.platform == "win32":
        lexer.escape = ""
    return list(lexer)
