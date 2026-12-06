"""Repository layer: tách nguồn dữ liệu khỏi engine.

- YamlRepository: đọc trực tiếp /data (git là lịch sử phiên bản).
- SqliteRepository: đọc file SQLite build từ YAML (`python -m engine.repository build`).
Sau này thêm PostgresRepository (+ pgvector) theo cùng giao diện `get_bundle()`.
"""

from __future__ import annotations

import json
import sqlite3
import sys
from pathlib import Path
from typing import Any, Protocol

from .loader import DEFAULT_DATA_DIR, DataBundle, bundle_from_raw, content_hash, load_bundle, load_raw


class DataRepository(Protocol):
    def get_bundle(self) -> DataBundle: ...


class YamlRepository:
    def __init__(self, data_dir: str | Path | None = None) -> None:
        self.data_dir = Path(data_dir) if data_dir else DEFAULT_DATA_DIR

    def get_bundle(self) -> DataBundle:
        return load_bundle(self.data_dir)


_TABLES = {
    "meta": "key TEXT PRIMARY KEY, value TEXT",
    "purposes": "id TEXT PRIMARY KEY, kind TEXT, name TEXT, doc TEXT",
    "procedures": "code TEXT PRIMARY KEY, official_name TEXT, doc TEXT",
    "procedure_versions": "code TEXT, version TEXT, effective_date TEXT, checked_date TEXT, approved_by TEXT, "
    "PRIMARY KEY (code, version)",
    "questions": "id TEXT PRIMARY KEY, slot TEXT, doc TEXT",
    "field_notes": "id TEXT PRIMARY KEY, date TEXT, place TEXT, doc TEXT",
    "testcases": "id TEXT PRIMARY KEY, file TEXT, doc TEXT",
    "templates": "id TEXT PRIMARY KEY, form_code TEXT, doc TEXT",
}


def build_sqlite(data_dir: Path, db_path: Path) -> None:
    raw = load_raw(data_dir)
    bundle = bundle_from_raw(raw, content_hash(data_dir))  # validate trước khi ghi
    db_path.parent.mkdir(parents=True, exist_ok=True)
    if db_path.exists():
        db_path.unlink()
    con = sqlite3.connect(db_path)
    with con:
        for t, cols in _TABLES.items():
            con.execute(f"CREATE TABLE {t} ({cols})")
        dump = lambda o: json.dumps(o, ensure_ascii=False, default=str)  # noqa: E731
        con.executemany("INSERT INTO meta VALUES (?,?)", [
            ("manifest", dump(raw["manifest"])), ("lexicon", dump(raw["lexicon"])),
            ("content_hash", bundle.content_hash),
        ])
        con.executemany("INSERT INTO purposes VALUES (?,?,?,?)",
                        [(p["id"], p["kind"], p["name"], dump(p)) for p in raw["purposes"]])
        for proc in raw["procedures"].values():
            con.execute("INSERT INTO procedures VALUES (?,?,?)", (proc["code"], proc["official_name"], dump(proc)))
            for v in proc["versions"]:
                con.execute("INSERT INTO procedure_versions VALUES (?,?,?,?,?)",
                            (proc["code"], v["version"], str(v["effective_date"]), str(v["checked_date"]),
                             v.get("approved_by")))
        con.executemany("INSERT INTO questions VALUES (?,?,?)", [(q["id"], q["slot"], dump(q)) for q in raw["questions"]])
        con.executemany("INSERT INTO field_notes VALUES (?,?,?,?)",
                        [(f["id"], str(f["date"]), f["place"], dump(f)) for f in raw["field_notes"]])
        for fname, items in raw["testcases"].items():
            con.executemany("INSERT INTO testcases VALUES (?,?,?)", [(t["id"], fname, dump(t)) for t in items])
        for items in raw["templates"].values():
            con.executemany("INSERT INTO templates VALUES (?,?,?)", [(t["id"], t["form_code"], dump(t)) for t in items])
    con.close()


class SqliteRepository:
    def __init__(self, db_path: str | Path) -> None:
        self.db_path = Path(db_path)
        self._bundle: DataBundle | None = None

    def get_bundle(self) -> DataBundle:
        if self._bundle is None:
            con = sqlite3.connect(self.db_path)
            meta = dict(con.execute("SELECT key, value FROM meta"))
            rows = lambda sql: [json.loads(r[0]) for r in con.execute(sql)]  # noqa: E731
            raw: dict[str, Any] = {
                "manifest": json.loads(meta["manifest"]),
                "lexicon": json.loads(meta["lexicon"]),
                "purposes": rows("SELECT doc FROM purposes ORDER BY rowid"),
                "questions": rows("SELECT doc FROM questions ORDER BY rowid"),
                "field_notes": rows("SELECT doc FROM field_notes ORDER BY rowid"),
                "procedures": {d["code"]: d for d in rows("SELECT doc FROM procedures ORDER BY rowid")},
                "testcases": {"all": rows("SELECT doc FROM testcases ORDER BY rowid")},
                "templates": {"all": rows("SELECT doc FROM templates ORDER BY rowid")},
            }
            con.close()
            self._bundle = bundle_from_raw(raw, meta["content_hash"])
        return self._bundle


def main(argv: list[str]) -> int:
    if len(argv) >= 1 and argv[0] == "build":
        data_dir = Path(argv[1]) if len(argv) > 1 else DEFAULT_DATA_DIR
        db = Path(argv[2]) if len(argv) > 2 else Path("api/knowledge.db")
        build_sqlite(data_dir, db)
        print(f"Đã build {db} từ {data_dir}")
        return 0
    print("Cách dùng: python -m engine.repository build [data_dir] [db_path]")
    return 2


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
