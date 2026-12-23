"""Make the Android icons from the web icons: python icons.py (needs Pillow, which the backend already has)."""
from pathlib import Path

from PIL import Image, ImageDraw

HERE = Path(__file__).parent
PUBLIC, RES = HERE.parent / "frontend/public", HERE / "android/app/src/main/res"
SIZES = {"mdpi": 1, "hdpi": 1.5, "xhdpi": 2, "xxhdpi": 3, "xxxhdpi": 4}

full = Image.open(PUBLIC / "icon-maskable-512.png").convert("RGBA")
for name, scale in SIZES.items():
    folder = RES / f"mipmap-{name}"
    # Android cuts the 108 dp picture to a shape and always shows the middle 66 dp.
    big, small = round(108 * scale), round(48 * scale)
    full.resize((big, big), Image.LANCZOS).save(folder / "ic_launcher_foreground.png")
    icon = full.resize((small, small), Image.LANCZOS)
    icon.save(folder / "ic_launcher.png")
    mask = Image.new("L", (small * 4, small * 4))
    ImageDraw.Draw(mask).ellipse((0, 0, small * 4 - 1, small * 4 - 1), fill=255)
    icon.putalpha(mask.resize((small, small), Image.LANCZOS))
    icon.save(folder / "ic_launcher_round.png")
print("corner colour", "#%02x%02x%02x" % full.getpixel((2, 2))[:3])
