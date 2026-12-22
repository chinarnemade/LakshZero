"""Attempt limits for login (a password has no attempt counter of its own, unlike the 6-digit codes)."""

import time
from collections import defaultdict, deque

from fastapi import HTTPException, status

_hits: dict[str, deque] = defaultdict(deque)


def limit(key: str, n: int, seconds: int) -> None:
    """Allow n calls per key in a sliding window, else 429.
    shortcut: kept in memory, so it resets on restart and needs the single server process the app already requires."""
    now, q = time.monotonic(), _hits[key]
    while q and q[0] <= now - seconds:
        q.popleft()
    if len(q) >= n:
        raise HTTPException(status.HTTP_429_TOO_MANY_REQUESTS, f"Too many attempts. Try again in {int(q[0] + seconds - now) + 1} s.")
    q.append(now)
