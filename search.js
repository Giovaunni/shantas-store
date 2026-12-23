// Finds products for typed words in any order, with joined words and small spelling mistakes allowed.
const wordsOf = (text) => String(text).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f’']/g, '').split(/[^a-z0-9]+/).filter(Boolean);
const single = (word) => word.length > 3 && word.endsWith('s') && !word.endsWith('ss') ? word.slice(0, -1) : word;

// True when one word becomes the other with at most `most` letters added, removed, changed or swapped.
function near(a, b, most) {
  if (Math.abs(a.length - b.length) > most) return false;
  const rows = [Array.from({ length: b.length + 1 }, (_, i) => i)];
  for (let i = 1; i <= a.length; i++) {
    rows[i] = [i];
    for (let j = 1; j <= b.length; j++) {
      rows[i][j] = Math.min(rows[i - 1][j] + 1, rows[i][j - 1] + 1, rows[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) rows[i][j] = Math.min(rows[i][j], rows[i - 2][j - 2] + 1);
    }
  }
  return rows[a.length][b.length] <= most;
}

// In four-letter words a changed letter usually makes another real word (soft, sofa), so only a missing, extra or swapped one counts.
const misspelt = (word, found) => near(word, found, word.length > 7 ? 2 : 1) &&
  (word.length > 4 || word.length !== found.length || [...word].sort().join() === [...found].sort().join());

export function searchProducts(products, text, categoryName) {
  const wanted = wordsOf(text).map(single);
  if (!wanted.length) return products;
  const entries = products.map((item) => {
    const parts = [item.name, categoryName(item.category_id), item.description, ...item.variants.map((variant) => variant.label)].map((part) => wordsOf(part).map(single));
    return { item, words: parts.flat(), joined: parts.map((part) => part.join('')) };
  });
  const exact = (entry, word) => entry.words.some((found) => found.startsWith(word)) || (word.length > 5 && entry.joined.some((part) => part.includes(word)));
  const close = (entry, word) => exact(entry, word) || (word.length > 3 && entry.words.some((found) => misspelt(word, found)));
  const matches = entries.filter((entry) => wanted.every((word) => exact(entry, word)));
  return (matches.length ? matches : entries.filter((entry) => wanted.every((word) => close(entry, word)))).map((entry) => entry.item);
}
