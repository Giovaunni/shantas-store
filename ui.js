import { money } from './order.js';
import { closeDialog, openDialog } from './motion.js';

export { money };
export const brand = 'Shanta’s Fashionable Finds';
// Set only by the static build: the folder the site lives in, such as /shantas-store.
export const staticSite = document.documentElement.dataset.base !== undefined;
export const base = document.documentElement.dataset.base ?? '';
export const main = document.querySelector('#main');
export const esc = (value) => String(value ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
export const categoriesUrl = (category) => base + '/shop' + (category ? '?category=' + encodeURIComponent(category) : '');
export const icons = {
  bag: '<path d="M5 7h14l1.4 13H3.6L5 7Z"/><path d="M8.5 8V6a3.5 3.5 0 0 1 7 0v2"/>',
  search: '<circle cx="10.5" cy="10.5" r="6.5"/><path d="m16 16 4 4"/>',
  menu: '<path d="M3 6h18M3 12h18M3 18h18"/>',
  close: '<path d="m6 6 12 12M18 6 6 18"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  minus: '<path d="M5 12h14"/>',
  arrow: '<path d="M5 12h14M13 6l6 6-6 6"/>',
  chat: '<path d="M20 11.5a8 8 0 0 1-11.8 7L4 20l1.5-4.1A8 8 0 1 1 20 11.5Z"/>',
  check: '<path d="m5 12.5 4.5 4.5L19 7.5"/>',
  tag: '<path d="M3 12V4h8l9 9-8 8-9-9Z"/><circle cx="7.5" cy="8.5" r="1.3"/>',
  edit: '<path d="M4 20h4L19 9l-4-4L4 16v4ZM13.5 6.5l4 4"/>',
  back: '<path d="M19 12H5M11 6l-6 6 6 6"/>',
  copy: '<rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V5a1 1 0 0 0-1-1H5a1 1 0 0 0-1 1v10a1 1 0 0 0 1 1h3"/>',
  chevron: '<path d="m6 9 6 6 6-6"/>',
  truck: '<path d="M3 6h11v10H3zM14 10h4l3 3v3h-7"/><circle cx="7" cy="17.5" r="1.8"/><circle cx="17" cy="17.5" r="1.8"/>'
};

export function icon(name) {
  return `<svg class="icon" viewBox="0 0 24 24" aria-hidden="true">${icons[name]}</svg>`;
}

export function picture(url, name = '', eager = false) {
  return `<span class="image-frame">${url
    ? `<img src="${esc(url)}" alt="${esc(name)}" ${eager ? 'fetchpriority="high"' : 'loading="lazy"'} decoding="async">`
    : '<span class="image-fallback">Shanta’s</span>'}</span>`;
}

export async function api(path, body) {
  if (staticSite) return (await import('./static-api.js')).staticApi(path, body);
  const options = body === undefined ? {} : body instanceof FormData
    ? { method: 'POST', body }
    : { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) };
  const response = await fetch(path, options).catch(() => { throw new Error('The store can’t be reached. Check your connection and try again.'); });
  const result = await response.json().catch(() => ({}));
  if (!response.ok) throw Object.assign(new Error(result.error || 'The store could not complete this request. Try again.'), { status: response.status });
  return result;
}

let toastTimeout;
export const clearToast = () => { document.querySelector('#toast').textContent = ''; };
export function toast(message, action) {
  const element = document.querySelector('#toast');
  element.textContent = message;
  if (action) {
    const button = document.createElement('button');
    button.type = 'button';
    button.textContent = action.label;
    button.onclick = () => { element.textContent = ''; action.run(); };
    element.append(button);
  }
  clearTimeout(toastTimeout);
  toastTimeout = setTimeout(() => { element.textContent = ''; }, action ? 6000 : 3500);
}

// Asks before a step that loses something. Resolves true only when the named action is pressed.
export function confirmAction({ title, text, action, cancel = 'Go back' }) {
  const dialog = document.createElement('dialog');
  dialog.className = 'panel confirm';
  dialog.setAttribute('aria-labelledby', 'confirm-title');
  dialog.innerHTML = `<h2 id="confirm-title">${esc(title)}</h2><p>${esc(text)}</p><div class="form-actions">
    <button type="button" class="btn" data-yes>${esc(action)}</button><button type="button" class="btn secondary" data-no>${esc(cancel)}</button></div>`;
  document.body.append(dialog);
  return new Promise((resolve) => {
    let answer = false;
    dialog.querySelector('[data-yes]').onclick = () => { answer = true; closeDialog(dialog); };
    dialog.querySelector('[data-no]').onclick = () => closeDialog(dialog);
    dialog.addEventListener('close', () => { dialog.remove(); resolve(answer); });
    openDialog(dialog);
    dialog.querySelector('[data-no]').focus();
  });
}

export function stepper(name, value, label, max = 99) {
  return `<span class="stepper"><button type="button" data-step="-1" aria-label="Decrease ${esc(label)}">${icon('minus')}</button>
    <input name="${name}" type="number" inputmode="numeric" min="1" max="${max}" value="${value}" aria-label="${esc(label)}">
    <button type="button" data-step="1" aria-label="Increase ${esc(label)}">${icon('plus')}</button></span>`;
}

export function bindSteppers(root, onLimit) {
  root.querySelectorAll('.stepper').forEach((box) => {
    const input = box.querySelector('input');
    box.querySelectorAll('[data-step]').forEach((button) => button.onclick = () => {
      const wanted = (Number(input.value) || 1) + Number(button.dataset.step);
      const max = Number(input.max);
      if (wanted > max) onLimit?.(input, max);
      const next = Math.min(max, Math.max(1, wanted));
      if (next === Number(input.value)) return;
      input.value = next;
      input.dispatchEvent(new Event('input', { bubbles: true }));
    });
  });
}

export function formError(container, message) {
  const element = container.querySelector('[data-form-status]');
  element.textContent = message;
  element.classList.add('error');
}

export function loadFailure(error) {
  main.innerHTML = `<section class="section wrap"><h1>The shop didn’t load</h1><p class="error">${esc(error.message)}</p><p><a class="btn" href="${esc(location.pathname + location.search)}">Try again</a></p></section>`;
}
