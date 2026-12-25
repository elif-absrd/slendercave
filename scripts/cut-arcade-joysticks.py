"""
Cuts the left (player one) joystick out of the arcade cabinet artwork so it can lean.

Input:  src/assets/arcade/arcade-cabinet.webp
Output: src/assets/arcade/arcade-cabinet-base.webp (cabinet with that stick painted out)
        src/assets/arcade/joystick-knob.webp, joystick-shaft.webp (transparent sprites:
        the knob, and the shaft below it, which stretches when the knob moves)
Prints the sprite box and pivot used in app.css (.arcade-terminal-surface__joystick).
Run from the repository root: python scripts/cut-arcade-joysticks.py
"""
import numpy as np
from PIL import Image, ImageFilter

src = Image.open(r'src\assets\arcade\arcade-cabinet.webp').convert('RGBA')
im = np.asarray(src).astype(float)
H, W = im.shape[:2]
rng = np.random.default_rng(7)

# Half-width of the stick by row, measured from the top of the knob.
profile_rel = [(0, 6), (3, 18), (6, 25), (10, 29), (16, 32.5), (22, 35), (30, 37.5), (38, 38.5),
               (66, 38.5), (72, 36.5), (82, 32), (88, 29.5), (96, 27.5), (104, 25.5), (114, 23.5),
               (119, 20.5), (123, 16.5), (127, 13), (130, 12), (150, 12)]
xs_p, ws_p = zip(*profile_rel)
def half_width(rel):
    return float(np.interp(rel, xs_p, ws_p)) if 0 <= rel <= xs_p[-1] else 0.0

# Cabinet rows where the knob ends and where the shaft piece starts.
KNOB_END = 803
SHAFT_START = 792

sticks = {
    'left': dict(top=675, bottom=826, center=lambda y: float(np.interp(y, [745, 760], [306.5, 309.0]))),
}

base = im.copy()
pivots = {}
xs = np.arange(W)
for name, s in sticks.items():
    top, bottom, center = s['top'], s['bottom'], s['center']
    alpha = np.zeros((H, W))
    for y in range(top, bottom + 1):
        hw = half_width(y - top) + 1.0
        alpha[y] = np.clip(hw - np.abs(xs - center(y)) + 0.5, 0, 1)
    alpha = np.asarray(Image.fromarray((alpha * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(0.6))).astype(float) / 255

    cx = center(top + 60)
    x0, x1 = int(cx - 44), int(cx + 46)
    y0, y1 = top - 3, bottom + 2
    sprite = im[y0:y1, x0:x1].copy()
    sprite[..., 3] = alpha[y0:y1, x0:x1] * 255
    # Split where the knob's taper meets the shaft. The shaft piece starts a few
    # rows higher so it stays hidden under the knob when the knob moves.
    knob_end = KNOB_END - y0
    shaft_start = SHAFT_START - y0
    Image.fromarray(sprite[:knob_end].astype(np.uint8)).save('src/assets/arcade/joystick-knob.webp', 'WEBP', quality=92, method=6)
    Image.fromarray(sprite[shaft_start:].astype(np.uint8)).save('src/assets/arcade/joystick-shaft.webp', 'WEBP', quality=92, method=6)
    print('knob rows', 0, knob_end, 'shaft rows', shaft_start, y1 - y0,
          'css: knob height %.3f%%, shaft top %.3f%% height %.3f%%' % (
              knob_end / (y1 - y0) * 100, shaft_start / (y1 - y0) * 100, (y1 - y0 - shaft_start) / (y1 - y0) * 100))
    pivots[name] = dict(x0=x0, y0=y0, w=x1 - x0, h=y1 - y0, pivot_x=center(bottom), pivot_y=bottom)

    # Base: fill each row under the stick from the pixels on both sides.
    for y in range(top - 2, bottom + 1):
        hw = half_width(y - top) + 4 if y >= top else 10
        c = center(y)
        lx, rx = int(np.floor(c - hw)), int(np.ceil(c + hw))
        left = im[y, lx - 3:lx, :3].mean(axis=0)
        right = im[y, rx + 1:rx + 4, :3].mean(axis=0)
        n = max(1, rx - lx)
        for i, x in enumerate(range(lx, rx + 1)):
            t = i / n
            base[y, x, :3] = left * (1 - t) + right * t + rng.normal(0, 2.2, 3)
    px0, px1 = int(cx - 46), int(cx + 48)
    patch = Image.fromarray(np.clip(base[top - 4:bottom + 2, px0:px1], 0, 255).astype(np.uint8))
    base[top - 4:bottom + 2, px0:px1] = np.asarray(patch.filter(ImageFilter.GaussianBlur(0.5))).astype(float)

base[..., 3] = im[..., 3]
Image.fromarray(np.clip(base, 0, 255).astype(np.uint8)).save('src/assets/arcade/arcade-cabinet-base.webp', 'WEBP', quality=90, method=6)
for name, p in pivots.items():
    print(name, {k: round(v, 2) for k, v in p.items()},
          'css: left %.3f%% top %.3f%% width %.3f%% height %.3f%% origin %.2f%% %.2f%%' % (
              p['x0'] / W * 100, p['y0'] / H * 100, p['w'] / W * 100, p['h'] / H * 100,
              (p['pivot_x'] - p['x0']) / p['w'] * 100, (p['pivot_y'] - p['y0']) / p['h'] * 100))


