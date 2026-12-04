"""Tiện ích chung cho thực nghiệm DSC: đường dẫn, seed, chỉ số, vẽ biểu đồ."""

from __future__ import annotations

import os
import random
from pathlib import Path

import numpy as np

ROOT = Path(__file__).resolve().parent
DATA = ROOT / "data"
RESULTS = ROOT / "results"
FIGURES = ROOT / "figures"
SEED = 42

# Bảng màu categorical (thứ tự cố định, đã chạy validator: CVD ΔE ≥ 9.1, cần nhãn trực tiếp).
SERIES = ["#2a78d6", "#eb6834", "#1baf7a", "#eda100"]
SURFACE = "#fcfcfb"
INK = "#0b0b0b"
INK_2 = "#52514e"
GRID = "#e4e3df"


def set_seed(seed: int = SEED) -> None:
    random.seed(seed)
    np.random.seed(seed)
    os.environ["PYTHONHASHSEED"] = str(seed)


def ensure_dirs() -> None:
    RESULTS.mkdir(exist_ok=True)
    FIGURES.mkdir(exist_ok=True)


def recall_at_k(ranked: list[str], gold: str, k: int) -> float:
    return float(gold in ranked[:k])


def reciprocal_rank(ranked: list[str], gold: str) -> float:
    return 1.0 / (ranked.index(gold) + 1) if gold in ranked else 0.0


def jaccard(a: set[str], b: set[str]) -> float:
    return len(a & b) / len(a | b) if a | b else 0.0


# ------------------------------------------------------------------ plot ----

def _style(ax) -> None:  # type: ignore[no-untyped-def]
    ax.set_facecolor(SURFACE)
    for s in ("top", "right", "left"):
        ax.spines[s].set_visible(False)
    ax.spines["bottom"].set_color(INK_2)
    ax.tick_params(colors=INK_2, labelsize=9)
    ax.yaxis.grid(True, color=GRID, linewidth=0.8)
    ax.set_axisbelow(True)


def grouped_bars(path: Path, categories: list[str], series: dict[str, list[float]], title: str,
                 ylabel: str, ymax: float = 1.0, fmt: str = "{:.2f}") -> None:
    import matplotlib

    matplotlib.use("Agg")
    import matplotlib.pyplot as plt

    n = len(series)
    width = 0.8 / n
    fig, ax = plt.subplots(figsize=(max(6.5, 1.15 * len(categories) + 2), 4.2), dpi=160)
    fig.patch.set_facecolor(SURFACE)
    _style(ax)
    x = np.arange(len(categories))
    for i, (name, vals) in enumerate(series.items()):
        xs = x - 0.4 + width * (i + 0.5)
        bars = ax.bar(xs, vals, width=width, color=SERIES[i % len(SERIES)], edgecolor=SURFACE,
                      linewidth=2, label=name)
        for b, v in zip(bars, vals):
            ax.text(b.get_x() + b.get_width() / 2, v + ymax * 0.015, fmt.format(v), ha="center", va="bottom",
                    fontsize=7.5, color=INK)
    ax.set_xticks(x, categories, rotation=0)
    ax.set_ylim(0, ymax * 1.12)
    ax.set_ylabel(ylabel, color=INK_2, fontsize=9)
    ax.set_title(title, color=INK, fontsize=11, loc="left", pad=22)
    if n > 1:
        ax.legend(frameon=False, fontsize=8.5, ncol=n, loc="lower left", bbox_to_anchor=(0, 1.0),
                  labelcolor=INK_2, handlelength=1.2)
    fig.tight_layout()
    fig.savefig(path, facecolor=SURFACE)
    plt.close(fig)


def hbars(path: Path, labels: list[str], values: list[float], title: str, xlabel: str,
          xmax: float = 1.0, fmt: str = "{:.2f}") -> None:
    import matplotlib

    matplotlib.use("Agg")
    import matplotlib.pyplot as plt

    fig, ax = plt.subplots(figsize=(7, 0.45 * len(labels) + 1.4), dpi=160)
    fig.patch.set_facecolor(SURFACE)
    ax.set_facecolor(SURFACE)
    for s in ("top", "right", "bottom"):
        ax.spines[s].set_visible(False)
    ax.spines["left"].set_color(INK_2)
    ax.tick_params(colors=INK_2, labelsize=9)
    ax.xaxis.grid(True, color=GRID, linewidth=0.8)
    ax.set_axisbelow(True)
    y = np.arange(len(labels))[::-1]
    ax.barh(y, values, height=0.6, color=SERIES[0], edgecolor=SURFACE, linewidth=2)
    for yi, v in zip(y, values):
        ax.text(v + xmax * 0.01, yi, fmt.format(v), va="center", fontsize=8, color=INK)
    ax.set_yticks(y, labels)
    ax.set_xlim(0, xmax * 1.12)
    ax.set_xlabel(xlabel, color=INK_2, fontsize=9)
    ax.set_title(title, color=INK, fontsize=11, loc="left")
    fig.tight_layout()
    fig.savefig(path, facecolor=SURFACE)
    plt.close(fig)
