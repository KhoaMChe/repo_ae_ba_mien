"""Bộ đánh giá biểu thức JSON-logic tối giản, an toàn (không dùng eval()).

Toán tử hỗ trợ: var, ==, !=, in, and, or, !, >, >=, <, <=, missing.
- {"var": "slot"} → giá trị slot, None nếu thiếu.
- {"in": [x, [a, b]]} → x thuộc danh sách.
- Hằng: bool, str, số, None, list.
Hàm thuần: cùng (expr, ctx) → cùng kết quả.
"""

from __future__ import annotations

from collections.abc import Mapping
from typing import Any

OPERATORS = {"var", "==", "!=", "in", "and", "or", "!", ">", ">=", "<", "<=", "missing"}


class LogicError(ValueError):
    pass


def evaluate(expr: Any, ctx: Mapping[str, Any]) -> Any:
    if isinstance(expr, dict):
        if len(expr) != 1:
            raise LogicError(f"Biểu thức phải có đúng 1 toán tử: {expr!r}")
        (op, args), = expr.items()
        if op not in OPERATORS:
            raise LogicError(f"Toán tử không hỗ trợ: {op!r}")
        return _apply(op, args, ctx)
    if isinstance(expr, list):
        return [evaluate(e, ctx) for e in expr]
    return expr


def truthy(expr: Any, ctx: Mapping[str, Any]) -> bool:
    return bool(evaluate(expr, ctx))


def _apply(op: str, args: Any, ctx: Mapping[str, Any]) -> Any:
    if op == "var":
        name = args[0] if isinstance(args, list) else args
        if not isinstance(name, str):
            raise LogicError("var cần tên slot dạng chuỗi")
        return ctx.get(name)
    if op == "missing":
        names = args if isinstance(args, list) else [args]
        return [n for n in names if ctx.get(n) is None]
    if op == "!":
        a = args[0] if isinstance(args, list) else args
        return not bool(evaluate(a, ctx))
    if not isinstance(args, list):
        raise LogicError(f"{op} cần danh sách đối số")
    if op == "and":
        return all(bool(evaluate(a, ctx)) for a in args)
    if op == "or":
        return any(bool(evaluate(a, ctx)) for a in args)
    if len(args) != 2:
        raise LogicError(f"{op} cần đúng 2 đối số")
    left, right = evaluate(args[0], ctx), evaluate(args[1], ctx)
    if op == "==":
        return left == right
    if op == "!=":
        return left != right
    if op == "in":
        if not isinstance(right, list):
            raise LogicError("in cần vế phải là danh sách")
        return left in right
    if left is None or right is None:
        return False
    if op == ">":
        return left > right
    if op == ">=":
        return left >= right
    if op == "<":
        return left < right
    if op == "<=":
        return left <= right
    raise LogicError(op)  # pragma: no cover


def variables(expr: Any) -> set[str]:
    """Tập slot mà biểu thức tham chiếu (dùng cho validator)."""
    found: set[str] = set()
    if isinstance(expr, dict):
        for op, args in expr.items():
            if op == "var":
                name = args[0] if isinstance(args, list) else args
                found.add(str(name))
            elif op == "missing":
                found.update(args if isinstance(args, list) else [args])
            else:
                found |= variables(args)
    elif isinstance(expr, list):
        for e in expr:
            found |= variables(e)
    return found


def check(expr: Any) -> None:
    """Ném LogicError nếu biểu thức sai cú pháp (đánh giá thử với ctx rỗng)."""
    evaluate(expr, {})
