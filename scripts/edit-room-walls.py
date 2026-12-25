"""Room artwork edits: remove the pillar beside the bean bag, repaint the
right wall, and replace the concrete around the landing door with brick.

Reads  assests/slender_cave.png
Writes assests/slender_cave-edited.png (same 1672 x 941 size)

Run with: python scripts/edit-room-walls.py   (needs Pillow and numpy)

The pillar and everything to its right (the red neon bulkhead, the red wall
and its sconce) is repainted as one even continuation of the brick wall on the
left, so the whole right wall matches the rest of the room.

How it works:
1. The right-hand wall recedes to a vanishing point, so the wall is first
   rectified: in that space brick courses and the window are axis aligned.
2. The wall is split into lighting (a wide blur) and detail (image / lighting).
3. The repainted area is filled with detail copied from the untouched wall in
   overlapping strips joined along minimum-difference seams.
4. The window, which the pillar cut off, gets its missing fourth pane and a
   closing frame.
5. Lighting continues from the untouched wall and settles to the brightness of
   the open wall, so the desk lamp glow fades out naturally.
6. Around the door, brick texture from the back wall is lit with the light the
   concrete received from the door sconce. The door and railings are kept.
"""

from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFilter

ROOT = Path(__file__).resolve().parent.parent
SOURCE = ROOT / 'assests' / 'slender_cave.png'
TARGET = ROOT / 'assests' / 'slender_cave-edited.png'

# Vanishing point of the right wall (from the window head and sill lines).
VX, VY = 856.0, 479.0

# Rectified grid: columns are linear in 1 / (x - VX), rows in (y - VY) / (x - VX).
X0, X1 = 1280.0, 1672.0
H0, H1 = -0.9, 0.35
NZ, NH = 800, 1200
Z0, Z1 = 1 / (X0 - VX), 1 / (X1 - VX)

# Pillar outline in image space.
# The lower left edge is widened to take in the pillar's shadow on the wall.
PILLAR_LEFT = ((1417.0, 0.0), (1428.0, 390.0), (1422.0, 668.0))
PILLAR_RIGHT = ((1587.0, 0.0), (1602.0, 640.0))
PILLAR_BOTTOM_Y = 670
PERSON_TOP_Y = 530
PERSON_LEFT_X = 1465

# Window in rectified space.
WIN_BAND = (448, 577)  # rows holding the window, its head and its sill
WIN_LEFT = 245
WIN_CLIPPED_AT = 412  # first rectified column hidden by the pillar
PANE_PERIOD = 37  # one pane plus one mullion
WIN_RIGHT = 463  # right edge after adding the fourth pane
MULLION = (345, 351)

WALL_SHIFT = 120  # strip offset for rows outside the window band
WINDOW_BAND_SHIFTS = (403, 490, 577)  # strip offsets that skip the window itself
LOWER_ROWS = (1025, 1142)  # rectified rows between the desk top and the baseboard
COURSE_SHIFT = 116  # four brick courses
FLOOR_SHIFT = 40
SEAM_BAND = 16  # extra columns of wall either side used for seam search
LIGHT_RADIUS = 9
LIGHT_FADE = 50  # rectified columns over which edge lighting settles
SHARPEN = 0.35
LAMP_FREE_ROWS = (640, 840)  # rectified rows of wall above the desk lamp glow
BAG_TOP_Y = 575
BASEBOARD_BOTTOM_ROW = 1172  # rectified row where the wall meets the floor


# ---------------------------------------------------------------- helpers

def bilinear(img, xs, ys):
    h, w = img.shape[:2]
    xs = np.clip(xs, 0, w - 1.001)
    ys = np.clip(ys, 0, h - 1.001)
    x0 = np.floor(xs).astype(int)
    y0 = np.floor(ys).astype(int)
    fx = (xs - x0)
    fy = (ys - y0)
    if img.ndim == 3:
        fx, fy = fx[..., None], fy[..., None]
    top = img[y0, x0] * (1 - fx) + img[y0, x0 + 1] * fx
    bottom = img[y0 + 1, x0] * (1 - fx) + img[y0 + 1, x0 + 1] * fx
    return top * (1 - fy) + bottom * fy


def edge_x(edge, y):
    pts = np.array(edge, dtype=np.float32)
    return np.interp(y, pts[:, 1], pts[:, 0])


def image_to_rect(xs, ys):
    z = 1 / (xs - VX)
    h = (ys - VY) * z
    return (z - Z0) / (Z1 - Z0) * (NZ - 1), (h - H0) / (H1 - H0) * (NH - 1)


def rect_grid():
    z, h = np.meshgrid(np.linspace(Z0, Z1, NZ), np.linspace(H0, H1, NH))
    return VX + 1 / z, VY + h / z


def box_blur(arr, radius):
    out = arr
    for axis in (0, 1):
        pad = [(0, 0)] * arr.ndim
        pad[axis] = (radius + 1, radius)
        c = np.cumsum(np.pad(out, pad, mode='edge'), axis=axis)
        n = out.shape[axis]
        hi = np.take(c, np.arange(2 * radius + 1, 2 * radius + 1 + n), axis=axis)
        lo = np.take(c, np.arange(0, n), axis=axis)
        out = (hi - lo) / (2 * radius + 1)
    return out


