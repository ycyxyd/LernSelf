"""进程内的简单限流（单实例部署够用；多实例部署请换成 Redis）。"""
from __future__ import annotations

import threading
import time
from collections import defaultdict, deque

from fastapi import HTTPException


class RateLimiter:
    def __init__(self) -> None:
        self._hits: dict[str, deque[float]] = defaultdict(deque)
        self._lock = threading.Lock()

    def _trim(self, key: str, window: float, now: float) -> deque[float]:
        q = self._hits[key]
        while q and q[0] <= now - window:
            q.popleft()
        return q

    def check(self, key: str, *, limit: int, window: float, message: str = "操作太频繁，请稍后再试") -> None:
        """超过次数就拒绝。只检查不计数，计数用 hit()。"""
        now = time.monotonic()
        with self._lock:
            if len(self._trim(key, window, now)) >= limit:
                raise HTTPException(429, message)

    def hit(self, key: str) -> None:
        with self._lock:
            self._hits[key].append(time.monotonic())
            if len(self._hits) > 50_000:  # 防止无限增长
                for k in list(self._hits)[:10_000]:
                    self._hits.pop(k, None)

    def reset(self, key: str) -> None:
        with self._lock:
            self._hits.pop(key, None)
