import {encodeExperiment, decodeExperiment, MAX_GENERATION, MAX_EDITS} from './share.mjs';

const message = document.getElementById('message');
const share = document.getElementById('share');
let confirmation;

function notify(text, url) {
  const input = message.querySelector('input');
  message.querySelector('span').textContent = text;
  message.hidden = false;
  input.hidden = !url;
  input.value = url || '';
  if (url) input.select();
}

export function incomingRun() {
  try {
    return decodeExperiment(location.hash);
  } catch {
    notify('This experiment link is incomplete or invalid. The default board is available below.');
    return null;
  }
}

export function setupLinks(getRun) {
  share.disabled = false;
  const title = share.querySelector('span');
  share.addEventListener('click', async () => {
    message.hidden = true;
    const run = getRun();
    let url;
    try {
      url = location.href.split('#')[0] + encodeExperiment(run);
    } catch {
      if (run.generation > MAX_GENERATION) notify('Select a generation up to ' + MAX_GENERATION + ' to copy a link.');
      else if (run.edits.length > MAX_EDITS) notify('A link can contain up to ' + MAX_EDITS + ' cell changes.');
      else notify('This pattern extends beyond the area supported by shared links.');
      return;
    }
    try {
      await navigator.clipboard.writeText(url);
      clearTimeout(confirmation);
      title.textContent = 'Copied!';
      confirmation = setTimeout(() => { title.textContent = 'Copy link'; }, 2200);
    } catch {
      notify('Copy this experiment link', url);
    }
  });
  message.querySelector('button').addEventListener('click', () => {
    message.hidden = true;
    share.focus();
  });
  // Keep the replay fragment intact when following the in-page guide.
  document.getElementById('guide-link').addEventListener('click', event => {
    event.preventDefault();
    const rules = document.getElementById('rules');
    rules.focus({preventScroll: true});
    rules.scrollIntoView();
  });
  window.addEventListener('hashchange', () => {
    if (location.hash !== '#rules') location.reload();
  });
}
