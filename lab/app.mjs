import {Experiment, patterns, key} from './life.mjs';
import {drawWorld, drawRibbon, drawChart, hitTest} from './draw.mjs';
import {readSnapshot} from './calendar.mjs';

const $ = id => document.getElementById(id);
const world = $('world'), pattern = $('pattern'), timeline = $('timeline');
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
let snapshot = null, calendar = null, experiment, current, view, cursor = null;
let timer = null, animation = null, interacted = false;
const descriptions = {
  glider: 'A glider moves diagonally by one square every four generations.',
  blinker: 'The blinker alternates between two orientations.',
  block: 'Each cell of the block has three neighbors. This pattern stays still.',
  pentomino: 'The R-pentomino starts with five cells. Watch how far they spread.',
  acorn: 'Acorn starts with seven cells and grows for thousands of generations.',
};

function paint(previous = current, t = 1) {
  view = drawWorld(world, current, previous, calendar, cursor, t, view);
}

function draw(previous) {
  cancelAnimationFrame(animation);
  if (!previous || !current.generation || reducedMotion.matches) {
    paint();
    return;
  }
  const start = performance.now();
  const duration = Math.min(200, 800/Number($('speed').value));
  function fade(now) {
    const t = Math.max(0, Math.min(1, (now-start)/duration));
    paint(previous, t*t*(3-2*t));
    if (t < 1) animation = requestAnimationFrame(fade);
  }
  animation = requestAnimationFrame(fade);
}

function updateStatus() {
  const playing = timer !== null;
  $('play').classList.toggle('playing', playing);
  $('play').querySelector('span').textContent = playing ? 'Pause' : 'Play';
  $('status').textContent = playing ? 'Running' : current.generation ? 'Paused' : 'Ready';
  const editable = !current.generation && !playing;
  $('hint').hidden = !editable;
  $('edit').hidden = editable;
  world.tabIndex = editable ? 0 : -1;
}

function update(previous) {
  const {generation, live, reference, growth, difference, state} = current;
  const {frames, comparing} = experiment;
  $('generation').textContent = generation;
  $('population').textContent = live.size;
  $('growth').textContent = growth === null ? '—' : (growth > 0 ? '+' : '') + (growth*100).toFixed(1) + '%';
  $('state').textContent = state === 'Ready' ? 'Initial pattern' : state;
  $('difference').textContent = difference === 1 ? '1 cell differs' : difference + ' cells differ';
  $('legend').hidden = !comparing;
  $('compare-help').hidden = !comparing;
  $('back').disabled = generation === frames[0].generation;
  timeline.min = frames[0].generation;
  timeline.max = frames.at(-1).generation;
  timeline.value = generation;
  const counts = comparing ? live.size + ' edited · ' + reference.size + ' original' : live.size + ' live';
  timeline.setAttribute('aria-valuetext', 'Generation ' + generation + ', ' + counts);
  $('chart-value').textContent = 'Gen ' + generation + ' · ' + counts;
  $('earliest').textContent = 'Gen ' + timeline.min;
  $('latest').textContent = 'Gen ' + timeline.max;
  updateStatus();
  drawChart($('chart'), experiment, current);
  draw(previous);
}

function stop() {
  clearTimeout(timer);
  timer = null;
}

function reset() {
  stop();
  cursor = view = null;
  const source = pattern.value;
  if (source === 'contributions') {
    calendar = new Map(snapshot.cells.map(([x,y,level]) => [key(x,y), level]));
    experiment = new Experiment(snapshot.cells);
    const date = day => new Date(day).toLocaleDateString('en-GB', {
      day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC',
    });
    $('dataset-note').textContent = date(snapshot.from) + ' – ' + date(snapshot.through) +
      ' · ' + snapshot.contributions.toLocaleString('en-US') + ' GitHub contributions';
  } else {
    calendar = null;
    experiment = new Experiment(patterns[source]);
    $('dataset-note').textContent = descriptions[source] +
      (snapshot ? '' : ' The public GitHub calendar is unavailable.');
  }
  current = experiment.at(0);
  update();
}

