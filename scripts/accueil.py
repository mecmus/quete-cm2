"""Compose le paysage de l'écran d'accueil (public/assets/ui/accueil.png) avec les planches du jeu.

À relancer après un changement : python3 scripts/accueil.py (demande Pillow).
"""
import math
import random
from pathlib import Path

from PIL import Image, ImageDraw

ASSETS = Path(__file__).resolve().parent.parent / "public" / "assets"
W, H, T = 400, 240, 16
hasard = random.Random(12)


def planche(nom):
    return Image.open(ASSETS / "tilesets" / f"{nom}.png").convert("RGBA")


nature, house, floor = planche("TilesetNature"), planche("TilesetHouse"), planche("TilesetFloor")
image = Image.new("RGBA", (W, H))
dessin = ImageDraw.Draw(image)


def poser(source, c, r, w, h, x, y):
    morceau = source.crop((c * T, r * T, (c + w) * T, (r + h) * T))
    image.alpha_composite(morceau, (x, y)) if x >= 0 and y >= 0 else image.paste(morceau, (x, y), morceau)


# le ciel du matin
for y in range(130):
    t = y / 130
    dessin.line([(0, y), (W, y)], fill=(int(86 + 150 * t), int(170 + 68 * t), int(232 + 6 * t), 255))
for x, y in [(30, 22), (150, 10), (290, 30), (355, 12)]:
    for dx, dy, r in [(0, 4, 7), (10, 0, 10), (22, 4, 8), (12, 6, 9)]:
        dessin.ellipse([x + dx - r, y + dy - r, x + dx + r, y + dy + r], fill=(255, 255, 255, 235))

# les montagnes, deux rangs
for base, teinte, neige, sommets in [
    (126, (126, 150, 190), (232, 240, 250), [(20, 52), (112, 30), (215, 58), (318, 26), (392, 60)]),
    (138, (86, 116, 140), (246, 246, 250), [(64, 76), (168, 66), (262, 84), (356, 70)]),
]:
    for x, y in sommets:
        demi = int((base - y) * 1.15)
        dessin.polygon([(x - demi, base), (x, y), (x + demi, base)], fill=teinte)
        k = (base - y) // 3
        dessin.polygon([(x - int(k * 1.15), y + k), (x, y), (x + int(k * 1.15), y + k), (x + k // 2, y + k - 4), (x, y + k + 2), (x - k // 2, y + k - 3)], fill=neige)

# la prairie et le chemin qui monte vers le village
dessin.rectangle([0, 128, W, H], fill=floor.getpixel((8, 12 * T + 8)))
for y in range(132, H, 2):
    t = (y - 132) / (H - 132)
    milieu = W / 2 + math.sin(t * 5) * 22 * t
    demi = 5 + 40 * t
    dessin.rectangle([milieu - demi - 2, y, milieu + demi + 2, y + 1], fill=(168, 150, 70, 255))
    dessin.rectangle([milieu - demi, y, milieu + demi, y + 1], fill=floor.getpixel((T + 8, 8 * T + 8)))
for _ in range(240):
    x, y = hasard.randrange(0, W - T), hasard.randrange(134, H - T)
    if abs(x + 8 - W / 2) > 20 + (y - 132) * 0.5:
        poser(floor, hasard.randrange(1, 5), 12, 1, 1, x, y)

# la forêt du fond
for rang, y in enumerate((108, 118, 128)):
    for x in range(-10 + rang * 7, W, 19):
        if abs(x + 16 - W / 2) < 66 + rang * 8:
            continue
        poser(nature, hasard.choice([2, 2, 0, 16]), 0, 2, 2, x + hasard.randrange(-4, 5), y + hasard.randrange(-3, 4))

for _ in range(70):
    x, y = hasard.randrange(8, W - 24), hasard.randrange(176, H - 14)
    if abs(x + 8 - W / 2) > 24 + (y - 132) * 0.5:
        poser(nature, *hasard.choice([(0, 11), (3, 11), (6, 11), (4, 10), (3, 10)]), 1, 1, x, y)

# le village
for c, w, x, y in [(0, 4, 104, 112), (16, 3, 178, 100), (12, 4, 236, 114), (4, 4, 52, 150), (29, 4, 288, 152)]:
    dessin.ellipse([x - 4, y + 40, x + w * T + 4, y + 52], fill=(110, 130, 45, 255))
    poser(house, c, 0, w, 3, x, y)
poser(house, 0, 5, 3, 2, W // 2 - 24, 140)

# les arbres du premier plan et les fleurs
for c, r, w, h, x, y in [(3, 18, 3, 3, 6, 176), (0, 18, 3, 3, 348, 178), (0, 2, 4, 3, -14, 132), (4, 2, 4, 3, 352, 128), (2, 0, 2, 2, 44, 200), (16, 0, 2, 2, 318, 204)]:
    poser(nature, c, r, w, h, x, y)
image.convert("RGB").save(ASSETS / "ui" / "accueil.png", optimize=True)
print("accueil.png", image.size)
