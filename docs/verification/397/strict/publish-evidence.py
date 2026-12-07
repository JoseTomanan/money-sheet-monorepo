import gzip
import json
import sys
from pathlib import Path
from PIL import Image, ImageChops

source, evidence = map(Path, sys.argv[1:3])
evidence.mkdir(parents=True, exist_ok=True)
screenshots = evidence / "screenshots"
screenshots.mkdir(exist_ok=True)
measurements = source / "measurements.json"
with gzip.GzipFile(filename="", mode="wb", fileobj=(evidence / "measurements.json.gz").open("wb"), mtime=0) as output:
    output.write(measurements.read_bytes())

report = json.loads(measurements.read_text(encoding="utf-8"))
run_index = []
paired = {}
for run in report["runs"]:
    run_index.append({
        "job": run["job"], "build": run["build"], "error": run.get("error"),
        "requests": run["requests"], "unexpected": run["unexpected"], "deletedEntryIds": run["deletes"],
        "frames": [{"name": result["name"], "focus": result["details"]["focus"]["text"]}
                   for result in run["results"]],
    })
    for result in run["results"]:
        name = result["name"]
        stem = name.rsplit("-", 1)[0]
        paired.setdefault(stem, {})[run["build"]] = result

for stem, pair in paired.items():
    if "next" not in pair or "svelte" not in pair:
        continue
    with Image.open(source / (pair["svelte"]["name"] + ".png")) as svelte, Image.open(source / (pair["next"]["name"] + ".png")) as next_image:
        left, right = svelte.convert("RGB"), next_image.convert("RGB")
        side_by_side = Image.new("RGB", (left.width + right.width, max(left.height, right.height)))
        side_by_side.paste(left, (0, 0))
        side_by_side.paste(right, (left.width, 0))
        side_by_side.save(screenshots / (stem + ".webp"), lossless=True, method=4)
        if left.size == right.size:
            diff = ImageChops.difference(left, right)
            pair["differingBounds"] = diff.getbbox()
            red, green, blue = diff.split()
            mask = ImageChops.lighter(red, ImageChops.lighter(green, blue))
            pair["differingPixels"] = left.width * left.height - mask.histogram()[0]
        anchors = ((1, 80), (2, 240), (8, 420))
        pair["backgroundSamples"] = [
            {"point": point, "svelte": left.getpixel(point), "next": right.getpixel(point)} for point in anchors
        ]

summary = {
    "browser": report["browser"], "node": report.get("node"), "platform": report.get("platform"),
    "reference": report.get("reference"), "implementation": report.get("implementation"), "runs": run_index,
    "pairs": {
        name: {"differingBounds": pair.get("differingBounds"), "differingPixels": pair.get("differingPixels"),
               "backgroundSamples": pair.get("backgroundSamples")}
        for name, pair in paired.items() if "backgroundSamples" in pair
    },
}
(evidence / "runs.json").write_text(json.dumps(summary, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
print(f'{len(run_index)} runs, {len(summary["pairs"])} PNG-to-lossless-WebP paired captures')
for run in run_index:
    if run["error"] or run["unexpected"]:
        print(run["build"], run["job"], run["error"], run["unexpected"])
