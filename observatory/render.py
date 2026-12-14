"""Render a finite Conway episode from an immutable public calendar snapshot."""
from datetime import date
from pathlib import Path

from PIL import Image, ImageColor, ImageDraw

from .banner import BG, INK, MINT, MUTED, VIOLET, banner, font, glow
from .life import step

# The four nonzero levels are only used for the GitHub seed.
LEVELS = (None, '#3fc9ab', '#61dfbc', '#8dffde', '#e3fff4')
ACTIVE = '#84ffdc'
GRID = '#28324a'


def episode(initial, count=25):
    states = [set(initial)]
    for _ in range(count - 1):
        states.append(step(states[-1]))
    return states


def viewport(states, initial):
    """Fixed bounds for the entire episode, including the calendar footprint."""
    points = {(0, 0), (53, 6)} | set(initial)
    for state in states:
        points.update(state)
    return (min(x for x, y in points) - 2, min(y for x, y in points) - 2,
            max(x for x, y in points) + 2, max(y for x, y in points) + 2)


def grid(image, bounds, mobile):
    """Lay out the plane once. Keep the calendar still as its cells evolve."""
    width = image.width
    margin, top, bottom = (38, 452, 693) if mobile else (54, 320, 606)
    xmin, ymin, xmax, ymax = bounds
    cols, rows = xmax-xmin+1, ymax-ymin+1
    pitch = min((width-2*margin)/cols, (bottom-top)/rows, 18)
    x0 = (width-cols*pitch)/2
    y0 = (top+bottom-rows*pitch)/2
    # Extra columns give narrow episodes a soft edge without changing scale.
    extra = max(0, int((x0-margin)/pitch))
    size = max(2, 2*round(pitch*.39))
    empty = Image.new('L', image.size)
    d = ImageDraw.Draw(empty)
    boxes = {}
    for row in range(rows):
        for col in range(-extra, cols+extra):
            x = round(x0+(col+.5)*pitch-size/2)
            y = round(y0+(row+.5)*pitch-size/2)
            box = (x, y, x+size-1, y+size-1)
            boxes[(xmin+col, ymin+row)] = box
            edge = min(row, rows-1-row, col+extra, cols+extra-1-col)
            strength = min(1, (edge+1)/6)
            d.rounded_rectangle(box, radius=2, fill=round(230*strength))
    image.paste(GRID, mask=empty)
    return boxes


def sparkline(image, populations, mobile):
    """Show the whole episode, with a moving marker for the current state."""
    left, width, top, height = (40, 636, 366, 51) if mobile else (596, 198, 263, 31)
    low, high = min(populations), max(populations)
    points = []
    for i, count in enumerate(populations):
        x = left + width*i/(len(populations)-1)
        y = top + height*((high-count)/(high-low) if high != low else .5)
        points.append((round(x), round(y)))
    layer = Image.new('RGBA', (4*image.width, 4*(height+8)))
    d = ImageDraw.Draw(layer)
    d.line([(4*x, 4*(y-top+4)) for x, y in points], fill='#697894', width=9, joint='curve')
    line = layer.resize((image.width, height+8), Image.Resampling.LANCZOS)
    image.paste(line, (0,top-4), line)
    return points


def plural(count, unit):
    return f"{count:,} {unit}{'' if count == 1 else 's'}"


