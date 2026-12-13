"""Limite d'analyses par utilisateur, pour protéger le quota de l'API Gemini.

Stockée en mémoire : suffisant pour une instance unique. Avec plusieurs instances,
il faudrait un stockage partagé (Redis).
"""

import time
from collections import deque
from collections.abc import Callable

from app.errors import ApiError


class SlidingWindowLimiter:
    def __init__(self, limit: int, window_s: int, clock: Callable[[], float] = time.monotonic) -> None:
        self.limit = limit
        self.window_s = window_s
        self.clock = clock
        self._hits: dict[str, deque[float]] = {}

    def check(self, key: str) -> None:
        if self.limit <= 0:
            return
        now = self.clock()
        hits = self._hits.setdefault(key, deque())
        while hits and now - hits[0] >= self.window_s:
            hits.popleft()
        if len(hits) >= self.limit:
            raise ApiError(429, "Trop d'analyses demandées. Réessayez plus tard.")
        hits.append(now)
