"""Regenerate from frontend/ with fonttools[woff]==4.69.1 and brotli==1.2.0.

Pass the Google Fonts ofl/inter/Inter[opsz,wght].ttf as the argument.
Its revision matches the original Fontsource 6.0.1 WOFF2 files.
"""
from copy import deepcopy
from hashlib import sha256
from pathlib import Path
import sys
import json
from itertools import groupby

from fontTools import subset
from fontTools.ttLib import TTFont
from fontTools.varLib.instancer import instantiateVariableFont

inter = Path(sys.argv[1])
if sha256(inter.read_bytes()).hexdigest() != "29160a80ff49ddcab2c97711247e08b1fab27a484a329ce8b813d820dc559031":
    raise ValueError("Expected Inter 4.001 git-66647c0bb")

# Keep printable ASCII plus punctuation used by the shell, mock entries and forms.
ascii_text = set(range(0x20, 0x7F))
sans = ascii_text | set(map(ord, "\u00a0·é×÷–—‘’“”•…↑↓←→−"))
mono = ascii_text | set(map(ord, "\u00a0–—…−"))


ranges = {}


def unicode_range(points):
    result = []
    for _, group in groupby(enumerate(sorted(points)), lambda pair: pair[1] - pair[0]):
        run = [cp for _, cp in group]
        end = f"-{run[-1]:X}" if len(run) > 1 else ""
        result.append(f"U+{run[0]:X}{end}")
    return ",".join(result)


def split(source, family, core, axes, features):
    coverage = set(TTFont(source).getBestCmap())
    ranges[family] = {}
    for part, points in [("core", coverage & core), ("extended", coverage - core)]:
        options = subset.Options()
        options.layout_features = features
        options.name_IDs += [13, 14]
        sub = subset.Subsetter(options)
        sub.populate(unicodes=points)
        face = TTFont(source, recalcTimestamp=False)
        sub.subset(face)
        # Keep the original sparse outlines above the default. Expanding the
        # interpolated points rounds them and alters the 500-weight digits.
        mono_deltas = {}
        if family == "roboto-mono":
            for glyph, variations in face["gvar"].variations.items():
                mono_deltas[glyph] = [deepcopy(v) for v in variations if v.axes["wght"][1] > 0]
        instantiateVariableFont(face, axes, inplace=True, optimize=False)
        if mono_deltas:
            face["gvar"].variations = mono_deltas
        face.flavor = "woff2"
        target = Path("public/fonts") / f"{family}-{part}.woff2"
        face.save(target)
        assert set(TTFont(target).getBestCmap()) == points
        ranges[family][part] = unicode_range(points)
        print(target, len(points), target.stat().st_size)


# Reducing the upper Inter bound rescales variation deltas and changes pixels.
# Preserve shaping, kerning, combining marks and tabular figures for sheet data.
split(inter, "inter", sans, {"opsz": 14, "wght": (400, 900)},
      ["calt", "ccmp", "kern", "locl", "mark", "mkmk", "tnum"])
# Roboto Mono's digits are already tabular. Its only feature is unused smcp.
split("app/RobotoMono-VariableFont_wght.woff2", "roboto-mono", mono,
      {"wght": (400, 700)}, [])

Path("app/font-ranges.json").write_text(json.dumps(ranges, indent=2) + "\n")
