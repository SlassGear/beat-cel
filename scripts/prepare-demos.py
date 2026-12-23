"""Make the two demo projects from Null Matte's coloured-screen knight: key, crop, shrink, pack.

    python scripts/prepare-demos.py ../null-matte/public/demos public/demos
"""
import io
import json
from pathlib import Path
import sys
import zipfile

import numpy as np
from PIL import Image

HEIGHT = 128


def keyed(path, green):
    """Premultiplied RGBA, with the magenta or green of the screen taken out of the edges."""
    rgb = np.asarray(Image.open(path).convert("RGB")).astype(float)
    r, g, b = rgb[..., 0], rgb[..., 1], rgb[..., 2]
    spill = g - np.maximum(r, b) if green else np.minimum(r, b) - g
    alpha = 1 - np.clip((spill - 60) / 60, 0, 1)
    extra = np.clip(spill, 0, None) * (alpha < 1)
    for c in (1,) if green else (0, 2):
        rgb[..., c] -= extra
    return np.dstack([rgb * alpha[..., None], alpha * 255])


def prepare(source, out, id, name, target):
    clip = next(row for row in json.loads((source / "catalog.json").read_text())["demos"] if row["id"] == id)
    red, green, blue = bytes.fromhex(clip["screen"][1:])
    frames = [keyed(source / row["path"], green > max(red, blue)) for row in clip["frames"]]
    solid = np.max([frame[..., 3] for frame in frames], axis=0) > 127
    ys, xs = np.where(solid.any(1))[0], np.where(solid.any(0))[0]
    box = (int(xs[0]), int(ys[0]), int(xs[-1]) + 1, int(ys[-1]) + 1)
    size = (round((box[2] - box[0]) * HEIGHT / (box[3] - box[1])), HEIGHT)
    files, cels = {}, []
    for i, frame in enumerate(frames):
        layers = [np.asarray(Image.fromarray(frame[..., c].astype(np.float32)).resize(size, Image.Resampling.BOX, box=box)) for c in range(4)]
        alpha = layers[3]
        rgb = np.dstack(layers[:3]) / np.maximum(alpha[..., None] / 255, 1e-3)
        hard = alpha > 127
        pixels = np.dstack([np.clip(np.rint(rgb), 0, 255) * hard[..., None], hard * 255]).astype(np.uint8)
        file = io.BytesIO()
        Image.fromarray(pixels, "RGBA").save(file, "PNG", optimize=True)
        path = f"cels/{i:05d}.png"
        files[path] = file.getvalue()
        cels.append({"path": path, "origin": i, "edited": False})
    times = [row["durationMs"] for row in clip["frames"]]
    files["beatcel.json"] = (json.dumps({"schema": "beatcel.project/1", "name": name, "loop": clip["loop"], "durations": times,
                                         "cels": cels, "steps": [{"cel": i, "ms": ms} for i, ms in enumerate(times)]}, ensure_ascii=False) + "\n").encode()
    with zipfile.ZipFile(out / f"{target}.beatcel", "w") as archive:
        for path, data in files.items():
            archive.writestr(zipfile.ZipInfo(path, (2026, 1, 1, 0, 0, 0)), data, zipfile.ZIP_DEFLATED)
    print(target, len(frames), size)


if __name__ == "__main__":
    source, out = map(Path, sys.argv[1:])
    out.mkdir(parents=True, exist_ok=True)
    prepare(source, out, "gate-knight-b-walk-native", "骑士行走", "knight-walk")
    prepare(source, out, "gate-knight-b-slash-native", "骑士挥斩", "knight-slash")
