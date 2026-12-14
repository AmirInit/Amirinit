"""Render a finite Conway episode from an immutable public calendar snapshot."""
from datetime import date, timedelta
from pathlib import Path

from PIL import Image, ImageColor, ImageDraw

from .banner import BG, INK, MINT, MUTED, VIOLET, banner, font, glow
from .life import step
from .impact import strongest_day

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
    margin, top, bottom = (38, 394, 611) if mobile else (54, 287, 543)
    xmin, ymin, xmax, ymax = bounds
    cols, rows = xmax-xmin+1, ymax-ymin+1
    pitch = min((width-2*margin)/cols, (bottom-top)/rows, 18)
    x0 = (width-cols*pitch)/2
    y0 = (top+bottom-rows*pitch)/2
    # Extra columns give narrow episodes a soft edge without changing scale.
    extra = max(0, int((x0-margin)/pitch))
    size = max(2, 2*int(pitch*.416))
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
    left, width, top, height = (42, 636, 335, 35) if mobile else (596, 198, 241, 31)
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


def day_label(start, cell):
    """Week zero may start before the first date in the snapshot."""
    sunday = start - timedelta(days=(start.weekday()+1) % 7)
    return (sunday + timedelta(weeks=cell[0], days=cell[1])).strftime('%d %b %Y')


def impact_strip(image, start, impact, mobile):
    """The bars compare two runs. The main board still shows the original only."""
    cell, differences = impact
    label = "Without " + day_label(start, cell)
    difference = differences[-1]
    result = plural(difference, 'cell') + (' differs' if difference == 1 else ' differ')
    result += f' at Gen {len(differences)-1}'
    d = ImageDraw.Draw(image)
    x, y = (38, 785) if mobile else (54, 633)
    d.rounded_rectangle((x, y-50 if mobile else y-31, image.width-x, y+50 if mobile else y+31),
                        radius=16, fill='#1c1c36', outline='#39355b')
    d.text((x+23, y-21 if mobile else y), label, font=font(26 if mobile else 24, 700),
           fill=VIOLET, anchor='lm')
    d.text((x+23 if mobile else 1077, y+20 if mobile else y), result,
           font=font(24 if mobile else 23), fill=INK, anchor='lm' if mobile else 'rm')


def draw_differences(image, differences, generation, mobile):
    """Each bar is the symmetric difference at one step. Light up the elapsed steps."""
    d = ImageDraw.Draw(image)
    y = 785 if mobile else 633
    # Zero has no bar.
    left, width, height = (414, 186, 45) if mobile else (407, 280, 33)
    pitch = width / len(differences)
    peak = max(differences)
    for i, n in enumerate(differences):
        if not n:
            continue
        a = left + round(i*pitch)
        bottom = y + height//2
        color = INK if i == generation else VIOLET if i < generation else '#695aa7'
        d.rounded_rectangle((a, bottom-max(2, round(n*height/peak)), a+max(2, 2*int(.32*pitch))-1, bottom),
                            1, color)
    end = image.width-(65 if mobile else 81)
    d.line([(end-17, y), (end, y)], VIOLET, 3)
    d.line([(end-9,y-9), (end,y), (end-9,y+9)], VIOLET, 3)


def backdrop(data, bounds, populations, mobile, impact=None):
    size = (720, 860) if mobile else (1200, 680)
    image = Image.new('RGB', size, BG)
    glow(image, (size[0]//2, size[1]), (850, 490), '#02151b')
    banner(image, mobile)
    d = ImageDraw.Draw(image)
    x, y = (38, 284) if mobile else (54, 256)
    for i, j in ((1, 0), (2, 1), (0, 2), (1, 2), (2, 2)):
        a, b = x + i*12, y-17 + j*12
        d.rounded_rectangle((a,b,a+9,b+9), 2, MINT)
    d.text((x+50, y-1), 'Life Observatory', font=font(34 if mobile else 32, 720), fill=INK, anchor='lm')
    start = date.fromisoformat(data['from']).strftime('%d %b %Y')
    end = date.fromisoformat(data['through']).strftime('%d %b %Y')
    details = plural(data['contributions'], 'contribution') + '   ·   ' + plural(len(data['cells']), 'active day')
    if mobile:
        d.text((x, 649), details, font=font(28, 600), fill=INK, anchor='lm')
        d.text((x, 694), f'{start} – {end}', font=font(26), fill=MUTED, anchor='lm')
    else:
        d.text((x, 573), details, font=font(23, 600), fill=MUTED, anchor='lm')
        d.text((size[0]-x, 573), f'{start} – {end}', font=font(23), fill=MUTED, anchor='rm')
    if impact:
        impact_strip(image, date.fromisoformat(data['from']), impact, mobile)
    boxes = grid(image, bounds, mobile)
    points = sparkline(image, populations, mobile)
    return image, boxes, points


def draw_state(base, boxes, initial, state, generation, marked=None):
    """Draw only live cells on top of the cached, empty calendar."""
    frame = base.copy()
    d = ImageDraw.Draw(frame)
    for cell in state:
        left, top, right, bottom = boxes[cell]
        d.rounded_rectangle((left-1, top-1, right+1, bottom+1), 3, fill='#1b4b50')
    for cell in state:
        color = ACTIVE if generation else LEVELS[initial[cell]]
        d.rounded_rectangle(boxes[cell], 2, fill=color)
    if marked is not None:
        left, top, right, bottom = boxes[marked]
        for u, dx in ((left-6, 1), (right+6, -1)):
            for v, dy in ((top-6, 1), (bottom+6, -1)):
                d.line([(u+6*dx, v), (u,v), (u, v+6*dy)], VIOLET, 2)
    return frame


def readout(image, points, generation, population, mobile, reset):
    d = ImageDraw.Draw(image)
    x, y = points[generation]
    d.ellipse((x-8, y-8, x+8, y+8), fill='#20504f')
    d.ellipse((x-5, y-5, x+5, y+5), fill=MINT)
    x, y, size = (682, 284, 25) if mobile else (1146, 256, 25)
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
    impact = strongest_day(states)
    for mobile, suffix in ((False, ''), (True, '-mobile')):
        base, boxes, points = backdrop(data, bounds, populations, mobile, impact)
        frames, durations = [], []
        first = current = draw_state(base, boxes, initial, states[0], 0, impact[0] if impact else None)
        for gen in range(generations):
            last = gen == generations - 1
            nxt = first if last else draw_state(base, boxes, initial, states[gen+1], gen+1)
            for part in range(subdivisions):
                t = part / subdivisions
                frame = Image.blend(current, nxt, t*t*(3-2*t))
                readout(frame, points, gen, populations[gen], mobile, last and part > 0)
                if impact:
                    draw_differences(frame, impact[1], gen, mobile)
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
