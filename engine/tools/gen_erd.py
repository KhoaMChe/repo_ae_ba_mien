"""Sinh docs/erd.md (Mermaid erDiagram) từ schema Pydantic – luôn khớp code.

Chạy: python -m engine.tools.gen_erd > docs/erd.md   (hoặc make docs-erd)
"""

from __future__ import annotations

import sys
import types
import typing
from typing import Any, get_args, get_origin

from pydantic import BaseModel

from engine.schema import ALL_MODELS

# Quan hệ tham chiếu bằng id (không lồng trong schema) – khai báo tay.
ID_REFS = [
    ("Purpose", "}o--o{", "Procedure", "procedures[].code"),
    ("Purpose", "}o--o{", "ClarifyQuestion", "question_ids"),
    ("CounterStep", "}o--o|", "FieldNote", "field_note_id"),
    ("Rule", "}o--o|", "Document", "target (doc)"),
    ("Rule", "}o--o|", "Procedure", "target (thủ tục kéo theo)"),
    ("TestCase", "}o--||", "Purpose", "purpose_id"),
]


def _models_in(tp: Any) -> list[tuple[type[BaseModel], bool]]:
    """[(model, is_many)] xuất hiện trong annotation."""
    origin = get_origin(tp)
    if isinstance(tp, type) and issubclass(tp, BaseModel):
        return [(tp, False)]
    if origin in (list, typing.List):  # noqa: UP006
        return [(m, True) for m, _ in _models_in(get_args(tp)[0])]
    if origin in (typing.Union, types.UnionType):
        out = []
        for a in get_args(tp):
            out += _models_in(a)
        return out
    return []


def _type_name(tp: Any) -> str:
    s = getattr(tp, "__name__", None) or str(tp)
    s = s.replace("typing.", "").replace("datetime.", "")
    if get_origin(tp) in (list,):
        return "list"
    if get_origin(tp) in (typing.Union, types.UnionType):
        args = [a for a in get_args(tp) if a is not type(None)]
        return _type_name(args[0]) if len(args) == 1 else "union"
    if get_origin(tp) is typing.Literal:
        return "enum"
    if get_origin(tp) is dict:
        return "json"
    return s


def render() -> str:
    lines = [
        "# ERD – sinh tự động từ `engine/schema.py`",
        "",
        "> Không sửa tay. Chạy `make docs-erd` sau khi đổi schema. Quan hệ lồng (YAML lồng nhau) "
        "sinh tự động; quan hệ tham chiếu theo id khai báo trong `engine/tools/gen_erd.py`.",
        "",
        "```mermaid",
        "erDiagram",
    ]
    rels: list[str] = []
    for model in ALL_MODELS:
        lines.append(f"  {model.__name__} {{")
        for name, field in model.model_fields.items():
            nested = _models_in(field.annotation)
            if nested:
                for m, many in nested:
                    card = "||--o{" if many else "||--o|"
                    rels.append(f'  {model.__name__} {card} {m.__name__} : "{name}"')
                continue
            pk = " PK" if name in ("id", "code") and model.__name__ not in ("PurposeProcedure",) else ""
            lines.append(f"    {_type_name(field.annotation)} {name}{pk}")
        lines.append("  }")
    lines += sorted(set(rels))
    lines += [f'  {a} {c} {b} : "{lbl}"' for a, c, b, lbl in ID_REFS]
    lines += ["```", ""]
    return "\n".join(lines)


if __name__ == "__main__":
    sys.stdout.reconfigure(encoding="utf-8")  # type: ignore[attr-defined]
    print(render())
