import {Experiment, patterns, key} from './life.mjs';
import {drawWorld, ribbonPlayer, drawChart, hitTest} from './draw.mjs';
import {readSnapshot, dayAt} from './calendar.mjs';
import {strongestDay} from './impact.mjs';
import {incomingRun, setupLinks} from './link-ui.mjs';

const $ = id => document.getElementById(id);
const world = $('world'), pattern = $('pattern'), timeline = $('timeline');
const shared = incomingRun();
const dateFormat = new Intl.DateTimeFormat('en-GB', {day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC'});
const date = day => dateFormat.format(new Date(day));
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
const moveRibbon = ribbonPlayer($('ribbon'), reducedMotion);
let snapshot = null, calendar = null, experiment, current, view, cursor = null, extent = null;
let timer = null, animation = null, interacted = false;
let impact = null, showDifferences = false, stopAt = null;
const descriptions = {
  glider: 'A glider moves diagonally by one square every four generations.',
  blinker: 'The blinker alternates between two orientations.',
  block: 'Each cell of the block has three neighbors. This pattern stays still.',
  pentomino: 'The R-pentomino starts with five cells. Watch how far they spread.',
  acorn: 'Acorn starts with seven cells and grows for thousands of generations.',
};

function paint(previous = current, t = 1) {
  view = drawWorld(world, current, previous, calendar, cursor, t, view, extent);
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
  moveRibbon(playing);
  $('play').classList.toggle('playing', playing);
  $('play').querySelector('span').textContent = playing ? 'Pause' : 'Play';
  $('status').textContent = playing ? 'Running' : current.generation ? 'Paused' : 'Ready';
  const editable = !current.generation && !playing;
  $('hint').hidden = !editable;
  $('edit').hidden = editable;
  world.tabIndex = editable ? 0 : -1;
}

function update(previous) {
  const {generation, live, growth, difference, state} = current;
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
  updateStatus();
  updateChart();
  draw(previous);
}

function updateChart() {
  const {generation, live, reference, difference} = current;
  const {frames, comparing} = experiment;
  const bars = comparing && showDifferences;
  $('population-heading').textContent = bars ? 'Cell differences' : 'Population';
  $('chart-unit').hidden = comparing;
  $('chart-mode').hidden = !comparing;
  $('show-count').setAttribute('aria-pressed', String(!bars));
  $('show-difference').setAttribute('aria-pressed', String(bars));
  $('compare-help').textContent = bars ?
    'Each bar counts positions where the two boards disagree. Two patterns can have the same population and still look different.' :
    'The dotted line follows the original pattern. The solid line follows your edit.';
  const counts = comparing ? live.size + ' edited · ' + reference.size + ' original' : live.size + ' live';
  const label = bars ? difference + (difference === 1 ? ' cell differs' : ' cells differ') : counts;
  timeline.setAttribute('aria-valuetext', 'Generation ' + generation + ', ' + label);
  $('chart-value').textContent = 'Gen ' + generation + ' · ' + label;
  $('earliest').textContent = 'Gen ' + timeline.min;
  $('latest').textContent = 'Gen ' + timeline.max;
  drawChart($('chart'), experiment, current, bars);
}

function stop() {
  clearTimeout(timer);
  timer = null;
  stopAt = null;
}

function loadPattern(edits = [], generation = 0) {
  stop();
  cursor = view = extent = null;
  $('hint').textContent = 'Select a cell to toggle it';
  const source = pattern.value;
  if (source === 'contributions') {
    calendar = new Map(snapshot.cells.map(([x,y,level]) => [key(x,y), level]));
    experiment = new Experiment(snapshot.cells, edits);
    $('dataset-note').textContent = date(snapshot.from) + ' – ' + date(snapshot.through) +
      ' · ' + snapshot.contributions.toLocaleString('en-US') +
      (shared?.snapshot ? ' contributions in shared data' : ' GitHub contributions');
  } else {
    calendar = null;
    experiment = new Experiment(patterns[source], edits);
    $('dataset-note').textContent = descriptions[source];
  }
  if (isFeatured()) {
    extent = new Set(experiment.frames.flatMap(f => [...f.live, ...f.reference]));
  }
  // The link parser bounds replay work before we simulate any steps.
  while (experiment.frames.at(-1).generation < generation) experiment.extend();
  current = experiment.at(generation);
  showDifferences = experiment.comparing;
  updateFeature();
  update();
}

function isFeatured() {
  if (!calendar || !impact) return false;
  const edits = experiment.edits;
  return edits.length === 1 && edits[0] === impact.cell;
}

function updateFeature() {
  const sharedCalendar = calendar && shared?.snapshot;
  $('feature').hidden = !calendar || (!impact && !sharedCalendar);
  if ($('feature').hidden) return;
  const title = $('feature-title'), detail = $('feature-detail'), action = $('compare');
  const day = impact && date(dayAt(snapshot, impact.cell.split(',').map(Number)));
  if (sharedCalendar) {
    title.textContent = 'Shared calendar';
    detail.textContent = isFeatured() ? 'One day removed · ' + day : 'This snapshot came from the link.';
    action.textContent = 'Open current calendar';
  } else if (isFeatured()) {
    title.textContent = 'Without ' + day;
    detail.textContent = 'Skipping this day makes the biggest difference at generation 24.';
    action.textContent = 'Replay 24 steps';
  } else {
    title.textContent = 'One day less';
    detail.textContent = 'What would change if I’d skipped ' + day + '?';
    action.textContent = 'Compare at Gen 24';
  }
}

function compare() {
  if (shared?.snapshot) {
    location.assign('./');
  } else if (isFeatured()) {
    loadPattern([impact.cell]);
    stopAt = impact.generation;
    start();
  } else {
    loadPattern([impact.cell], impact.generation);
  }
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
  if (!generation || (generation <= 24 && previous.generation > 24)) view = null;
  if (generation > experiment.frames.at(-1).generation) experiment.extend();
  current = experiment.at(generation);
  cursor = null;
  update(animate ? previous : null);
}

function start() {
  const tick = () => {
    seek(current.generation + 1, true);
    if (current.generation === stopAt) { pause(); return; }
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
  extent = null;
  experiment.toggle(key(...point));
  current = experiment.at(0);
  updateFeature();
  update();
}

function describeCell() {
  if (!cursor) return;
  const state = current.live.has(key(...cursor)) ? 'live' : 'empty';
  const day = calendar && dayAt(snapshot, cursor);
  const label = day ? date(day) : 'Cell ' + cursor.join(', ');
  $('cell-note').textContent = label + ', ' + state;
  $('hint').textContent = label + ' · ' + state;
}

function attachControls() {
  const markInteraction = () => { interacted = true; };
  for (const name of ['pointerdown', 'keydown', 'input', 'change']) {
    document.querySelector('main').addEventListener(name, markInteraction);
  }
  $('play').addEventListener('click', () => timer === null ? start() : pause());
  $('step').addEventListener('click', () => { stop(); seek(current.generation+1, true); });
  $('back').addEventListener('click', () => { stop(); seek(current.generation-1, true); });
  $('reset').addEventListener('click', () => loadPattern());
  $('compare').addEventListener('click', compare);
  $('show-count').addEventListener('click', () => { showDifferences = false; updateChart(); });
  $('show-difference').addEventListener('click', () => { showDifferences = true; updateChart(); });
  $('edit').addEventListener('click', editSeed);
  pattern.addEventListener('change', () => loadPattern());
  $('speed').addEventListener('input', event => {
    $('speed-value').textContent = event.target.value + '/s';
    if (timer !== null) { clearTimeout(timer); start(); }
  });
  timeline.addEventListener('input', () => { stop(); seek(Number(timeline.value)); });
  timeline.addEventListener('pointerdown', pause);
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && timer !== null) pause();
  });
  function pointAt(event) {
    const rect = world.getBoundingClientRect();
    return hitTest(view, event.clientX-rect.left, event.clientY-rect.top);
  }
  world.addEventListener('click', event => {
    if (world.tabIndex !== 0) return;
    cursor = pointAt(event);
    toggle(cursor);
    describeCell();
  });
  world.addEventListener('pointermove', event => {
    if (world.tabIndex !== 0 || event.pointerType !== 'mouse') return;
    const next = pointAt(event);
    if (String(cursor) === String(next)) return;
    cursor = next;
    describeCell();
    paint();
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
  function clearCursor() {
    if (!cursor) return;
    cursor = null;
    $('hint').textContent = 'Select a cell to toggle it';
    paint();
  }
  world.addEventListener('blur', clearCursor);
  world.addEventListener('pointerleave', clearCursor);
  new ResizeObserver(() => {
    cursor = null;
    draw();
    updateChart();
  }).observe(world);
  setupLinks(() => {
    interacted = true;
    pause();
    return {pattern: pattern.value, snapshot: calendar ? snapshot : null,
            edits: experiment.edits, generation: current.generation};
  });
}

function setCalendar(data) {
  snapshot = data;
  impact = data ? strongestDay(data.cells) : null;
  const option = pattern.querySelector('[value="contributions"]');
  option.disabled = !data;
  if (shared?.snapshot) option.textContent = 'Shared calendar';
}

function openCalendar() {
  pattern.value = snapshot ? 'contributions' : 'glider';
  if (location.hash === '#one-day' && impact) loadPattern([impact.cell], impact.generation);
  else loadPattern();
  if (!snapshot) $('dataset-note').textContent += ' The public GitHub calendar is unavailable.';
}

// A shared calendar is self-contained. Never replace it or a visitor's edits
// with a late response from the public calendar.
async function initialize() {
  if (shared?.snapshot) {
    setCalendar(shared.snapshot);
  } else {
    const remote = readSnapshot('https://raw.githubusercontent.com/AmirInit/Amirinit/main/lab/seed.json')
      .catch(() => null);
    const bundled = await readSnapshot('./seed.json').catch(() => null);
    setCalendar(bundled ?? await remote);
    if (bundled) remote.then(fresh => {
      if (fresh && fresh.through >= bundled.through && !interacted) {
        setCalendar(fresh);
        if (!shared) openCalendar();
      }
    });
  }
  if (shared) {
    pattern.value = shared.pattern;
    loadPattern(shared.edits, shared.generation);
  } else openCalendar();
  attachControls();
  document.querySelector('.console').inert = false;
}

initialize();
