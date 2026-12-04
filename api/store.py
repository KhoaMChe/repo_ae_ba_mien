"""Kho lưu kế hoạch tạm (SQLite), TTL 7 ngày.

Chỉ lưu: id ngẫu nhiên, thời điểm tạo, purpose_id, câu trả lời dạng giá trị liệt kê (yes/no/…)
và Plan JSON. KHÔNG lưu câu người dùng gõ, không lưu dữ liệu cá nhân.
"""

from __future__ import annotations

import json
import secrets
import sqlite3
import threading
import time
from pathlib import Path
from typing import Any

TTL_SECONDS = 7 * 24 * 3600


class PlanStore:
    def __init__(self, path: str | Path = ":memory:") -> None:
        self.path = str(path)
        self._lock = threading.Lock()
        self._con = sqlite3.connect(self.path, check_same_thread=False)
        with self._con:
            self._con.execute(
                "CREATE TABLE IF NOT EXISTS plans (id TEXT PRIMARY KEY, created_at REAL, purpose_id TEXT, "
                "answers TEXT, plan TEXT)"
            )
        self.purge()

    def purge(self) -> int:
        with self._lock, self._con:
            cur = self._con.execute("DELETE FROM plans WHERE created_at < ?", (time.time() - TTL_SECONDS,))
            return cur.rowcount

    def save(self, purpose_id: str, answers: dict[str, Any], plan: dict[str, Any]) -> str:
        plan_id = secrets.token_urlsafe(9)
        with self._lock, self._con:
            self._con.execute(
                "INSERT INTO plans VALUES (?,?,?,?,?)",
                (plan_id, time.time(), purpose_id, json.dumps(answers, ensure_ascii=False),
                 json.dumps(plan, ensure_ascii=False, default=str)),
            )
        return plan_id

    def get(self, plan_id: str) -> dict[str, Any] | None:
        with self._lock:
            row = self._con.execute(
                "SELECT created_at, purpose_id, answers, plan FROM plans WHERE id = ?", (plan_id,)
            ).fetchone()
        if row is None or row[0] < time.time() - TTL_SECONDS:
            return None
        return {"id": plan_id, "created_at": row[0], "purpose_id": row[1],
                "answers": json.loads(row[2]), "plan": json.loads(row[3])}
