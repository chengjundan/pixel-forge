from __future__ import annotations

from collections import defaultdict
import colorsys

import numpy as np

from schemas import PaletteColor


def _classify_prefix(r: int, g: int, b: int) -> tuple[str, float]:
    h, s, v = colorsys.rgb_to_hsv(r / 255, g / 255, b / 255)

    if s < 0.1:
        if v > 0.9:
            return "W", v
        if v < 0.15:
            return "K", v
        return "H", v

    if h > 0.95 or h <= 0.03:
        return "R", v
    if h <= 0.08:
        return "O", v
    if h <= 0.17:
        return "Y", v
    if h <= 0.44:
        return "G", v
    if h <= 0.72:
        return "B", v
    if h <= 0.84:
        return "P", v
    return "M", v


def build_palette_colors(palette: np.ndarray, counts: np.ndarray) -> list[PaletteColor]:
    indexed_colors: list[dict[str, int | str | list[int]]] = []
    groups: dict[str, list[dict[str, int | str | list[int]]]] = defaultdict(list)

    for index, color in enumerate(palette):
        r, g, b = [int(channel) for channel in color]
        prefix, value = _classify_prefix(r, g, b)
        base_rank = int((1 - value) * 30) + 1
        entry = {
            "index": index,
            "prefix": prefix,
            "base_rank": base_rank,
            "rgb": [r, g, b],
            "hex": f"#{r:02x}{g:02x}{b:02x}",
            "count": int(counts[index]),
        }
        groups[prefix].append(entry)
        indexed_colors.append(entry)

    used_codes: set[str] = set()
    code_by_index: dict[int, PaletteColor] = {}
    for prefix, items in groups.items():
        items.sort(key=lambda item: (item["base_rank"], -item["count"], item["index"]))
        next_rank = 1
        for item in items:
            rank = max(int(item["base_rank"]), next_rank)
            code = f"{prefix}{rank}"
            while code in used_codes:
                rank += 1
                code = f"{prefix}{rank}"
            used_codes.add(code)
            next_rank = rank + 1
            code_by_index[item["index"]] = PaletteColor(
                code=code,
                hex=item["hex"],
                rgb=item["rgb"],
                count=item["count"],
            )

    return [code_by_index[index] for index in range(len(indexed_colors))]
