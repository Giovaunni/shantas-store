// Stands in for the server on GitHub Pages. Reads the live store when there is one, and falls back to the
// catalog saved with these files when it can't be reached. scripts/build-static.mjs copies this next to store.js.
import { InputError, checkBag } from './order.js';

const { base, live = '', orders } = document.documentElement.dataset;
const ordersHere = orders === 'on';
let saved;

async function savedCatalog() {
  if (saved) return saved;
  const response = await fetch(new URL('./catalog.json', import.meta.url), { cache: 'no-cache' });
  if (!response.ok) throw new Error('The store could not load its products. Check your connection and try again.');
  return saved = await response.json();
}

// Returns undefined when the live store can't be reached, so the saved copy is used instead.
async function fromLive(path, body) {
  if (!live) return undefined;
  let response;
  let result;
  try {
    response = await fetch(live + path, {
      signal: AbortSignal.timeout(6000),
      ...(body && { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
    });
    result = await response.json();
  } catch { return undefined; }
  if (response.status >= 500) return undefined;
  if (!response.ok) throw new InputError(result.error, response.status);
  return result;
}

const photo = (url) => (url.startsWith('/media/') ? live : base) + url;
// When sending is on here, orders go to the shop’s number even while the products are samples. Those orders say so.
const sendTo = (catalog) => (ordersHere && catalog.settings.contact) || '';
const forPreview = (catalog) => ({ ...catalog, settings: { ...catalog.settings, checkoutEnabled: Boolean(sendTo(catalog)), ...(!ordersHere && { liveStore: live }) } });

export async function staticApi(path, body) {
  if (path === '/api/catalog') {
    const catalog = await fromLive(path);
    if (!catalog) return forPreview(await savedCatalog());
    return forPreview({ ...catalog, products: catalog.products.map((item) => ({ ...item, photos: item.photos.map(photo) })) });
  }
  if (path === '/api/quote') {
    const checked = await fromLive(path, body);
    if (checked) return { ...checked, lines: checked.lines.map((line) => ({ ...line, photo: line.photo && photo(line.photo) })), sendTo: ordersHere ? checked.sendTo : '' };
    const catalog = await savedCatalog();
    const buyable = (choice) => ({ ...choice, buyable: choice.state !== 'out', limit: null });
    const products = catalog.products.map((item) => ({ ...buyable(item), variants: item.variants.map(buyable) }));
    return { ...checkBag(products, body), sendTo: sendTo(catalog), unchecked: true };
  }
  throw new Error('This part of the store is not available here.');
}