def masked_blur(rgb, weight, radius, passes=2):
    """Blur using only pixels where weight is 1 (normalized convolution)."""
    num = rgb * weight[..., None]
    den = weight.astype(np.float32)
    for _ in range(passes):
        num = box_blur(num, radius)
        den = box_blur(den, radius)
    return num / np.maximum(den, 1e-4)[..., None]


# ---------------------------------------------------------------- masks

def build_masks(rgb):
    """Return (replace, left_wall, keep).

    replace:   pixels to repaint: the pillar and the whole wall right of it
               up to the baseboard, minus the person and the bean bag.
    left_wall: untouched wall left of the pillar, used as the texture source.
    """
    height, width = rgb.shape[:2]
    ys, xs = np.mgrid[0:height, 0:width].astype(np.float32)
    left = edge_x(PILLAR_LEFT, ys) - 2
    right = edge_x(PILLAR_RIGHT, ys) + 2
    pillar = (xs >= left) & (xs <= right) & (ys <= PILLAR_BOTTOM_Y)

    # Person in front of the pillar: pixels that differ from the pillar colour
    # just above the person's head, both in brightness and in hue.
    px0, px1, py0 = PERSON_LEFT_X, int(PILLAR_RIGHT[1][0]) + 3, PERSON_TOP_Y
    ref = np.median(rgb[py0 - 35:py0, px0:px1], axis=0)
    sub = rgb[py0:PILLAR_BOTTOM_Y + 1, px0:px1]

    def chroma(v):
        return (v[..., 1] + 1) / (v[..., 0] + 1), (v[..., 2] + 1) / (v[..., 0] + 1)

    (sg, sb), (rg, rb) = chroma(sub), chroma(ref)
    dist = np.linalg.norm(sub - ref[None], axis=2) + 150 * np.abs(sg - rg[None]) + 150 * np.abs(sb - rb[None])
    fg = Image.fromarray(((dist > 40) * 255).astype(np.uint8)).filter(ImageFilter.MedianFilter(3))
    core = fg.filter(ImageFilter.MinFilter(5)).filter(ImageFilter.MaxFilter(7))
    person_sub = (np.asarray(fg) > 127) & (np.asarray(core) > 127)
    person_sub = close_mask(person_sub, 5)
    foreground = np.zeros((height, width), bool)
    foreground[py0:PILLAR_BOTTOM_Y + 1, px0:px1] = person_sub

    # Bean bag and hoodie right of the pillar. The bag is deep red with almost
    # no green; the hoodie is dark grey. Everything below the first foreground
    # pixel of a column belongs to the bag.
    bx0 = int(PILLAR_RIGHT[1][0]) - 4
    r, g, b = (rgb[BAG_TOP_Y:, bx0:, i] for i in range(3))
    bag = (((g + 1) / (r + 1) < 0.16) & ((b + 1) / (g + 1) > 0.45)) | (((g + 1) / (r + 1) > 0.4) & (r < 70))
    bag = close_mask(np.asarray(Image.fromarray((bag * 255).astype(np.uint8)).filter(ImageFilter.MedianFilter(5))) > 127, 5)
    bag = np.maximum.accumulate(bag, axis=0)
    foreground[BAG_TOP_Y:, bx0:] |= bag

    _, rows = image_to_rect(np.maximum(xs, X0 + 1), ys)
    wall_rows = rows < BASEBOARD_BOTTOM_ROW
    right_wall = (xs > right) & wall_rows
    replace = (pillar | right_wall) & ~foreground
    left_wall = (xs < left) & ~pillar
    return replace, left_wall, foreground


def close_mask(mask, size):
    img = Image.fromarray((mask * 255).astype(np.uint8))
    return np.asarray(img.filter(ImageFilter.MaxFilter(size)).filter(ImageFilter.MinFilter(size))) > 127


# ---------------------------------------------------------------- seams

def vertical_seam(cost):
    """Minimum-cost top-to-bottom path; returns one column index per row."""
    rows, cols = cost.shape
    acc = cost.copy()
    for r in range(1, rows):
        prev = acc[r - 1]
        best = np.minimum(prev, np.minimum(np.r_[np.inf, prev[:-1]], np.r_[prev[1:], np.inf]))
        acc[r] += best
    path = np.empty(rows, int)
    path[-1] = int(np.argmin(acc[-1]))
    for r in range(rows - 2, -1, -1):
        c = path[r + 1]
        lo, hi = max(c - 1, 0), min(c + 2, cols)
        path[r] = lo + int(np.argmin(acc[r, lo:hi]))
    return path


def horizontal_seam(cost):
    return vertical_seam(cost.T)


def shifted(src, shift):
    out = np.full_like(src, np.nan)
    out[:, shift:] = src[:, : NZ - shift]
    return out


def stitch(layers, bands, rows):
    """Join layers left to right along minimum-difference vertical seams.

    bands[i] = (start, width): per-row start column (array over rows) of the
    overlap in which the seam from layers[i] to layers[i + 1] is searched.
    """
    out = layers[0][rows].copy()
    cols = np.arange(NZ)
    for layer, (start, width) in zip(layers[1:], bands):
        nxt = layer[rows]
        idx = np.clip(start[rows][:, None] + np.arange(width)[None, :], 0, NZ - 1)
        a = np.take_along_axis(out, idx[..., None], axis=1)
        b = np.take_along_axis(nxt, idx[..., None], axis=1)
        cost = np.nansum((a - b) ** 2, axis=2)
        cost[np.isnan(a).any(axis=2) | np.isnan(b).any(axis=2)] = 1e6
        path = vertical_seam(cost)
        cut = start[rows] + path
        take = cols[None, :] >= cut[:, None]
        out = np.where(take[..., None], nxt, out)
    return out


