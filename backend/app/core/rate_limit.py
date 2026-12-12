"""Lightweight sliding-window rate limiter for AI vision endpoints."""

import time
from collections import defaultdict, deque
from threading import Lock

from fastapi import HTTPException, status

_WINDOW_SECONDS = 60.0
_MAX_AI_CALLS_PER_WINDOW = 10


class SlidingWindowLimiter:
    """In-memory per-user sliding-window limiter to prevent uncontrolled AI token usage."""

    def __init__(
        self, max_calls: int = _MAX_AI_CALLS_PER_WINDOW, window_s: float = _WINDOW_SECONDS
    ) -> None:
        self._max_calls = max_calls
        self._window_s = window_s
        self._hits: dict[str, deque[float]] = defaultdict(deque)
        self._lock = Lock()

    def check(self, key: str) -> None:
        """Record a call for key or raise HTTP 429 when rate limit is exceeded."""
        now = time.monotonic()
        cutoff = now - self._window_s
        with self._lock:
            bucket = self._hits[key]
            while bucket and bucket[0] < cutoff:
                bucket.popleft()
            if len(bucket) >= self._max_calls:
                raise HTTPException(
                    status_code=status.HTTP_429_TOO_MANY_REQUESTS,
                    detail="Demasiadas solicitudes de análisis IA. Esperá un momento.",
                )
            bucket.append(now)

    def reset(self) -> None:
        """Clear stored timestamps (used in tests)."""
        with self._lock:
            self._hits.clear()


ai_preview_limiter = SlidingWindowLimiter()
