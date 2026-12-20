"""
Turns raw Gemini mascot images into the files the site uses.

  1. Save Gemini's outputs as  avatar_raw/neutral.png, avatar_raw/happy.png, avatar_raw/sad.png
     (any format Pillow reads; flat bright-green #00FF00 background, all three framed the same).
  2. python scripts/prepare_avatar.py avatar_raw
  3. It writes public/avatar/{neutral,happy,sad}.png (600x600, transparent background, same crop
     for all three so they line up) and prints the eye positions to paste into src/data/avatar.js.

Requires Pillow + numpy.
"""
import sys
from collections import deque
from pathlib import Path

import numpy as np
from PIL import Image

SIZE = 600
MOODS = ["neutral", "happy", "sad"]


def find(folder: Path, mood: str) -> Path:
    for ext in (".png", ".jpg", ".jpeg", ".webp"):
        p = folder / f"{mood}{ext}"
        if p.exists():
            return p
    sys.exit(f"Missing {mood}.png (or .jpg/.webp) in {folder}")


def key_out(img: Image.Image) -> Image.Image:
    """Chroma-key the flat background (sampled from the corners) to transparency."""
    a = np.asarray(img.convert("RGB")).astype(np.float32)
    h, w, _ = a.shape
    k = 12
    corners = np.concatenate([a[:k, :k].reshape(-1, 3), a[:k, -k:].reshape(-1, 3), a[-k:, :k].reshape(-1, 3), a[-k:, -k:].reshape(-1, 3)])
    bg = np.median(corners, axis=0)
    dist = np.linalg.norm(a - bg, axis=2)
    alpha = np.clip((dist - 40) / (110 - 40), 0, 1)  # soft edge between 40 and 110
    # Despill: pull the key colour's dominant channel back toward the others at the edges.
    dom = int(np.argmax(bg))
    others = [c for c in range(3) if c != dom]
    cap = a[:, :, others].max(axis=2)
    a[:, :, dom] = np.where(alpha < 1, np.minimum(a[:, :, dom], cap), a[:, :, dom])
    rgba = np.dstack([a, alpha * 255]).astype(np.uint8)
    return Image.fromarray(rgba, "RGBA")


def crop_box(alpha: np.ndarray):
    ys, xs = np.where(alpha > 128)
    if not len(xs):
        sys.exit("Background removal left nothing. Is the background a flat colour?")
    x0, x1, y0, y1 = xs.min(), xs.max(), ys.min(), ys.max()
    side = int(max(x1 - x0, y1 - y0) * 1.06)
    cx = (x0 + x1) // 2
    # Bottom-anchored (shoulders sit on the bottom edge), small headroom on top.
    return (cx - side // 2, y1 - side, cx + side // 2, y1)


def eye_centres(img: Image.Image):
    """Two largest near-white blobs in the upper-middle of the face = the empty eyes."""
    small = img.resize((200, 200), Image.LANCZOS)
    a = np.asarray(small).astype(int)
    white = (a[:, :, 0] > 215) & (a[:, :, 1] > 215) & (a[:, :, 2] > 215) & (a[:, :, 3] > 200)
    white[:50, :] = False  # ignore the top (hair highlights)
    white[150:, :] = False  # and the shirt
    seen = np.zeros_like(white)
    blobs = []
    for y in range(200):
        for x in range(200):
            if white[y, x] and not seen[y, x]:
                q, pts = deque([(y, x)]), []
                seen[y, x] = True
                while q:
                    cy, cx = q.popleft()
                    pts.append((cy, cx))
                    for ny, nx in ((cy + 1, cx), (cy - 1, cx), (cy, cx + 1), (cy, cx - 1)):
                        if 0 <= ny < 200 and 0 <= nx < 200 and white[ny, nx] and not seen[ny, nx]:
                            seen[ny, nx] = True
                            q.append((ny, nx))
                if len(pts) >= 12:
                    blobs.append(pts)
    blobs.sort(key=len, reverse=True)
    if len(blobs) < 2:
        return None
    eyes = []
    for pts in blobs[:2]:
        ys, xs = zip(*pts)
        eyes.append({"x": round(sum(xs) / len(xs) / 2, 1), "y": round(sum(ys) / len(ys) / 2, 1), "w": round((max(xs) - min(xs) + 1) / 2, 1)})
    return sorted(eyes, key=lambda e: e["x"])


def main():
    if len(sys.argv) < 2:
        sys.exit(__doc__)
    src = Path(sys.argv[1])
    out = Path(__file__).resolve().parent.parent / "public" / "avatar"
    out.mkdir(parents=True, exist_ok=True)

    keyed = {m: key_out(Image.open(find(src, m))) for m in MOODS}
    box = crop_box(np.asarray(keyed["neutral"])[:, :, 3])
    for m, im in keyed.items():
        if im.size != keyed["neutral"].size:
            im = im.resize(keyed["neutral"].size, Image.LANCZOS)
        im.crop(box).resize((SIZE, SIZE), Image.LANCZOS).save(out / f"{m}.png", optimize=True)
        print(f"wrote public/avatar/{m}.png")

    eyes = eye_centres(Image.open(out / "neutral.png"))
    if eyes:
        print("\nPaste into src/data/avatar.js -> eyes.neutral:")
        print("  [" + ", ".join(f"{{ x: {e['x']}, y: {e['y']} }}" for e in eyes) + "]")
        print(f"  (eye width ~ {eyes[0]['w']}% -> pupilSize ~ {round(eyes[0]['w'] * 0.45, 1)})")
    else:
        print("\nCould not find two white eyes in neutral.png; set eyes by hand (or leave eyes out: no tracking).")


if __name__ == "__main__":
    main()