# ---------------------------------------------------------------- main

def smooth_rows(values, radius):
    """Box-smooth a (rows, 3) array along rows, ignoring NaN rows."""
    ok = ~np.isnan(values).any(axis=1)
    idx = np.arange(len(values))
    filled = np.stack([np.interp(idx, idx[ok], values[ok, ch]) for ch in range(3)], axis=1)
    ker = np.ones(2 * radius + 1) / (2 * radius + 1)
    padded = np.pad(filled, ((radius, radius), (0, 0)), mode='edge')
    return np.stack([np.convolve(padded[:, ch], ker, 'valid') for ch in range(3)], axis=1)


def main():
    rgb = np.asarray(Image.open(SOURCE).convert('RGB')).astype(np.float32)
    height, width = rgb.shape[:2]
    replace_mask, left_wall, foreground = build_masks(rgb)

    # Window pixels are lit from outside, so they do not count as wall lighting.
    ys, xs = np.mgrid[0:height, 0:width].astype(np.float32)
    wc, wr = image_to_rect(np.maximum(xs, X0 + 1), ys)
    in_window = (xs > X0) & (wc >= WIN_LEFT - 8) & (wc <= WIN_RIGHT + 4) & (wr >= WIN_BAND[0] - 6) & (wr <= WIN_BAND[1] + 6)
    lit_wall = left_wall & ~in_window & (xs > X0 - 20)

    # Lighting and detail of the untouched wall.
    light = masked_blur(rgb, lit_wall, LIGHT_RADIUS)
    detail = rgb / np.maximum(light, 4.0)

    # Rectify.
    gx, gy = rect_grid()
    rect_detail = bilinear(detail, gx, gy)
    rect_abs = bilinear(rgb, gx, gy)
    rect_light = bilinear(light, gx, gy)
    in_image = (gy >= 0) & (gy <= height - 1)
    rect_left = (bilinear(left_wall.astype(np.float32), gx, gy) > 0.99) & in_image
    rect_lit = (bilinear(lit_wall.astype(np.float32), gx, gy) > 0.99) & in_image
    rect_replace = (bilinear(replace_mask.astype(np.float32), gx, gy) > 0.01) & in_image

    valid = rect_left.copy()
    valid[:, :60] = False  # dark far corner
    valid[880:1040, 100:255] = False  # desk lamp
    valid[1025:, :335] = False  # desk and chair
    valid[WIN_BAND[0]:WIN_BAND[1], WIN_LEFT - 5:] = False
    src = np.where(valid[..., None], rect_detail, np.nan)
    base = np.where(rect_left[..., None], rect_detail, np.nan)

    any_rep = rect_replace.any(axis=1)
    le = np.where(any_rep, rect_replace.argmax(axis=1), NZ - 1)
    # Rows that leave the image at the top still need a left edge for seams.
    le = np.minimum(le, int(np.median(le[any_rep])) + 40)
    rows_all = np.ones(NH, bool)

    def main_fill(rows):
        layers = [base] + [shifted(src, WALL_SHIFT * k) for k in (1, 2, 3, 4)]
        bands = [(le - SEAM_BAND, SEAM_BAND + 10)]
        bands += [(le + WALL_SHIFT * k - 21, 20) for k in (1, 2, 3)]
        return stitch(layers, bands, rows)

    def band_fill(rows):
        layers = [base] + [shifted(src, s) for s in WINDOW_BAND_SHIFTS]
        bands = [(np.full(NH, WIN_RIGHT - 3), 6), (np.full(NH, 552), 90), (np.full(NH, 642), 90)]
        return stitch(layers, bands, rows)

    filled = rect_detail.copy()
    band = np.zeros(NH, bool)
    band[WIN_BAND[0]:WIN_BAND[1]] = True
    filled[~band] = main_fill(~band)
    filled[band] = band_fill(band)

    # Join the window band to the rows above and below along horizontal seams.
    c0 = WIN_RIGHT
    for edge, band_below in ((WIN_BAND[0], True), (WIN_BAND[1], False)):
        strip = np.zeros(NH, bool)
        strip[edge - 10:edge + 10] = True
        m = main_fill(strip)[:, c0:]
        w = band_fill(strip)[:, c0:]
        cost = np.nansum((m - w) ** 2, axis=2)
        cost[np.isnan(m).any(axis=2) | np.isnan(w).any(axis=2)] = 1e6
        path = horizontal_seam(cost)
        below = np.arange(20)[:, None] >= path[None, :]
        lower, upper = (w, m) if band_below else (m, w)
        filled[edge - 10:edge + 10, c0:] = np.where(below[..., None], lower, upper)

    # Near the floor the wall left of the pillar is too short to copy from (the
    # desk is in the way), so copy brick courses from higher up instead.
    lower = np.zeros(NH, bool)
    lower[LOWER_ROWS[0]:LOWER_ROWS[1]] = True
    from_above = np.full_like(filled, np.nan)
    from_above[COURSE_SHIFT:] = filled[:-COURSE_SHIFT]
    edge_band = [(le - SEAM_BAND, SEAM_BAND + 10)]
    filled[lower] = stitch([base, from_above], edge_band, lower)

    r0, r1 = LOWER_ROWS[0] - 10, LOWER_ROWS[0] + 10
    c0 = int(le[r0:r1].min()) - SEAM_BAND
    strip = np.zeros(NH, bool)
    strip[r0:r1] = True
    above = main_fill(strip)[:, c0:]
    below_fill = stitch([base, from_above], edge_band, strip)[:, c0:]
    cost = np.nansum((above - below_fill) ** 2, axis=2)
    cost[np.isnan(above).any(axis=2) | np.isnan(below_fill).any(axis=2)] = 1e6
    path = horizontal_seam(cost)
    below = np.arange(r1 - r0)[:, None] >= path[None, :]
    filled[r0:r1, c0:] = np.where(below[..., None], below_fill, above)

    # Baseboard and floor: plain horizontal repeat from just left of the pillar.
    for r in range(LOWER_ROWS[1], NH):
        for c in range(le[r], NZ):
            filled[r, c] = filled[r, c - FLOOR_SHIFT]

    filled = np.where(np.isnan(filled), 1.0, filled)
    changed = (np.abs(filled - rect_detail).sum(axis=2) > 1e-5) | rect_replace

    # Lighting for the new wall: match the wall at the pillar's left edge and
    # settle to the typical brightness of that wall row further right, so the
    # desk lamp glow fades out instead of streaking across.
    lit_vals = np.where(rect_lit[..., None], rect_light, np.nan)
    cols = np.arange(NZ)
    edge_light = np.full((NH, 3), np.nan)
    row_light = np.full((NH, 3), np.nan)
    for r in range(NH):
        e = le[r]
        near = lit_vals[r, max(e - 14, 0):max(e - 4, 1)]
        if not np.isnan(near).all():
            edge_light[r] = np.nanmean(near, axis=0)
        far = lit_vals[r, 60:max(e - 4, 61)]
        if (~np.isnan(far).any(axis=1)).sum() > 20:
            row_light[r] = np.nanmedian(far, axis=0)
    edge_light = smooth_rows(edge_light, 6)
    row_light = smooth_rows(row_light, 25)
    # The lower rows of the left wall are lit by the desk lamp; further right
    # the wall should be as dim as the open wall above the lamp.
    open_wall = np.nanmedian(row_light[LAMP_FREE_ROWS[0]:LAMP_FREE_ROWS[1]], axis=0)
    lamp_rows = np.arange(NH) >= LAMP_FREE_ROWS[1]
    row_light[lamp_rows] = np.minimum(row_light[lamp_rows], open_wall[None])
    fade = np.exp(-np.maximum(cols[None, :] - le[:, None], 0) / LIGHT_FADE)[..., None]
    target = row_light[:, None] + (edge_light - row_light)[:, None] * fade
    rect_target = np.where((cols[None, :] < le[:, None])[..., None] & rect_lit[..., None], rect_light, target)

    # Complete the window in absolute colour (it is lit from outside).
    r0, r1 = WIN_BAND
    window = rect_abs.copy()
    for c in range(WIN_CLIPPED_AT, WIN_RIGHT):
        window[r0:r1, c] = rect_abs[r0:r1, c - PANE_PERIOD]
    width_m = MULLION[1] - MULLION[0]
    window[r0:r1, WIN_RIGHT - width_m:WIN_RIGHT] = rect_abs[r0:r1, MULLION[0]:MULLION[1]]
    window_cols = np.zeros((NH, NZ), np.float32)
    window_cols[r0:r1, WIN_CLIPPED_AT:WIN_RIGHT] = 1.0

    # Warp back.
    region = xs > X0
    icols, irows = image_to_rect(np.where(region, xs, X0 + 1), ys)
    region &= (icols >= 0) & (icols <= NZ - 1) & (irows >= 0) & (irows <= NH - 1)

    def warp(arr):
        out = np.zeros((height, width) + arr.shape[2:], np.float32)
        out[region] = bilinear(arr, icols[region], irows[region])
        return out

    detail_img = warp(filled)
    light_img = warp(rect_target)
    win_img = warp(window)
    win_alpha = warp(window_cols)
    changed_img = warp(changed.astype(np.float32))

    replace = replace_mask | ((changed_img > 0) & left_wall)
    replace &= ~foreground
    lit = detail_img * light_img
    # The two resampling passes soften the bricks a little; restore crispness.
    lit = lit + SHARPEN * (lit - box_blur(lit, 1))
    out = rgb.copy()
    out[replace] = lit[replace]
    alpha = (win_alpha * replace)[..., None]
    out = out * (1 - alpha) + win_img * alpha
    out, door_wall, bars = brick_door_wall(out)
    out = extend_back_wall(out)
    out = relight_door_wall(out, door_wall, bars)
    out = restore_handrail(out)
    out = restore_ceiling_details(out)
    out = draw_landing_railing(out)
    Image.fromarray(np.clip(out + 0.5, 0, 255).astype(np.uint8)).save(TARGET, optimize=True)
    print(f'Wrote {TARGET} ({int(replace.sum())} pixels replaced)')


