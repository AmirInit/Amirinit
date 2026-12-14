import {validateSnapshot} from './calendar.mjs';
import {patterns} from './life.mjs';

// Bound the simulation a visitor can be asked to replay by opening a link.
export const MAX_GENERATION = 240;
export const MAX_EDITS = 100;
const PREFIX = '#run=1.';
const DIGITS = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz';

function invalid() {
  throw new Error('Invalid experiment link');
}

function byPosition([x, y], [a, b]) {
  return x - a || y - b;
}

// Walk the calendar in date order. Each active day takes one character
// encoding 0–14 preceding blanks and one of four levels. Each extra group
// of 15 blanks takes a '0'. A single '0' represents an empty calendar.
function pack(cells) {
  let text = '', next = 0;
  for (const [week, day, level] of [...cells].sort(byPosition)) {
    const index = 7 * week + day;
    const gap = index - next;
    text += '0'.repeat(Math.floor(gap / 15)) + DIGITS[4 * (gap % 15) + level];
    next = index + 1;
  }
  return text || '0';
}

function unpack(text) {
  if (!text || text.length > 372) invalid();
  const cells = [];
  let next = 0;
  for (const digit of text) {
    if (digit === '0') {
      next += 15;
      continue;
    }
    const n = DIGITS.indexOf(digit) - 1;
    if (n < 0 || n >= 60) invalid();
    next += Math.floor(n / 4);
    cells.push([Math.floor(next / 7), next % 7, 1 + n % 4]);
    next++;
  }
  return cells;
}

// v1 fields: pattern.generation.[from.through.total.calendar.]x,y.x,y…
// Only the public data needed for replay goes into the fragment.
export function encodeExperiment({pattern, snapshot = null, edits = [], generation}) {
  if (!Number.isInteger(generation) || generation < 0 || generation > MAX_GENERATION) invalid();
  if (!Array.isArray(edits) || edits.length > MAX_EDITS || new Set(edits).size !== edits.length) invalid();
  const fields = [pattern, generation];
  if (pattern === 'contributions') {
    const {from, through, contributions, cells} = validateSnapshot(snapshot);
    fields.push(from, through, contributions, pack(cells));
  } else if (typeof pattern !== 'string' || !Object.hasOwn(patterns, pattern) || snapshot !== null) {
    invalid();
  }
  const points = edits.map(cell => {
    if (typeof cell !== 'string' || cell.length > 9) invalid();
    const coords = cell.split(',').map(Number);
    if (coords.length !== 2 || coords.join(',') !== cell ||
        !coords.every(n => Number.isInteger(n) && n >= -128 && n <= 127)) invalid();
    return coords;
  });
  return PREFIX + fields.concat(points.sort(byPosition).map(p => p.join(','))).join('.');
}

export function decodeExperiment(hash) {
  if (hash !== '#run' && !hash.startsWith('#run=')) return null;
  // Check size before splitting, decoding, or allocating an experiment.
  if (hash.length > 1500 || !hash.startsWith(PREFIX)) invalid();
  const [pattern, generation, ...tail] = hash.slice(PREFIX.length).split('.');
  let snapshot = null;
  if (pattern === 'contributions') {
    const [from, through, total, calendar] = tail.splice(0, 4);
    snapshot = {from, through, contributions: Number(total), cells: unpack(calendar)};
  }
  const run = {pattern, generation: Number(generation), snapshot, edits: tail};
  // Use the same bounds and calendar checks in both directions. Requiring a
  // canonical form also rejects extra fields, ambiguous numbers and padding.
  if (encodeExperiment(run) !== hash) invalid();
  return run;
}
