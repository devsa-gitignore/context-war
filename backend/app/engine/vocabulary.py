"""Field vocabulary and authority cues, loaded from config/patterns.json."""
from __future__ import annotations

import json
import re
from dataclasses import dataclass
from functools import lru_cache
from pathlib import Path
from typing import Literal

CONFIG_PATH = Path(__file__).resolve().parents[2] / "config" / "patterns.json"


@dataclass(frozen=True)
class FieldSpec:
    name: str
    aliases: tuple[str, ...]
    kind: Literal["number", "count", "category"]
    range: tuple[float, float] | None
    default_op: str

    @property
    def alias_re(self) -> str:
        return "(?:" + "|".join(self.aliases) + ")"


@dataclass(frozen=True)
class Vocabulary:
    version: int
    fields: dict[str, FieldSpec]
    cues: dict[str, tuple[str, ...]]

    def cue(self, name: str, text: str) -> bool:
        return any(re.search(pattern, text, re.I) for pattern in self.cues.get(name, ()))


@lru_cache(maxsize=1)
def load_vocabulary(path: str | None = None) -> Vocabulary:
    raw = json.loads(Path(path or CONFIG_PATH).read_text(encoding="utf-8"))
    fields = {
        name: FieldSpec(
            name=name,
            aliases=tuple(spec["aliases"]),
            kind=spec["kind"],
            range=tuple(float(v) for v in spec["range"]) if spec.get("range") else None,
            default_op=spec["default_op"],
        )
        for name, spec in raw["fields"].items()
    }
    cues = {name: tuple(values) for name, values in raw["cues"].items()}
    for entry in raw.get("distilled", []):
        cue_type, phrase = entry.get("cue_type"), entry.get("phrase")
        if cue_type in cues and phrase:
            cues[cue_type] = cues[cue_type] + (re.escape(phrase),)
    return Vocabulary(version=int(raw.get("version", 0)), fields=fields, cues=cues)
