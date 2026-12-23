// Stands in for the server on static hosting. scripts/build-static.mjs copies this next to store.js.
import { quote } from './quote.js';

let catalog;
async function load() {
  const response = await fetch(new URL('./catalog.json', import.meta.url), { cache: 'no-cache' });
  if (!response.ok) throw new Error('The store could not load its products. Try again.');
  return response.json();
}

export async function staticApi(path, body) {
  catalog ??= await load();
  if (path === '/api/catalog') return catalog;
  if (path === '/api/quote') return quote(catalog.products, catalog.checkout, body);
  throw new Error('This part of the store is not available here.');
}
