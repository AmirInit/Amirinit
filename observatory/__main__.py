"""Publish verified renders from GitHub or replay the committed snapshot."""
import argparse
import json
import os
from pathlib import Path
import tempfile

from PIL import Image

from .data import fetch_calendar, seed
from .render import render

ASSETS = ('observatory.png', 'observatory.gif', 'observatory-mobile.png', 'observatory-mobile.gif')
SEED = Path('lab/seed.json')


def snapshot(days, initial):
    return {'source': 'GitHub public contribution calendar',
            'from': days[0][0].isoformat(), 'through': days[-1][0].isoformat(),
            'contributions': sum(day[1] for day in days),
            'cells': [[x, y, level] for (x, y), level in sorted(initial.items())]}


def verify(path):
    with Image.open(path) as image:
        image.verify()
    if path.suffix == '.gif':
        with Image.open(path) as image:
            if image.n_frames < 2:
                raise ValueError('animation contains fewer than two frames')
            for index in range(image.n_frames):
                image.seek(index)
                image.load()


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--from-seed', action='store_true',
                        help='Rebuild only the images from lab/seed.json without network access')
    args = parser.parse_args()
    if args.from_seed:
        data = json.loads(SEED.read_text(encoding='utf-8'))
    else:
        days = fetch_calendar()
        data = snapshot(days, seed(days))

    with tempfile.TemporaryDirectory(dir='.') as tmp:
        stage = Path(tmp)
        render(data, stage)
        for name in ASSETS:
            verify(stage / name)
        if not args.from_seed:
            (stage / 'seed.json').write_text(json.dumps(data, separators=(',', ':')) + '\n', encoding='utf-8')
            SEED.parent.mkdir(exist_ok=True)
        Path('assets').mkdir(exist_ok=True)
        for name in ASSETS:
            os.replace(stage / name, Path('assets') / name)
        if not args.from_seed:
            os.replace(stage / 'seed.json', SEED)
    print(f"Rendered {len(data['cells'])} active days from {data['from']} through {data['through']}.")


if __name__ == '__main__':
    main()