function editSeed() {
  stop();
  if (!experiment.at(0)) experiment.rebuild();
  view = null;
  current = experiment.at(0);
  update();
  world.focus({preventScroll: true});
}

function seek(generation, animate = false) {
  const previous = current;
  if (!generation) view = null;
  if (generation > experiment.frames.at(-1).generation) experiment.extend();
  current = experiment.at(generation);
  cursor = null;
  update(animate ? previous : null);
}

function start() {
  const tick = () => {
    seek(current.generation + 1, true);
    timer = setTimeout(tick, 1000/Number($('speed').value));
  };
  timer = setTimeout(tick, 1000/Number($('speed').value));
  updateStatus();
}

function pause() {
  stop();
  updateStatus();
  draw();
}

function toggle(point) {
  if (!point || current.generation || timer !== null) return;
  experiment.toggle(key(...point));
  current = experiment.at(0);
  update();
}

function describeCell() {
  if (!cursor) return;
  const state = current.live.has(key(...cursor)) ? 'live' : 'empty';
  $('cell-note').textContent = 'Cell ' + cursor.join(', ') + ', ' + state;
}

function attachControls() {
  const markInteraction = () => { interacted = true; };
  for (const name of ['pointerdown', 'keydown', 'input', 'change']) {
    document.querySelector('main').addEventListener(name, markInteraction);
  }
  $('play').addEventListener('click', () => timer === null ? start() : pause());
  $('step').addEventListener('click', () => { stop(); seek(current.generation+1, true); });
  $('back').addEventListener('click', () => { stop(); seek(current.generation-1, true); });
  $('reset').addEventListener('click', reset);
  $('edit').addEventListener('click', editSeed);
  pattern.addEventListener('change', reset);
  $('speed').addEventListener('input', event => {
    $('speed-value').textContent = event.target.value + '/s';
    if (timer !== null) { stop(); start(); }
  });
  timeline.addEventListener('input', () => { stop(); seek(Number(timeline.value)); });
  timeline.addEventListener('pointerdown', pause);
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && timer !== null) pause();
  });
  world.addEventListener('click', event => {
    const rect = world.getBoundingClientRect();
    toggle(hitTest(view, event.clientX-rect.left, event.clientY-rect.top));
  });
  world.addEventListener('keydown', event => {
    if (world.tabIndex !== 0) return;
    const arrows = {ArrowLeft: [-1,0], ArrowRight: [1,0], ArrowUp: [0,-1], ArrowDown: [0,1]};
    if (!arrows[event.key] && event.key !== ' ' && event.key !== 'Enter') return;
    event.preventDefault();
    cursor ??= [view.x + Math.floor(view.cols/2), view.y + Math.floor(view.rows/2)];
    const delta = arrows[event.key];
    if (!delta) toggle(cursor);
    else {
      cursor[0] = Math.max(view.x, Math.min(view.x + view.cols-1, cursor[0]+delta[0]));
      cursor[1] = Math.max(view.y, Math.min(view.y + view.rows-1, cursor[1]+delta[1]));
      paint();
    }
    describeCell();
  });
  world.addEventListener('blur', () => { cursor = null; paint(); });
  new ResizeObserver(() => {
    cursor = null;
    drawRibbon($('ribbon'));
    draw();
    drawChart($('chart'), experiment, current);
  }).observe(world);
}

// Load the bundled seed immediately. A scheduled GitHub Actions commit doesn't
// redeploy Pages. Prefer a newer raw snapshot until the first interaction.
async function initialize() {
  const latest = readSnapshot('https://raw.githubusercontent.com/AmirInit/Amirinit/main/lab/seed.json')
    .catch(() => null);
  const bundled = await readSnapshot('./seed.json').catch(() => null);
  snapshot = bundled ?? await latest;
  const calendarOption = pattern.querySelector('[value="contributions"]');
  calendarOption.disabled = !snapshot;
  pattern.value = snapshot ? 'contributions' : 'glider';
  reset();
  attachControls();
  document.querySelector('.console').inert = false;
  const fresh = await latest;
  if (fresh && bundled && !interacted && fresh.through >= bundled.through) {
    snapshot = fresh;
    reset();
  }
}

initialize();
