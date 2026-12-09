"""Screenshots the pages written by gen.js and crops them to content. Usage: python3 shot.py [chrome-path]"""
import os, sys
from playwright.sync_api import sync_playwright
from PIL import Image, ImageChops

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(HERE, 'out')
DEST = os.path.join(HERE, '..', '..', 'images', 'screenshots')
PAGES = [('email-started', '1-email-started'), ('email-completed', '2-email-completed'),
         ('email-failed', '3-email-failed'), ('teams', '4-teams-cards')]

with sync_playwright() as p:
    kw = {'executable_path': sys.argv[1]} if len(sys.argv) > 1 else {}
    b = p.chromium.launch(**kw)
    pg = b.new_page(viewport={'width': 1000, 'height': 600}, device_scale_factor=1.5)
    for src, dst in PAGES:
        png = os.path.join(OUT, src + '.png')
        pg.goto('file://' + os.path.join(OUT, src + '.html')); pg.wait_for_timeout(400)
        pg.screenshot(path=png, full_page=True)
        im = Image.open(png).convert('RGB')
        bg = Image.new('RGB', im.size, im.getpixel((2, 2)))
        x0, y0, x1, y1 = ImageChops.difference(im, bg).getbbox()
        m = 36
        im = im.crop((max(0, x0 - m), max(0, y0 - m), min(im.width, x1 + m), min(im.height, y1 + m)))
        im.quantize(colors=256, method=Image.Quantize.MEDIANCUT).save(os.path.join(DEST, dst + '.png'), optimize=True)
    b.close()
