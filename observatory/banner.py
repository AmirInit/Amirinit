"""Static profile header. The curves are decorative, separate from Life data."""
from functools import lru_cache
from math import cos, pi, sin
from pathlib import Path

from PIL import Image, ImageChops, ImageDraw, ImageFilter, ImageFont, ImageOps

INK = '#f4f5ff'
MUTED = '#b4bbd2'
VIOLET = '#bdaeff'
MINT = '#77f6d3'
BG = '#0b0d19'
FONT_PATH = Path(__file__).parent / 'fonts' / 'Manrope.ttf'


@lru_cache(maxsize=32)
def font(size, weight=600):
    face = ImageFont.truetype(str(FONT_PATH), size)
    face.set_variation_by_axes([weight])
    return face


def glow(image, center, radii, color):
    gradient = ImageOps.invert(Image.radial_gradient('L')).point(lambda v: 255*(v/255)**2)
    x, y = center
    w, h = radii
    light = Image.new('L', image.size)
    light.paste(gradient.resize((2*w, 2*h)), (x-w, y-h))
    tint = ImageOps.colorize(light, '#000000', color)
    image.paste(ImageChops.add(image, tint))


def ribbon(width, height):
    """Vary the phase of a pair of sinusoidal waves along each strand."""
    scale = 4
    plane = Image.new('L', (width*scale, height*scale))
    pen = ImageDraw.Draw(plane)
    for i in range(32):
        t = i / 31
        points = []
        for x in range(width+1):
            u = x / width
            phase = (u - .5)*2.6*pi + 2.1*t - .1
            y = .53 + .22*cos(phase) + .11*sin(phase*1.6-4.2*t) + .21*(t-.5)
            points.append((x*scale, round(height*scale*y)))
        pen.line(points, fill=round(162+86*abs(2*t-1)**2), width=scale)
    lines = plane.resize((width, height), Image.Resampling.LANCZOS)
    soft = lines.filter(ImageFilter.GaussianBlur(10))
    colors = Image.new('RGB', (width, 1))
    alpha = Image.new('L', (width, 1))
    for x in range(width):
        u = x / width
        colors.putpixel((x, 0), (round(159+43*sin(6*u)), round(109+130*u**2), 255))
        alpha.putpixel((x, 0), round(255*max(0, min(1, (u-.08)/.29))**2))
    light = ImageChops.screen(lines, soft)
    return colors.resize(lines.size), ImageChops.multiply(alpha.resize(lines.size), light)


def banner(image, mobile):
    w = image.width
    x = 38 if mobile else 54
    h = 240 if mobile else 219
    glow(image, (w-155, 113), (510, 310), '#1d133b')
    glow(image, (w, 37), (280, 245), '#021c1b')
    art, alpha = ribbon(473, 108) if mobile else ribbon(640, 197)
    image.paste(art, (w-art.width, -12 if mobile else 8), alpha)
    d = ImageDraw.Draw(image)
    # Folded A from the personal site, antialiased at the display size.
    mark = Image.new('RGBA', (42*4, 38*4))
    pen = ImageDraw.Draw(mark)
    for points, color in (
        ([(16,4),(25,2),(41,35),(32,35),(20,12)], '#8b70ee'),
        ([(1,35),(17,2),(26,2),(10,35)], VIOLET),
        ([(15,35),(21,22),(28,35)], VIOLET),
    ):
        pen.polygon([(4*a, 4*b) for a, b in points], color)
    mark = mark.resize((42, 38), Image.Resampling.LANCZOS)
    y = 37 if mobile else 26
    image.paste(mark, (x, y), mark)
    d.text((x+56, y+18), 'A M I R I N I T', font=font(21, 800), fill=VIOLET, anchor='lm')
    face = font(65 if mobile else 69, 750)
    name = 'Amir Parsa Rabiei'
    line = 147 if mobile else 133
    d.text((x-3, line), name, font=face, fill=INK, anchor='ls')
    d.text((x-3+d.textlength(name, font=face), line), '.', font=face, fill=VIOLET, anchor='ls')
    d.text((x, line+48), 'AI research   /   Security engineering',
           font=font(30 if mobile else 28, 550), fill=MUTED, anchor='ls')
    d.line((x, h, w-x, h), fill='#323447')
