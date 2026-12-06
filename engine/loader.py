"""Đọc kho dữ liệu YAML thành DataBundle đã validate.

Cấu trúc thư mục /data:
  manifest.yaml, purposes.yaml, questions.yaml, lexicon.yaml, field_notes.yaml,
  procedures/*.yaml, testcases/*.yaml
"""

from __future__ import annotations

import hashlib
from dataclasses import dataclass, field
from pathlib import Path
from typing import Any

import yaml

from .schema import (
    ClarifyQuestion,
    DocTemplate,
    FieldNote,
    Lexicon,
    Manifest,
    Procedure,
    Purpose,
    TestCase,
)

DEFAULT_DATA_DIR = Path(__file__).resolve().parent.parent / "data"


@dataclass
class DataBundle:
    manifest: Manifest
    purposes: dict[str, Purpose]
    procedures: dict[str, Procedure]
    questions: dict[str, ClarifyQuestion]
    lexicon: Lexicon
    field_notes: dict[str, FieldNote]
    testcases: list[TestCase] = field(default_factory=list)
    templates: dict[str, DocTemplate] = field(default_factory=dict)
    content_hash: str = ""

    @property
    def data_version(self) -> str:
        return f"{self.manifest.data_version}+{self.content_hash[:8]}"


def _read_yaml(path: Path) -> Any:
    with path.open(encoding="utf-8") as f:
        return yaml.safe_load(f)


def _yaml_files(directory: Path) -> list[Path]:
    if not directory.exists():
        return []
    return sorted(p for p in directory.iterdir() if p.suffix in {".yaml", ".yml"})


def iter_data_files(data_dir: Path) -> list[Path]:
    root = [data_dir / n for n in ("manifest.yaml", "purposes.yaml", "questions.yaml",
                                   "lexicon.yaml", "field_notes.yaml")]
    return [p for p in root if p.exists()] + _yaml_files(data_dir / "procedures") + _yaml_files(
        data_dir / "testcases"
    ) + _yaml_files(data_dir / "templates")


def content_hash(data_dir: Path) -> str:
    h = hashlib.sha256()
    for p in iter_data_files(data_dir):
        h.update(p.relative_to(data_dir).as_posix().encode())
        h.update(p.read_bytes())
    return h.hexdigest()


def load_raw(data_dir: Path) -> dict[str, Any]:
    """Đọc YAML thô (chưa validate) – dùng cho validator để báo lỗi theo file."""
    return {
        "manifest": _read_yaml(data_dir / "manifest.yaml"),
        "purposes": _read_yaml(data_dir / "purposes.yaml") or [],
        "questions": _read_yaml(data_dir / "questions.yaml") or [],
        "lexicon": _read_yaml(data_dir / "lexicon.yaml") or {},
        "field_notes": _read_yaml(data_dir / "field_notes.yaml") or [],
        "procedures": {p.name: _read_yaml(p) for p in _yaml_files(data_dir / "procedures")},
        "testcases": {p.name: _read_yaml(p) or [] for p in _yaml_files(data_dir / "testcases")},
        "templates": {p.name: _read_yaml(p) or [] for p in _yaml_files(data_dir / "templates")},
    }


def bundle_from_raw(raw: dict[str, Any], digest: str = "") -> DataBundle:
    procedures = [Procedure.model_validate(v) for v in raw["procedures"].values()]
    testcases = [TestCase.model_validate(tc) for items in raw["testcases"].values() for tc in items]
    return DataBundle(
        manifest=Manifest.model_validate(raw["manifest"]),
        purposes={p.id: p for p in (Purpose.model_validate(x) for x in raw["purposes"])},
        procedures={p.code: p for p in procedures},
        questions={q.id: q for q in (ClarifyQuestion.model_validate(x) for x in raw["questions"])},
        lexicon=Lexicon.model_validate(raw["lexicon"]),
        field_notes={f.id: f for f in (FieldNote.model_validate(x) for x in raw["field_notes"])},
        testcases=testcases,
        templates={t.id: t for items in raw.get("templates", {}).values()
                   for t in (DocTemplate.model_validate(x) for x in items)},
        content_hash=digest,
    )


_CACHE: dict[str, DataBundle] = {}


def load_bundle(data_dir: str | Path | None = None, *, use_cache: bool = True) -> DataBundle:
    d = Path(data_dir) if data_dir else DEFAULT_DATA_DIR
    digest = content_hash(d)
    key = f"{d.resolve()}::{digest}"
    if use_cache and key in _CACHE:
        return _CACHE[key]
    bundle = bundle_from_raw(load_raw(d), digest)
    _CACHE[key] = bundle
    return bundle