# ---------------------------------------------------------------- door wall

# Concrete surfaces on the landing around the door (x0, y0, x1, y1).
DOOR_WALL_PANELS = ((342, 86, 512, 258), (512, 86, 548, 261), (548, 98, 582, 258), (582, 128, 633, 258))
DOOR = (370, 117, 464, 261)  # door and its dark wooden frame, kept as is
RAILING_MIN_X = 470
# New landing railing: x from, x to, top rail y, landing floor y, post xs.
# Geometry follows the original landing railing: a front run from the newel
# post to a corner post, then a short side run receding to the far post.
LANDING_RAIL = (505, 617, 180, 258)  # x from, corner x, top rail y, landing y
LANDING_POSTS = (570, 617)  # posts between the newel and the far side
LANDING_NEWEL = 505
LANDING_FAR = (628, 196)  # far post x and the y where the side top rail meets it
LANDING_MID_RAIL = 217
# Colours sampled from the stair handrail (lit face to shaded underside) and
# its balusters, so every rail reads as the same dark wood.
RAIL_SHADE = ((108, 45, 17), (88, 36, 13), (44, 14, 4), (32, 11, 3))
NEWEL_SHADE = ((104, 43, 16), (52, 18, 6), (38, 13, 4), (30, 10, 3))
POST_SHADE = ((72, 29, 10), (40, 13, 4), (30, 10, 3))
MID_SHADE = ((80, 32, 11), (40, 13, 4), (30, 10, 3))
# Door sconce on the left wall and how far its glow reaches on the door wall.
SCONCE = (318.0, 95.0)
SCONCE_REACH = 150.0
# Brick under full sconce light / back wall brick, per channel, measured on
# the left wall beside the sconce against the shaded back wall.
SCONCE_GAIN = np.array([2.6, 3.6, 1.8], np.float32)
DOOR_WALL_BOX = (342, 86, 633, 258)
# Strip of the back wall right of the landing that continues behind it.
BACK_WALL_BEHIND_LANDING = (512, 128, 633, 258)
# Wall up to the ceiling above the strip: (x from, x to, y from).
BACK_WALL_UNDER_CEILING = ((512, 548, 86), (548, 582, 98))
BACK_WALL_FEATHER = 12
BACK_WALL_LIGHT_REF = (640, 760)  # columns of untouched wall used for row brightness
BACK_WALL_LAMP_FREE_Y = 172  # strip rows above this are rebuilt from lower courses
PIPE = (550, 101, 582, 131)  # left end of the duct under the ceiling
# Ceiling beam coming down to the duct: left and right edges as lines
# (x, y, x, y) and the row where it sits on the duct.
BEAM_LEFT_EDGE = (544.0, 88.0, 550.5, 100.0)
BEAM_RIGHT_EDGE = (577.0, 80.0, 584.0, 100.0)
BEAM_BOTTOM_Y = 102.0
# Stair rail and landing railing only cross the wall right of this.
# The shiny stair handrail, as a line from its lower to its upper end.
HANDRAIL = ((415.0, 320.0), (506.0, 181.0))
# Clean stretch of the back wall (frontal, same scale) used as brick texture.
BACK_WALL_PATCH = (700, 400, 960, 620)
# Concrete to brick colour under the same light, measured on the wall beside
# the door sconce: brick / concrete per channel.
CONCRETE_TO_BRICK = np.array([0.70, 0.56, 0.80], np.float32)
BRICK_CONTRAST = 0.75
BRICK_BRIGHTNESS = 1.15


