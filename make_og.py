#!/usr/bin/env python3
"""AIDODO Pay OG image (1200x630) — dark navy · gold · white."""
from PIL import Image, ImageDraw, ImageFont
import os

W, H = 1200, 630
FONT_DIR = os.path.join(os.path.dirname(__file__), "..", "b2b-aidodo", "fonts")
BOLD = os.path.join(FONT_DIR, "NanumGothic-Bold.ttf")
REG = os.path.join(FONT_DIR, "NanumGothic-Regular.ttf")

img = Image.new("RGB", (W, H), (15, 23, 42))
d = ImageDraw.Draw(img)

for y in range(H):
    t = y / H
    d.line([(0, y), (W, y)], fill=(int(15 + 4 * t), int(23 + 8 * t), int(42 + 14 * t)))

glow = Image.new("RGB", (W, H), (0, 0, 0))
gd = ImageDraw.Draw(glow)
gd.ellipse([W * 0.52, -280, W * 1.3, 280], fill=(38, 56, 94))
gd.ellipse([-240, H - 240, 340, H + 220], fill=(60, 44, 20))
img = Image.blend(img, glow, 0.42)
d = ImageDraw.Draw(img)

for x in range(0, W, 64):
    d.line([(x, 0), (x, H)], fill=(24, 33, 53), width=1)
for y in range(0, H, 64):
    d.line([(0, y), (W, y)], fill=(24, 33, 53), width=1)

def f(path, size):
    return ImageFont.truetype(path, size)

# brand mark
d.rounded_rectangle([72, 60, 132, 120], radius=14, fill=(15, 23, 42), outline=(60, 78, 110))
d.line([(85, 108), (102, 74), (119, 108)], fill=(255, 255, 255), width=5)
d.rectangle([115, 104, 123, 112], fill=(176, 131, 68))

d.text((152, 66), "AIDODO PAY", font=f(BOLD, 34), fill=(255, 255, 255))
d.text((154, 108), "NON-CUSTODIAL B2B PAYMENT ORCHESTRATION", font=f(REG, 15), fill=(150, 166, 188))

d.text((72, 196), "One invoice.", font=f(BOLD, 60), fill=(255, 255, 255))
d.text((72, 266), "The right rail.", font=f(BOLD, 60), fill=(240, 201, 138))
d.text((72, 350), "KRW · USD collection through licensed partners — single Korean entity.", font=f(REG, 25), fill=(200, 211, 226))

# rails strip
rails = [("KR", "e-tax invoice · bank transfer · card PG", (176, 131, 68)),
         ("FX", "Airwallex · FX bank T/T", (120, 160, 220)),
         ("PPR", "human approval · TRACE", (150, 170, 150))]
x = 72
for tag, label, color in rails:
    d.rounded_rectangle([x, 430, x + 340, 520], radius=12, fill=(22, 34, 58), outline=(45, 62, 92))
    d.text((x + 18, 446), tag, font=f(BOLD, 20), fill=color)
    d.text((x + 18, 480), label, font=f(REG, 16), fill=(178, 191, 208))
    x += 356

d.text((72, 566), "pay.aidodo.kr  ·  KRSYS Inc.  ·  AIDODO is not a VASP, PG or FX business", font=f(REG, 17), fill=(140, 154, 174))

img.save(os.path.join(os.path.dirname(__file__), "assets", "og-pay.jpg"), "JPEG", quality=90)
print("saved assets/og-pay.jpg")
