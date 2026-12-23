export const brand = 'Shanta’s Fashionable Finds';
// Set only by the static build: the folder the site lives in, such as /shantas-store.
export const staticSite = document.documentElement.dataset.base !== undefined;
export const base = document.documentElement.dataset.base ?? '';
export const main = document.querySelector('#main');
export const format = new Intl.NumberFormat('en-JM', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const wholeFormat = new Intl.NumberFormat('en-JM', { maximumFractionDigits: 0 });
export const money = (cents) => 'JMD $' + (cents % 100 === 0 ? wholeFormat : format).format(cents / 100);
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
  const response = await fetch(path, options);
  const result = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(result.error || 'The store could not complete this request. Try again.');
  return result;
}

let toastTimeout;
export function toast(message) {
  const element = document.querySelector('#toast');
  element.textContent = message;
  clearTimeout(toastTimeout);
  toastTimeout = setTimeout(() => { element.textContent = ''; }, 3500);
}

export function formError(container, message) {
  const element = container.querySelector('[data-form-status]');
  element.textContent = message;
  element.classList.add('error');
}

export function loadFailure(error) {
  main.innerHTML = `<section class="section wrap"><h1>Something went wrong</h1><p class="error">${esc(error.message)}</p><p><a href="${esc(location.pathname + location.search)}">Reload this page</a></p></section>`;
}
