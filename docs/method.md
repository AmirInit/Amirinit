# Life Observatory

[Open Emergence Lab](https://amirinit.github.io/Amirinit/) · [Profile](../README.md) · [Static desktop](../assets/observatory.png) · [Static mobile](../assets/observatory-mobile.png)

## From GitHub activity to generation zero

The [collector](../observatory/data.py) reads the [public calendar](https://github.com/users/AmirInit/contributions) without credentials. If GitHub displays anonymized private contributions on the public profile, those aggregates are included. The calendar HTML can change. The collector checks dates, continuity, counts and intensity levels, retries network errors and stops on stale or malformed input.

Every week is a column, with Sunday at the top. A day with at least one contribution starts alive. A day with twenty contributions still means one cell. The four shades of green at generation zero reflect GitHub’s intensity levels. The [snapshot](../lab/seed.json) contains the date range, total contributions and a list of `[week, weekday, level]` triples.

## Reading the animation

[Python](../observatory/life.py) and [JavaScript](../lab/life.mjs) apply the same synchronous Conway rule on an unbounded plane. An empty cell comes alive with exactly three live neighbors. A live cell survives with two or three. Each step uses all eight neighboring positions. Nothing wraps at the edge of the screen.

The [renderer](../observatory/render.py) computes generations 0 through 24 before drawing. The viewport fits every live position in those states. The small graph traces the live population over the entire run. Its dot and counters identify the last complete generation during a fade. **Reset** marks the transition back to the calendar. The ribbon in the header is decorative.

## Running an experiment

Choose the calendar, a glider, a blinker, a block, the R-pentomino or Acorn. Use **Play**, pause, step in either direction or drag along the population chart. The lab calculates the first 25 generations up front and keeps the latest 240 calculated states as the simulation continues. The timeline also supports arrow keys. At the end of the chart, press **Play** or step forward to extend it.

At generation zero, select a cell to toggle it. On a keyboard, focus the board, move with the arrow keys and press Space or Enter. **Edit starting pattern** takes you back to your edited seed. **Reset** restores the selected original. All edits stay in browser memory.

| Board mark | Meaning |
| --- | --- |
| Mint square | Alive in both runs |
| Violet circle | Alive only in the edited run |
| Violet outline | Alive only in the original run |

The solid line and readouts follow the edited pattern. The dotted line follows the original. The difference counts positions that are alive in only one run. Two runs with equal populations can still differ. Growth is `(current − previous) / previous` and displays as a dash when the previous count is zero or unavailable.

The lab checks for extinction, still lifes and exact cycles using absolute coordinates. It retains up to 1,000 recent distinct configurations for cycle detection. A traveling glider keeps moving to new coordinates. Long cycles may exceed this window.

## Reproduce locally

Use Python 3.11+ and Node.js 20+ from the repository root.

```sh
python3 -m venv .venv
.venv/bin/pip install -r requirements.txt
.venv/bin/python -m unittest discover -s tests -v
node --test tests/lab.test.mjs
.venv/bin/python -m observatory --from-seed
python3 -m http.server 8765 --directory lab
```

Open [the local lab](http://localhost:8765/). The `--from-seed` command rebuilds the four images offline and leaves the snapshot unchanged. Run `.venv/bin/python -m observatory` to fetch the public calendar and refresh both images and snapshot.

The generator stages the desktop and mobile PNGs and GIFs, verifies them and decodes every GIF frame before replacing the published files. Each GIF uses a shared palette and has a 5 MB limit. The README requests a static image for reduced motion where the viewer supports that preference. The lab starts paused and skips fades when reduced motion is enabled.

## Refresh and deployment

The [daily refresh](../.github/workflows/refresh.yml) runs on `main`, serializes updates and commits only changed images and the snapshot. A failed run leaves the last committed version available. The [Pages workflow](../.github/workflows/pages.yml) publishes only `lab/`. It leaves the separate personal website repository untouched.

A scheduled commit made with `GITHUB_TOKEN` does not trigger another Pages build. The lab loads the bundled calendar and checks the current public snapshot on `main` in parallel. A valid snapshot at least as recent as the bundled one can replace it before the first interaction. Both requests may be cached. If neither source is available, the five classic patterns still work.

Inspired by [github4life](https://github.com/ethomson/github4life). The bundled Manrope typeface is distributed under the [SIL Open Font License](../observatory/fonts/OFL.txt).