def brick_door_wall(out):
    """Replace the plain concrete around the landing door with brick."""
    height, width = out.shape[:2]
    ys_all, xs_all = np.mgrid[0:height, 0:width].astype(np.float32)
    region = np.zeros((height, width), bool)
    panels = []
    for x0, y0, x1, y1 in DOOR_WALL_PANELS:
        panel = np.zeros((height, width), bool)
        panel[y0:y1, x0:x1] = True
        panels.append(panel)
        region |= panel
    dx0, dy0, dx1, dy1 = DOOR
    region[dy0:dy1, dx0:dx1] = False
    panels = [panel & region for panel in panels]

    # Railing bars in front of the wall are much darker than the concrete
    # around them, the shiny handrail much brighter. Compare each panel only
    # with itself so the panel edges are not mistaken for bars.
    lum = out.mean(axis=2)
    local_lum = np.zeros((height, width), np.float32)
    for panel in panels:
        local_lum[panel] = masked_blur(lum[..., None], panel, 6)[..., 0][panel]
    (hx0, hy0), (hx1, hy1) = HANDRAIL
    rail_dist = np.abs((hy1 - hy0) * (xs_all - hx0) - (hx1 - hx0) * (ys_all - hy0)) / np.hypot(hx1 - hx0, hy1 - hy0)
    handrail = region & (rail_dist < 2.5) & (lum > 1.2 * local_lum) & (ys_all < hy0) & (ys_all > hy1)
    # Bars lie inside the panels; dark pixels on the panel borders are corners
    # and the door frame shadow, which the new wall replaces.
    inner = np.asarray(Image.fromarray((region * 255).astype(np.uint8)).filter(ImageFilter.MinFilter(5))) > 127
    bars = inner & (lum < 0.6 * local_lum) & (xs_all >= RAILING_MIN_X)
    # The old landing railing is painted out and redrawn by draw_landing_railing.
    bars &= xs_all < LANDING_RAIL[0]
    # Balusters hang below the handrail; dark specks above it are wall stains.
    bars &= xs_all > hx0 + (ys_all - hy0) * (hx1 - hx0) / (hy1 - hy0) - 1
    handrail_keep = xs_all < LANDING_RAIL[0]
    bars = np.asarray(Image.fromarray((bars * 255).astype(np.uint8)).filter(ImageFilter.MaxFilter(3))) > 127
    wall = region & ~bars & ~(handrail & handrail_keep)

    # Light falling on each panel (mostly from the door sconce), blurred within
    # the panel so the corner between the alcove and the column stays crisp.
    light_lum = np.zeros((height, width), np.float32)
    for panel in panels:
        light_lum[panel] = masked_blur(lum[..., None], panel & wall, 8)[..., 0][panel]

    # Ambient occlusion: darker under the ceiling beam, in the left corner and
    # against the door frame, so the wall reads as recessed behind the landing.
    def falloff(dist, size, depth):
        return 1 - depth * np.exp(-np.maximum(dist, 0) / size)

    occlusion = falloff(ys_all - DOOR_WALL_PANELS[0][1], 10, 0.45)
    occlusion *= falloff(xs_all - DOOR_WALL_PANELS[0][0], 8, 0.35)
    frame_dist = np.maximum.reduce([dx0 - xs_all, xs_all - dx1, dy0 - ys_all])
    near_door = (xs_all > dx0 - 20) & (xs_all < dx1 + 20) & (ys_all > dy0 - 20)
    occlusion *= np.where(near_door, falloff(frame_dist, 3, 0.35), 1.0)

    # Brick pattern from the back wall: brightness only, contrast softened, so
    # it takes the warm colour of the light instead of the back wall's tint.
    px0, py0, px1, py1 = BACK_WALL_PATCH
    patch = out[py0:py1, px0:px1].mean(axis=2, keepdims=True)
    pattern = patch / np.maximum(box_blur(box_blur(patch, 10), 10), 4.0)
    pattern = 1 + BRICK_CONTRAST * (np.minimum(pattern, 1.6) - 1)
    ys, xs = np.nonzero(region)
    x_min, y_min = xs.min(), ys.min()
    tile = pattern[(ys - y_min) % pattern.shape[0], (xs - x_min) % pattern.shape[1], 0]

    # Concrete colour under the sconce, converted to brick under the same light.
    hue = np.array([211.0, 101.0, 22.0], np.float32)
    hue /= hue.mean()
    colour = light_lum[ys, xs, None] * hue * CONCRETE_TO_BRICK * BRICK_BRIGHTNESS
    brick = np.zeros_like(out)
    brick[ys, xs] = colour * (tile * occlusion[ys, xs])[:, None]

    result = out.copy()
    result[wall] = brick[wall]
    # Railing bars stay, but their light fringes from the old concrete go.
    result[bars] = np.minimum(out[bars], brick[bars])
    return result, wall, bars


