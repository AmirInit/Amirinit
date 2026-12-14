import {parse} from './life.mjs';

const mint = '#77f6d3', violet = '#bdaeff';
const levels = [null, '#3fc9ab', '#61dfbc', '#8dffde', '#e3fff4'];

function surface(canvas) {
  const {width, height} = canvas.getBoundingClientRect();
  const scale = Math.min(devicePixelRatio || 1, 2);
  const w = Math.max(1, Math.round(width*scale)), h = Math.max(1, Math.round(height*scale));
  if (canvas.width !== w || canvas.height !== h) {
    canvas.width = w;
    canvas.height = h;
  }
  const ctx = canvas.getContext('2d');
  ctx.setTransform(scale, 0, 0, scale, 0, 0);
  ctx.clearRect(0, 0, width, height);
  return [ctx, width, height];
}

// Static decoration shared with the profile. No perpetual animation loop.
export function drawRibbon(canvas) {
  const [ctx, w, h] = surface(canvas);
  const ink = ctx.createLinearGradient(0, 0, w, 0);
  ink.addColorStop(0, '#cf70ff');
  ink.addColorStop(.52, '#ab96ff');
  ink.addColorStop(1, '#72eaff');
  ctx.strokeStyle = ink;
  ctx.shadowColor = '#8f6aff';
  ctx.shadowBlur = 9;
  for (let i = 0; i < 32; i++) {
    const t = i/31;
    ctx.beginPath();
    ctx.globalAlpha = .6 + .34*(2*t-1)**2;
    for (let x = 0; x <= w; x += 2) {
      const phase = (x/w - .5)*2.6*Math.PI + 2.1*t - .1;
      const y = .53 + .22*Math.cos(phase) + .11*Math.sin(phase*1.6 - 4.2*t) + .21*(t-.5);
      ctx.lineTo(x, h*y);
    }
    ctx.stroke();
  }
}

// The viewport follows traveling patterns without wrapping the simulation.
// At generation zero keep the grid fixed as the user switches cells on/off.
export function layout(w, h, points, calendar, current) {
  let left = calendar ? 0 : Infinity, right = calendar ? 52 : -Infinity;
  let top = calendar ? 0 : Infinity, bottom = calendar ? 6 : -Infinity;
  for (const cell of points) {
    const [x,y] = parse(cell);
    left = Math.min(left,x);
    right = Math.max(right,x);
    top = Math.min(top,y);
    bottom = Math.max(bottom,y);
  }
  if (current && current.w === w && current.h === h &&
      left >= current.x && right < current.x + current.cols &&
      top >= current.y && bottom < current.y + current.rows) return current;
  if (!Number.isFinite(left)) left = top = right = bottom = 0;
  const pitch = Math.min(w/(right-left+5), h/(bottom-top+5), calendar ? 22 : 32);
  const cols = Math.floor(w/pitch), rows = Math.floor(h/pitch);
  const x = Math.floor((left+right-cols+1)/2), y = Math.floor((top+bottom-rows+1)/2);
  return {w, h, x, y, pitch, cols, rows, ox: (w-cols*pitch)/2, oy: (h-rows*pitch)/2};
}

export function hitTest(view, px, py) {
  const {x, y, pitch, cols, rows, ox, oy} = view;
  const i = Math.floor((px-ox)/pitch), j = Math.floor((py-oy)/pitch);
  if (i >= 0 && j >= 0 && i < cols && j < rows) return [x+i, y+j];
  return null;
}