def backdrop(data, bounds, populations, mobile):
    size = (720, 860) if mobile else (1200, 680)
    image = Image.new('RGB', size, BG)
    glow(image, (size[0]//2, size[1]), (850, 490), '#02151b')
    banner(image, mobile)
    d = ImageDraw.Draw(image)
    x, y = (38, 316) if mobile else (54, 279)
    for i, j in ((1, 0), (2, 1), (0, 2), (1, 2), (2, 2)):
        a, b = x + i*12, y-17 + j*12
        d.rounded_rectangle((a,b,a+9,b+9), 2, MINT)
    d.text((x+50, y-1), 'Life Observatory', font=font(34 if mobile else 32, 720), fill=INK, anchor='lm')
    start = date.fromisoformat(data['from']).strftime('%d %b %Y')
    end = date.fromisoformat(data['through']).strftime('%d %b %Y')
    details = plural(data['contributions'], 'contribution') + '   ·   ' + plural(len(data['cells']), 'active day')
    if mobile:
        d.text((x, 742), details, font=font(28, 600), fill=INK, anchor='lm')
        d.text((x, 797), f'{start} – {end}', font=font(26), fill=MUTED, anchor='lm')
    else:
        d.text((x, 642), details, font=font(23, 600), fill=MUTED, anchor='lm')
        d.text((size[0]-x, 642), f'{start} – {end}', font=font(23), fill=MUTED, anchor='rm')
    boxes = grid(image, bounds, mobile)
    points = sparkline(image, populations, mobile)
    return image, boxes, points


def draw_state(base, boxes, initial, state, generation):
    """Draw only live cells on top of the cached, empty calendar."""
    frame = base.copy()
    d = ImageDraw.Draw(frame)
    for cell in state:
        left, top, right, bottom = boxes[cell]
        d.rounded_rectangle((left-1, top-1, right+1, bottom+1), 3, fill='#1b4b50')
    for cell in state:
        color = ACTIVE if generation else LEVELS[initial[cell]]
        d.rounded_rectangle(boxes[cell], 2, fill=color)
    return frame


def readout(image, points, generation, population, mobile, reset):
    d = ImageDraw.Draw(image)
    x, y = points[generation]
    d.ellipse((x-8, y-8, x+8, y+8), fill='#20504f')
    d.ellipse((x-5, y-5, x+5, y+5), fill=MINT)
    x, y, size = (682, 316, 25) if mobile else (1146, 279, 25)
    label = 'Reset' if reset else f'Gen {generation:02}'
    d.text((399 if mobile else 864, y), label, font=font(size, 700), fill=MINT, anchor='lm')
    d.text((x, y), plural(population, 'live cell'), font=font(size), fill=INK, anchor='rm')


def render(data, output, generations=25, subdivisions=4):
    output = Path(output)
    output.mkdir(parents=True, exist_ok=True)
    if generations < 2 or subdivisions < 1:
        raise ValueError('at least two generations and one subdivision are required')
    initial = {(x, y): level for x, y, level in data['cells']}
    states = episode(initial, generations)
    bounds = viewport(states, initial)
    populations = [len(state) for state in states]
    for mobile, suffix in ((False, ''), (True, '-mobile')):
        base, boxes, points = backdrop(data, bounds, populations, mobile)
        frames, durations = [], []
        first = current = draw_state(base, boxes, initial, states[0], 0)
        for gen in range(generations):
            last = gen == generations - 1
            nxt = first if last else draw_state(base, boxes, initial, states[gen+1], gen+1)
            for part in range(subdivisions):
                t = part / subdivisions
                frame = Image.blend(current, nxt, t*t*(3-2*t))
                readout(frame, points, gen, populations[gen], mobile, last and part > 0)
                frames.append(frame)
                durations.append(1500 if gen == part == 0 else 900 if last and not part else 90)
            current = nxt
        frames[0].save(output / f'observatory{suffix}.png', optimize=True)
        # One palette for the entire episode keeps unchanged antialiased text
        # and background pixels identical between frames, improving GIF deltas.
        thumb = (frames[0].width // 2, frames[0].height // 2)
        atlas = Image.new('RGB', (thumb[0] * 8, thumb[1]))
        for index in range(8):
            sample = frames[round(index * (len(frames) - 1) / 7)]
            atlas.paste(sample.resize(thumb, Image.Resampling.NEAREST), (index * thumb[0], 0))
        palette = atlas.quantize(colors=248, method=Image.Quantize.MEDIANCUT, dither=Image.Dither.NONE)
        # Keep small, semantically important highlights out of median-cut buckets.
        reserved = [*LEVELS[1:], ACTIVE, MINT, VIOLET, INK]
        palette.putpalette(palette.getpalette()[:248*3] +
                           [v for color in reserved for v in ImageColor.getrgb(color)])
        encoded = [frame.quantize(palette=palette, dither=Image.Dither.NONE) for frame in frames]
        encoded[0].save(output / f'observatory{suffix}.gif', save_all=True, append_images=encoded[1:],
                        duration=durations, loop=0, optimize=True, disposal=1)
        if (output / f'observatory{suffix}.gif').stat().st_size > 5_000_000:
            raise ValueError('animation exceeds 5 MB limit')