def brick_rise(wall):
    """Height of a whole number of brick courses, found by autocorrelation."""
    ref = wall.mean(axis=2)
    ref = ref - box_blur(ref[..., None], 6)[..., 0]
    best, rise = -np.inf, 0
    for v in range(28, 60):
        score = (ref[: ref.shape[0] - v] * ref[v:]).mean()
        if score > best:
            best, rise = score, v
    return rise


def relight_door_wall(out, wall, bars):
    """Make the door wall one flat brick plane with the back wall: the same
    bricks, in courses that run straight across, lit by the door sconce with a
    smooth falloff so there is no edge where the alcove meets the back wall."""
    bx0, by0, bx1, by1 = DOOR_WALL_BOX
    strip_x0 = BACK_WALL_BEHIND_LANDING[0]
    # Horizontal repeat: a whole number of bricks, so the copied wall continues
    # the courses of the strip behind the landing without a joint.
    ref = out[140:by1, strip_x0:bx1].mean(axis=2)
    ref = ref - box_blur(ref[..., None], 6)[..., 0]
    width = bx1 - strip_x0
    best, shift = -np.inf, 0
    for s in range(strip_x0 - bx0, 300):
        cand = out[140:by1, strip_x0 + s:bx1 + s].mean(axis=2)
        cand = cand - box_blur(cand[..., None], 6)[..., 0]
        score = (ref * cand[:, :width]).mean()
        if score > best:
            best, shift = score, s
    rise = brick_rise(out[140:by1, strip_x0:bx1])
    # Rows near the duct and the ceiling come from lower courses.
    clean_y = 150
    rows = np.arange(by0, by1)
    src_rows = rows.copy()
    while (src_rows < clean_y).any():
        src_rows = np.where(src_rows < clean_y, src_rows + rise, src_rows)
    blend_x = strip_x0 + 28  # the new bricks fade into the strip up to here
    src = out[src_rows][:, bx0 + shift:blend_x + shift].mean(axis=2, keepdims=True)
    # Brick detail (brightness only) without the lighting of where it came from.
    detail = src / np.maximum(box_blur(box_blur(src, 10), 10), 2.0)
    detail = 1 + 0.8 * (np.minimum(detail, 1.5) - 1)
    # Shaded back wall colour per row, taken from the strip next to the alcove.
    row_colour = out[by0:by1, strip_x0 + 3:strip_x0 + 36].mean(axis=1)
    row_colour = box_blur(box_blur(row_colour[:, None, :], 8), 8)[:, 0, :]
    tex = detail * row_colour[:, None, :]

    ys, xs = np.mgrid[by0:by1, bx0:bx1].astype(np.float32)
    dist = np.hypot(xs - SCONCE[0], ys - SCONCE[1])
    glow = np.exp(-(dist / SCONCE_REACH) ** 2)
    # Soft contact shadow under the ceiling and in the corner with the side wall.
    shade = (1 - 0.35 * np.exp(-(ys - by0) / 10)) * (1 - 0.25 * np.exp(-(xs - bx0) / 8))
    dx0, dy0, dx1, dy1 = DOOR
    frame_dist = np.maximum.reduce([dx0 - xs, xs - dx1, dy0 - ys])
    near_door = (xs > dx0 - 20) & (xs < dx1 + 20) & (ys > dy0 - 20)
    shade *= np.where(near_door, 1 - 0.3 * np.exp(-np.maximum(frame_dist, 0) / 3), 1.0)

    box = out[by0:by1, bx0:bx1]
    nb = blend_x - bx0
    alcove = wall[by0:by1, bx0:bx1].copy()
    alcove[:, nb:] = False
    # Inside the alcove the new bricks replace the wall; over the first columns
    # of the strip they fade into it, so the two walls are one surface.
    fade = np.clip((blend_x - np.arange(bx0, blend_x)) / (blend_x - strip_x0), 0, 1)[None, :, None]
    new = box.copy()
    mixed = tex * fade + box[:, :nb] * (1 - fade)
    new[:, :nb][alcove[:, :nb]] = mixed[alcove[:, :nb]]
    alcove_shade = np.where(np.arange(bx0, bx1)[None, :] < strip_x0, shade, 1.0)
    gain = (1 + glow[..., None] * SCONCE_GAIN) * alcove_shade[..., None]
    lit = new * gain
    result = box.copy()
    region = alcove.copy()
    region[:, strip_x0 - bx0:] = True
    result[region] = lit[region]
    bar = bars[by0:by1, bx0:bx1]
    result[bar] = np.minimum(box[bar], lit[bar])
    out[by0:by1, bx0:bx1] = result
    return out