export function drawWorld(canvas, frame, previous, calendar, cursor, t, lastView) {
  const [ctx, w, h] = surface(canvas);
  const {live, reference, generation} = frame;
  const all = new Set([...previous.live, ...live, ...previous.reference, ...reference]);
  const view = layout(w, h, all, Boolean(calendar), lastView);
  const {x, y, pitch, cols, rows, ox, oy} = view;
  const size = pitch*.76, pad = (pitch-size)/2;
  function square(i, j) {
    const a = ox + i*pitch + pad, b = oy + j*pitch + pad;
    ctx.beginPath();
    ctx.roundRect(a, b, size, size, Math.min(size*.19, 4));
  }

  // At very large extents draw only the occupied positions.
  if (pitch >= 3) {
    ctx.fillStyle = '#263048';
    for (let j = 0; j < rows; j++) {
      for (let i = 0; i < cols; i++) {
        ctx.globalAlpha = Math.min(1, .25 + Math.min(i, j, cols-i-1, rows-j-1)*.23);
        square(i, j);
        ctx.fill();
      }
    }
  }

  for (const cell of all) {
    const [cx, cy] = parse(cell);
    const before = previous.live.has(cell), now = live.has(cell);
    const visible = now === before ? Number(now) : now ? t : 1-t;
    const i = cx-x, j = cy-y;
    ctx.globalAlpha = visible;
    const original = reference.has(cell);
    if (visible > 0) {
      const level = !generation && calendar?.get(cell);
      ctx.fillStyle = !original && now ? violet : level ? levels[level] : mint;
      ctx.shadowBlur = pitch*.52;
      ctx.shadowColor = ctx.fillStyle + '77';
      if (!original && now) {
        ctx.beginPath();
        ctx.arc(ox+(i+.5)*pitch, oy+(j+.5)*pitch, size/2, 0, Math.PI*2);
      } else square(i, j);
      ctx.fill();
      ctx.shadowBlur = 0;
    }
    if (original && !now) {
      ctx.globalAlpha = t;
      ctx.lineWidth = Math.min(2, pitch*.22);
      ctx.strokeStyle = violet;
      square(i, j);
      ctx.stroke();
    }
  }
  ctx.globalAlpha = 1;
  if (cursor && !generation) {
    ctx.lineWidth = 2;
    ctx.strokeStyle = '#fff';
    ctx.strokeRect(ox+(cursor[0]-x)*pitch, oy+(cursor[1]-y)*pitch, pitch, pitch);
  }
  return view;
}

export function drawChart(canvas, experiment, frame) {
  const [ctx, w, h] = surface(canvas);
  const {frames, comparing} = experiment;
  const peak = Math.max(1, ...frames.map(f => Math.max(f.live.size, f.reference.size)));
  const x = f => 8 + (w-16)*(f.generation-frames[0].generation)/(frames.length-1);
  const y = n => h-10-(h-24)*n/peak;
  ctx.strokeStyle = '#2c3248';
  ctx.lineWidth = 1;
  for (let i = 0; i < 5; i++) {
    const py = y(i*peak/4);
    ctx.beginPath();
    ctx.moveTo(8, py);
    ctx.lineTo(w-8, py);
    ctx.stroke();
  }

  ctx.beginPath();
  for (const point of frames) ctx.lineTo(x(point), y(point.live.size));
  ctx.strokeStyle = mint;
  ctx.lineJoin = 'round';
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.lineTo(w-8, h-10);
  ctx.lineTo(8, h-10);
  const fill = ctx.createLinearGradient(0, 0, 0, h);
  fill.addColorStop(0, '#77f6d333');
  fill.addColorStop(1, '#77f6d300');
  ctx.fillStyle = fill;
  ctx.fill();
  if (comparing) {
    ctx.beginPath();
    for (const point of frames) ctx.lineTo(x(point), y(point.reference.size));
    ctx.strokeStyle = violet;
    ctx.setLineDash([4,5]);
    ctx.stroke();
    ctx.setLineDash([]);
  }

  ctx.fillStyle = '#bfcadc88';
  ctx.fillRect(x(frame)-.5, 6, 1, h-16);
  ctx.beginPath();
  ctx.arc(x(frame), y(frame.live.size), 5, 0, Math.PI*2);
  ctx.fillStyle = mint;
  ctx.fill();
}
