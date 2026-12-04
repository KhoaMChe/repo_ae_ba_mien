"""Engine tất định cho Trợ lý chuẩn bị hồ sơ. Thuần Python, không I/O mạng (trừ LLM tùy chọn)."""

from .clarify import apply_answers, next_question
from .intent import detect_intent
from .loader import DataBundle, load_bundle
from .rules import Plan, evaluate
from .share import share_text

__all__ = [
    "DataBundle",
    "Plan",
    "apply_answers",
    "detect_intent",
    "evaluate",
    "load_bundle",
    "next_question",
    "share_text",
]
