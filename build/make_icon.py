"""生成 GPT Image Studio 的应用图标 build/icon.ico（多尺寸）。"""

import math
import os

from PIL import Image, ImageDraw

OUT_DIR = os.path.join(os.path.dirname(os.path.abspath(__file__)))
OUT_PATH = os.path.join(OUT_DIR, "icon.ico")

SIZES = [16, 24, 32, 48, 64, 128, 256]


def lerp(a, b, t):
    return int(a + (b - a) * t)


def make_icon(size):
    img = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    draw = ImageDraw.Draw(img)

    radius = size * 0.22
    # 圆角遮罩
    mask = Image.new("L", (size, size), 0)
    ImageDraw.Draw(mask).rounded_rectangle([0, 0, size - 1, size - 1], radius=radius, fill=255)

    # 渐变底色
    grad = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    gdraw = ImageDraw.Draw(grad)
    for y in range(size):
        t = y / max(1, size - 1)
        r = lerp(25, 124, t)
        g = lerp(195, 92, t)
        b = lerp(125, 255, t)
        gdraw.line([(0, y), (size, y)], fill=(r, g, b, 255))

    img.paste(grad, (0, 0), mask)
    draw = ImageDraw.Draw(img)

    # 白色四角星（主符号）
    cx, cy = size * 0.5, size * 0.46
    outer = size * 0.20
    inner = size * 0.085
    points = []
    for i in range(8):
        rad = outer if i % 2 == 0 else inner
        ang = -math.pi / 2 + i * math.pi / 4
        points.append((cx + rad * math.cos(ang), cy + rad * math.sin(ang)))
    draw.polygon(points, fill=(255, 255, 255, 255))

    # 装饰小星
    for (sx, sy, sr) in (
        (size * 0.78, size * 0.20, size * 0.045),
        (size * 0.22, size * 0.74, size * 0.032),
        (size * 0.84, size * 0.78, size * 0.024),
    ):
        star = []
        for i in range(8):
            rad = sr if i % 2 == 0 else sr * 0.45
            ang = -math.pi / 2 + i * math.pi / 4
            star.append((sx + rad * math.cos(ang), sy + rad * math.sin(ang)))
        draw.polygon(star, fill=(255, 255, 255, 220))

    return img.resize((size, size), Image.LANCZOS)


icons = [make_icon(s) for s in SIZES]
icons[-1].save(
    OUT_PATH,
    format="ICO",
    sizes=[(s, s) for s in SIZES],
)
print("icon written:", OUT_PATH, os.path.getsize(OUT_PATH), "bytes")