def restore_handrail(out):
    """Put the original stair handrail back where it crosses the door wall.
    Across each row the rail is a lit face and a dark underside, about seven
    pixels wide, ending left of the line through HANDRAIL."""
    source = np.asarray(Image.open(SOURCE).convert('RGB'), np.float32)
    (hx0, hy0), (hx1, hy1) = HANDRAIL
    slope = (hx1 - hx0) / (hy1 - hy0)
    for y in range(int(hy1) + 1, 268):
        xc = hx0 + (y - hy0) * slope
        xa, xb = int(np.floor(xc - 5)), int(np.floor(xc + 2))
        out[y, xa:xb] = source[y, xa:xb]
        # Anti-aliased edges.
        fa = (xc - 5) - np.floor(xc - 5)
        out[y, xa - 1] = out[y, xa - 1] * fa + source[y, xa - 1] * (1 - fa)
    return out


def extend_back_wall(out):
    """Continue the back wall behind the landing by repeating the wall just to
    its right, shifted by a whole number of bricks so the joint is invisible."""
    x0, y0, x1, y1 = BACK_WALL_BEHIND_LANDING
    before = out.copy()
    # The source must lie wholly right of the strip, on the untouched wall.
    span = 180
    ref = out[y0:y1, x1:x1 + 2 * span].mean(axis=2)
    ref = ref - box_blur(ref[..., None], 6)[..., 0]
    best, shift = -np.inf, x1 - x0
    for s in range(x1 - x0 + BACK_WALL_FEATHER, x1 - x0 + BACK_WALL_FEATHER + 40):
        score = (ref[:, :span] * ref[:, s:s + span]).mean()
        if score > best:
            best, shift = score, s
    # Copy, then fade into the original wall over a few columns on the right.
    xe = x1 + BACK_WALL_FEATHER
    copy = out[y0:y1, x0 + shift:xe + shift].copy()
    alpha = np.clip((xe - np.arange(x0, xe)) / BACK_WALL_FEATHER, 0, 1)[None, :, None]
    out[y0:y1, x0:xe] = copy * alpha + out[y0:y1, x0:xe] * (1 - alpha)

    # Above the strip, up to the ceiling, repeat whole brick courses from
    # below, each row scaled to the brightness of the same row of the
    # untouched wall further right, so the shadow under the ceiling matches.
    original = out.copy()
    ref = out[y0:y1, x0:x1].mean(axis=2)
    ref = ref - box_blur(ref[..., None], 6)[..., 0]
    best, rise = -np.inf, 0
    for v in range(28, 60):
        score = (ref[: ref.shape[0] - v] * ref[v:]).mean()
        if score > best:
            best, rise = score, v
    rx0, rx1 = BACK_WALL_LIGHT_REF
    fills = list(BACK_WALL_UNDER_CEILING) + [(x0, xe, y0)]
    for ux0, ux1, uy0 in fills:
        # The strip's top rows were copied from beside a wall lamp, so they
        # are rebuilt from lower courses too.
        y_end = BACK_WALL_LAMP_FREE_Y if ux1 == xe else y0
        fade = np.clip((xe - np.arange(ux0, ux1)) / BACK_WALL_FEATHER, 0, 1)[:, None] if ux1 == xe else 1.0
        for y in range(uy0, y_end):
            src = y
            while src < y_end:
                src += rise
            row = out[src, ux0:ux1]
            target = original[y, rx0:rx1].mean()
            if PIPE[1] <= y < PIPE[3]:
                # The pipe hides the reference wall: blend the rows around it.
                t = (y - PIPE[1]) / (PIPE[3] - PIPE[1])
                target = (1 - t) * original[PIPE[1] - 1, rx0:rx1].mean() + t * original[PIPE[3], rx0:rx1].mean()
            new = row * (target / max(row.mean(), 1.0))
            out[y, ux0:ux1] = new * fade + before[y, ux0:ux1] * (1 - fade)

    return out


def restore_ceiling_details(out):
    """Put the ceiling beam end and the duct back in front of the new wall."""
    source = np.asarray(Image.open(SOURCE).convert('RGB'), np.float32)
    # Beam: a slanted band between two edges, ending on top of the duct.
    scale = 4
    layer = Image.new('L', (out.shape[1] * scale, out.shape[0] * scale), 0)
    (ax, ay, bx, by), (cx, cy, dx, dy), bottom = BEAM_LEFT_EDGE, BEAM_RIGHT_EDGE, BEAM_BOTTOM_Y
    def at(edge_x0, edge_y0, edge_x1, edge_y1, y):
        return edge_x0 + (y - edge_y0) * (edge_x1 - edge_x0) / (edge_y1 - edge_y0)
    top = BACK_WALL_UNDER_CEILING[0][2] - 4
    poly = [(at(ax, ay, bx, by, top), top), (at(cx, cy, dx, dy, top), top),
            (at(cx, cy, dx, dy, bottom), bottom), (at(ax, ay, bx, by, bottom), bottom)]
    ImageDraw.Draw(layer).polygon([(x * scale, y * scale) for x, y in poly], fill=255)
    beam = np.asarray(layer.resize((out.shape[1], out.shape[0]), Image.BOX), np.float32)[..., None] / 255
    out = out * (1 - beam) + source * beam

    # Duct, with its rounded end.
    px0, py0, px1, py1 = PIPE
    ys, xs = np.mgrid[py0:py1, px0:px1]
    cy, ry = (py0 + py1 - 1) / 2, (py1 - py0) / 2
    cap = 8
    keep = (xs >= px0 + cap) | (((xs - px0 - cap) / cap) ** 2 + ((ys - cy) / ry) ** 2 <= 1)
    out[py0:py1, px0:px1][keep] = source[py0:py1, px0:px1][keep]
    return out


def draw_landing_railing(out):
    """Draw the landing railing like the original and in the stair rail's
    colours: a newel post, a front run with a mid rail and a centre post, a
    corner post, and a short side run receding to the far post."""
    x0, xc, top, floor = LANDING_RAIL
    far_x, far_top = LANDING_FAR
    scale = 4
    ox, oy = x0 - 4, top - 4
    w, h = (far_x - x0 + 10) * scale, (floor - top + 8) * scale
    layer = Image.new('RGBA', (w, h), (0, 0, 0, 0))
    draw = ImageDraw.Draw(layer)

    def px(x):
        return (x - ox) * scale

    def py(y):
        return (y - oy) * scale

    def hband(xa, xb, y, colours):
        for i, colour in enumerate(colours):
            draw.rectangle([px(xa), py(y + i), px(xb) - 1, py(y + i + 1) - 1], fill=colour + (255,))

    def vband(x, ya, yb, colours):
        for i, colour in enumerate(colours):
            draw.rectangle([px(x + i), py(ya), px(x + i + 1) - 1, py(yb) - 1], fill=colour + (255,))

    def slant(xa, ya, xb, yb, colours):
        # A receding rail: one parallelogram per shade, stacked downwards.
        for i, colour in enumerate(colours):
            draw.polygon([(px(xa), py(ya + i)), (px(xb), py(yb + i)), (px(xb), py(yb + i + 1)),
                          (px(xa), py(ya + i + 1))], fill=colour + (255,))

    mid = LANDING_MID_RAIL
    mid_far = far_top + (mid - top)
    # Side run first: it is behind the corner post.
    vband(far_x, far_top, floor, POST_SHADE)
    slant(xc, mid, far_x + 2, mid_far, MID_SHADE)
    slant(xc, top, far_x + 2, far_top, RAIL_SHADE)
    # Front run.
    hband(x0, xc, mid, MID_SHADE)
    for x in LANDING_POSTS:
        vband(x, top, floor, POST_SHADE)
    vband(LANDING_NEWEL, top - 1, floor, NEWEL_SHADE)
    hband(x0, xc + 3, top, RAIL_SHADE)

    layer = layer.resize((w // scale, h // scale), Image.LANCZOS)
    rgba = np.asarray(layer, np.float32)
    alpha = rgba[..., 3:] / 255
    box = out[oy:oy + rgba.shape[0], ox:ox + rgba.shape[1]]
    out[oy:oy + rgba.shape[0], ox:ox + rgba.shape[1]] = box * (1 - alpha) + rgba[..., :3] * alpha
    return out


if __name__ == '__main__':
    main()
