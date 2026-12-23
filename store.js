import { api, base, brand, categoriesUrl, esc, icon, loadFailure, main, picture, staticSite, toast } from './ui.js';
import { addToBag, openBag, startBag, updateBag } from './bag.js';
import { announceAdded, bindBuyForm, buyForm, openOptions, optionWord, priceText } from './buy.js';
import { chatLink, showNumber } from './order.js';
import { flyToBag, reveal } from './motion.js';
import { searchProducts } from './search.js';

const wordmark = `<a class="wordmark" href="${base}/">Shanta’s<span>Fashionable Finds</span></a>`;
let catalog;

function stripText(settings) {
  if (settings.liveStore) return `Preview · <a href="${esc(settings.liveStore)}">Shop and order on the live store</a>`;
  return settings.showSamples ? 'Store preview · Sample products and prices' : `${icon('chat')} Order on WhatsApp · Prices in JMD`;
}

function shell(settings, admin = false) {
  const navLinks = `<a href="${base}/shop">Shop all</a><a href="${base}/#collections">Categories</a><a href="${base}/#ordering">How to order</a>`;
  const strip = admin ? '' : `<div class="preview-bar" role="region" aria-label="About this store">${stripText(settings)}</div>`;
  document.querySelector('#shell').innerHTML = `${strip}
    <header class="site-header"><nav class="nav wrap" aria-label="Main navigation">
    <button class="icon-button menu-toggle" type="button" aria-label="Menu" aria-expanded="false" aria-controls="mobile-nav">${icon('menu')}</button>
    <div class="nav-links">${navLinks}</div>${wordmark}<div class="nav-actions">
    ${admin ? `<a class="pill-link" href="${base}/">View storefront</a>` : `<a class="icon-button search-button" href="${base}/shop?focus=search" aria-label="Search products">${icon('search')}</a>
    <button data-open-bag class="icon-button bag-button" type="button" aria-label="Shopping bag">${icon('bag')}<span class="bag-count" aria-hidden="true" hidden>0</span></button>`}
    </div></nav><nav class="mobile-nav wrap" id="mobile-nav" aria-label="Mobile navigation" hidden>${navLinks}</nav></header>`;
  document.querySelector('#footer').innerHTML = `<div class="site-footer"><div class="wrap"><div class="footer-grid">
    <div>${wordmark}<p class="footer-blurb">Bedding, fragrance and everyday essentials for Jamaican homes. Every order is confirmed with you on WhatsApp.</p></div>
    <nav class="footer-links" aria-label="Footer"><h2>Shop</h2><a href="${base}/shop">Shop all</a><a href="${base}/#collections">Categories</a><a href="${base}/#ordering">How to order</a></nav>
    ${settings.contact ? `<div class="footer-links"><h2>Contact</h2><a href="${chatLink(settings.contact)}" target="_blank" rel="noopener noreferrer">WhatsApp<br>${showNumber(settings.contact)}</a></div>` : ''}
    ${staticSite ? '' : `<div class="footer-links"><h2>For the owner</h2><a href="${base}/admin">Store dashboard</a></div>`}
    </div><p class="footer-note">© ${new Date().getFullYear()} ${brand} · Jamaica · Prices in JMD</p></div></div>`;
  const menu = document.querySelector('.menu-toggle');
  const mobileNav = document.querySelector('#mobile-nav');
  menu.onclick = () => {
    mobileNav.hidden = !mobileNav.hidden;
    menu.setAttribute('aria-expanded', String(!mobileNav.hidden));
    menu.innerHTML = icon(mobileNav.hidden ? 'menu' : 'close');
  };
  mobileNav.addEventListener('click', (event) => {
    if (event.target.closest('a')) {
      mobileNav.hidden = true;
      menu.setAttribute('aria-expanded', 'false');
      menu.innerHTML = icon('menu');
    }
  });
  document.querySelector('[data-open-bag]')?.addEventListener('click', openBag);
  updateBag();
}

function categoryName(id) {
  return catalog.categories.find((category) => category.id === id)?.name ?? '';
}

const available = (item) => item.state !== 'out';

function productCard(item) {
  const buyable = available(item);
  const low = item.variants.length ? '' : item.state === 'low' ? `Only ${item.left} left` : '';
  const label = !buyable ? 'Sold out' : low || (item.sample ? 'Sample' : '');
  const href = base + '/product/' + encodeURIComponent(item.id);
  const action = !buyable ? ''
    : item.variants.length
      ? `<button class="card-action" type="button" data-choose="${esc(item.id)}" aria-haspopup="dialog" aria-label="Choose ${esc(optionWord(item))} for ${esc(item.name)}">Choose ${esc(optionWord(item))}</button>`
      : `<button class="card-action" type="button" data-quick-add="${esc(item.id)}" aria-label="Add ${esc(item.name)} to bag">${icon('plus')} Add</button>`;
  return `<article class="product-card${buyable ? '' : ' is-out'}" data-reveal><a class="card-link" href="${href}">
    <span class="card-media">${picture(item.photos[0])}${label ? `<span class="badge${low && buyable ? ' badge-low' : ''}">${label}</span>` : ''}</span>
    <span class="cat">${esc(categoryName(item.category_id))}</span>
    <h3>${esc(item.name)}</h3></a><div class="price-row"><span class="price">${priceText(item)}</span>${action}</div></article>`;
}

function bindCards(root = main) {
  const itemFor = (id) => catalog.products.find((entry) => entry.id === id);
  root.querySelectorAll('[data-choose]').forEach((button) => button.onclick = () => openOptions(itemFor(button.dataset.choose), button));
  root.querySelectorAll('[data-quick-add]').forEach((button) => button.onclick = () => {
    const item = itemFor(button.dataset.quickAdd);
    const problem = addToBag(item, null, 1);
    if (problem) { toast(problem, { label: 'View bag', run: openBag }); return; }
    flyToBag(button.closest('.product-card').querySelector('.card-media'));
    announceAdded(item, null, 1);
    button.innerHTML = icon('check') + ' Added';
    setTimeout(() => { button.innerHTML = icon('plus') + ' Add'; }, 1600);
  });
  reveal(root);
}

function orderSteps() {
  const steps = [
    ['bag', 'Add your finds', 'Pick a size or scent and see what’s in stock.'],
    ['check', 'Check your order', 'Add your name and delivery area, then see a clear summary in JMD.'],
    ['chat', 'Send it on WhatsApp', 'We confirm stock, payment and delivery or pickup with you in chat.']
  ];
  return `<ol class="steps">${steps.map(([name, title, text], i) => `<li data-reveal><span class="step-icon">${icon(name)}</span>
    <span class="step-num">Step ${i + 1}</span><h3>${title}</h3><p>${text}</p></li>`).join('')}</ol>`;
}

function homepage() {
  const active = catalog.categories.filter((category) => catalog.settings.showSamples || catalog.products.some((item) => item.category_id === category.id));
  const picks = ['sample-01', 'sample-05', 'sample-11', 'sample-13'].map((id) => catalog.products.find((item) => item.id === id)).filter(Boolean);
  const featured = (picks.length === 4 ? picks : catalog.products.filter(available)).slice(0, 4);
  const count = (id) => catalog.products.filter((item) => item.category_id === id).length;
  main.innerHTML = `<section class="hero"><div class="hero-copy wrap"><span class="eyebrow">Home essentials · Jamaica</span>
    <h1>Come home<br>to <em>comfort.</em></h1>
    <p>Fresh sheets, inviting scents and everyday essentials, ordered in a few taps on WhatsApp.</p>
    <div class="actions"><a class="btn light" href="${base}/shop">Shop all products ${icon('arrow')}</a><a class="btn glass" href="#collections">Browse categories</a></div></div></section>
    <div class="trust"><div class="wrap trust-row">
      <p>${icon('tag')}<span><strong>Prices in JMD</strong> No conversions, no surprises</span></p>
      <p>${icon('chat')}<span><strong>Order on WhatsApp</strong> Talk to a real person</span></p>
      <p>${icon('truck')}<span><strong>Delivery or pickup</strong> Arranged with you in chat</span></p>
    </div></div>
    <section id="collections" class="section wrap"><div class="section-head"><div><span class="kicker">Categories</span><h2>Shop by room and need</h2></div><a class="text-link" href="${base}/shop">View all ${icon('arrow')}</a></div>
    <div class="collections">${active.map((category) => {
      const photo = catalog.products.find((item) => item.category_id === category.id && item.photos.length)?.photos[0];
      const categoryPhoto = catalog.settings.showSamples && category.theme ? base + '/assets/product-' + category.theme + '.webp' : photo;
      const n = count(category.id);
      return `<a class="collection" data-reveal href="${categoriesUrl(category.id)}">${picture(categoryPhoto)}<span class="collection-copy"><h3>${esc(category.name)}</h3>
        <small>${n ? n + (n === 1 ? ' product' : ' products') : 'Coming soon'}</small></span></a>`;
    }).join('')}</div>${active.length ? '' : '<p class="notice">Products are coming soon.</p>'}</section>
    ${featured.length ? `<section class="section section-tinted"><div class="wrap"><div class="section-head"><div><span class="kicker">Handpicked</span><h2>Featured finds</h2></div><a class="text-link" href="${base}/shop">Shop all ${icon('arrow')}</a></div>
    <div class="product-grid">${featured.map(productCard).join('')}</div></div></section>` : ''}
    <section id="ordering" class="section wrap"><div class="section-head"><div><span class="kicker">How to order</span><h2>Three steps, no account needed</h2></div></div>
    ${orderSteps()}
    <div class="order-note"><p>${catalog.settings.checkoutEnabled ? 'Ready when you are. Your bag stays saved on this device while you browse.'
      : 'WhatsApp ordering opens when the store is ready. You can still browse and try the order summary.'}
    ${catalog.settings.fulfillment ? ' ' + esc(catalog.settings.fulfillment) : ''}</p><a class="btn" href="${base}/shop">Start shopping ${icon('arrow')}</a></div></section>`;
  bindCards();
}

function shop() {
  const params = new URLSearchParams(location.search);
  document.title = 'Shop all | ' + brand;
  const initial = catalog.categories.find((category) => category.id === params.get('category'));
  const sorts = [['featured', 'Featured'], ['price-asc', 'Price: low to high'], ['price-desc', 'Price: high to low'], ['name', 'Name: A to Z']];
  const initialSort = sorts.some(([value]) => value === params.get('sort')) ? params.get('sort') : 'featured';
  main.innerHTML = `<div class="page-heading"><div class="wrap"><nav class="breadcrumbs" aria-label="Breadcrumb"><a href="${base}/">Home</a> / <span>Shop</span></nav>
    <h1 id="shop-title">${esc(initial?.name ?? 'Shop all')}</h1>
    <p>Bedding, fragrance and essentials for every room.</p></div></div>
    <section class="shop-body wrap" aria-labelledby="shop-title"><div class="shop-toolbar">
    <label class="search-field"><span class="visually-hidden">Search products</span>${icon('search')}<input id="search" type="search" placeholder="Search the shop" value="${esc(params.get('q') ?? '')}" maxlength="120"></label>
    <label class="sort-field"><span>Sort</span><select id="sort">${sorts.map(([value, label]) => `<option value="${value}" ${value === initialSort ? 'selected' : ''}>${label}</option>`).join('')}</select></label>
    </div>
    <div class="chips" role="group" aria-label="Filter by category">
      <button type="button" class="chip" data-category="" aria-pressed="${!initial}">All</button>
      ${catalog.categories.map((category) => `<button type="button" class="chip" data-category="${esc(category.id)}" aria-pressed="${category.id === initial?.id}">${esc(category.name)}</button>`).join('')}
    </div>
    <div class="result-bar"><label class="check stock-check"><input type="checkbox" id="in-stock" ${params.get('stock') === 'in' ? 'checked' : ''}> In stock only</label><p class="result-count" id="result-count" role="status"></p><button id="reset-shop" class="text-link" type="button" hidden>Clear filters</button></div>
    <h2 class="visually-hidden">Products</h2><div id="results"></div></section>`;
  const search = document.querySelector('#search');
  const sort = document.querySelector('#sort');
  const chips = [...document.querySelectorAll('.chip')];
  const reset = document.querySelector('#reset-shop');
  const inStock = document.querySelector('#in-stock');
  let category = initial?.id ?? '';
  const order = (list) => {
    const copy = [...list];
    if (sort.value === 'price-asc') copy.sort((a, b) => a.price - b.price);
    if (sort.value === 'price-desc') copy.sort((a, b) => b.price - a.price);
    if (sort.value === 'name') copy.sort((a, b) => a.name.localeCompare(b.name));
    return copy.sort((a, b) => Number(available(b)) - Number(available(a)));
  };
  const render = (updateUrl) => {
    const keyword = search.value.trim().toLowerCase();
    const products = order(searchProducts(catalog.products, keyword, categoryName).filter((item) => (!category || item.category_id === category) && (!inStock.checked || available(item))));
    const name = categoryName(category) || 'Shop all';
    document.querySelector('#shop-title').textContent = name;
    document.title = name + ' | ' + brand;
    chips.forEach((chip) => chip.setAttribute('aria-pressed', String(chip.dataset.category === category)));
    document.querySelector('#result-count').textContent = products.length + (products.length === 1 ? ' product' : ' products') + (keyword ? ` for “${search.value.trim()}”` : '');
    document.querySelector('#results').innerHTML = products.length ? `<div class="product-grid">${products.map(productCard).join('')}</div>`
      : `<div class="empty"><h2>Nothing matches yet</h2><p>Try a different word, or look in another category.</p><button type="button" class="btn secondary" data-clear>Show all products</button></div>`;
    document.querySelector('[data-clear]')?.addEventListener('click', () => reset.click());
    bindCards();
    reset.hidden = !keyword && !category && !inStock.checked;
    if (updateUrl) {
      const query = new URLSearchParams();
      if (category) query.set('category', category);
      if (keyword) query.set('q', search.value.trim());
      if (inStock.checked) query.set('stock', 'in');
      if (sort.value !== 'featured') query.set('sort', sort.value);
      history.replaceState(null, '', base + '/shop' + (query.size ? '?' + query : ''));
    }
  };
  search.oninput = () => render(true);
  sort.onchange = () => render(true);
  inStock.onchange = () => render(true);
  chips.forEach((chip) => chip.onclick = () => { category = chip.dataset.category; render(true); });
  reset.onclick = () => { search.value = ''; category = ''; inStock.checked = false; render(true); search.focus(); };
  render(false);
  if (params.has('focus')) search.focus();
}

function productPage(id) {
  const item = catalog.products.find((entry) => entry.id === id);
  if (!item) {
    main.innerHTML = `<section class="section wrap empty-page"><h1>This product isn’t here any more</h1><p class="hint">It may have sold out for good or moved. Have a look at what’s in the shop now.</p><a class="btn" href="${base}/shop">Browse the shop</a></section>`;
    return;
  }
  document.title = item.name + ' | ' + brand;
  const category = categoryName(item.category_id);
  const buyable = available(item);
  const related = catalog.products.filter((entry) => entry.id !== item.id && entry.category_id === item.category_id)
    .concat(catalog.products.filter((entry) => entry.id !== item.id && entry.category_id !== item.category_id && available(entry))).slice(0, 4);
  main.innerHTML = `<article class="product-detail wrap"><nav class="breadcrumbs" aria-label="Breadcrumb">
    <a href="${base}/">Home</a> / <a href="${base}/shop">Shop</a> / <a href="${categoriesUrl(item.category_id)}">${esc(category)}</a></nav>
    <div class="detail-grid"><div class="gallery"><div id="primary-photo">${picture(item.photos[0], item.name, true)}</div>
    ${item.photos.length > 1 ? `<div class="thumbs">${item.photos.map((photo, i) => `<button type="button" class="thumb" data-i="${i}" aria-label="View product photo ${i + 1}" aria-pressed="${i === 0}"><img src="${esc(photo)}" alt=""></button>`).join('')}</div>` : ''}
    </div><div class="detail-copy"><a class="cat" href="${categoriesUrl(item.category_id)}">${esc(category)}</a>
    <h1>${esc(item.name)}</h1><div class="detail-price"><span class="price" id="detail-price">${priceText(item)}</span>${item.sample ? '<span class="badge">Sample product</span>' : ''}</div>
    <p class="description">${esc(item.description)}</p>
    ${buyable ? buyForm(item) : '<p class="notice">This item is sold out right now. Check back soon or browse similar finds below.</p>'}
    <ul class="assurance">
      <li>${icon('chat')}<span><strong>Order on WhatsApp.</strong> Review your order, then send it to us in one tap.</span></li>
      <li>${icon('truck')}<span><strong>Delivery or pickup.</strong> ${catalog.settings.fulfillment ? esc(catalog.settings.fulfillment) : 'Arranged with you in chat.'}</span></li>
      <li>${icon('tag')}<span><strong>Pay when confirmed.</strong> We confirm availability and payment before anything is final.</span></li>
    </ul>
    </div></div></article>
    ${related.length ? `<section class="section section-tinted"><div class="wrap"><div class="section-head"><div><span class="kicker">Keep browsing</span><h2>You may also like</h2></div></div>
    <div class="product-grid">${related.map(productCard).join('')}</div></div></section>` : ''}
    ${buyable ? `<div class="sticky-buy" aria-hidden="true"><div><strong>${esc(item.name)}</strong><span data-sticky-price>${priceText(item)}</span></div><button class="btn" type="button" tabindex="-1" data-sticky-add>Add to bag</button></div>` : ''}`;
  main.querySelectorAll('.thumb').forEach((button) => button.onclick = () => {
    main.querySelector('#primary-photo').innerHTML = picture(item.photos[Number(button.dataset.i)], item.name, true);
    main.querySelectorAll('.thumb').forEach((thumb) => thumb.setAttribute('aria-pressed', String(thumb === button)));
  });
  bindCards();
  const form = bindBuyForm(main, item, {
    priceElement: main.querySelector('#detail-price'),
    onAdded: (choice, amount) => {
      flyToBag(main.querySelector('#primary-photo'));
      announceAdded(item, item.variants.length ? choice : null, amount);
    }
  });
  if (!form || !('IntersectionObserver' in window)) return;
  const sticky = main.querySelector('.sticky-buy');
  new IntersectionObserver(([entry]) => sticky.classList.toggle('show', !entry.isIntersecting && entry.boundingClientRect.top < 0)).observe(form.querySelector('.btn-buy'));
  form.addEventListener('change', () => { sticky.querySelector('[data-sticky-price]').textContent = main.querySelector('#detail-price').textContent; });
  sticky.querySelector('[data-sticky-add]').onclick = () => form.requestSubmit();
}

function notFound() {
  document.title = 'Page not found | ' + brand;
  main.innerHTML = `<section class="section wrap empty-page"><h1>Page not found</h1><p class="hint">That address doesn’t match anything in the store. It may have been typed wrong or moved.</p>
    <div class="form-actions"><a class="btn" href="${base}/shop">Browse the shop</a><a class="btn secondary" href="${base}/">Go to the home page</a></div></section>`;
}

// Grey shapes that match the page being loaded, so nothing jumps when the products arrive.
function placeholder(path) {
  const cards = `<div class="product-grid">${'<div class="product-card"><span class="card-media skeleton"></span><span class="skeleton line"></span><span class="skeleton line short"></span></div>'.repeat(8)}</div>`;
  const page = path === '/' ? '<div class="hero"></div>'
    : path.startsWith('/product/') ? '<div class="product-detail wrap"><span class="skeleton line short"></span><div class="detail-grid"><div class="gallery"><span class="image-frame skeleton"></span></div><div class="detail-copy"><span class="skeleton title"></span><span class="skeleton line"></span><span class="skeleton line short"></span></div></div></div>'
      : `<div class="page-heading"><div class="wrap"><span class="skeleton title"></span></div></div><div class="shop-body wrap">${cards}</div>`;
  main.innerHTML = `<p class="visually-hidden" role="status">Opening the shop…</p><div aria-hidden="true">${page}</div>`;
}

const path = location.pathname.slice(base.length).replace(/\/$/, '') || '/';
try {
  if (path === '/admin' && !staticSite) {
    shell({}, true);
    await (await import('./admin.js')).startAdmin();
  } else {
    const known = path === '/' || path === '/shop' || path.startsWith('/product/');
    if (known) placeholder(path);
    catalog = await api('/api/catalog');
    shell(catalog.settings);
    startBag(catalog);
    if (!known) notFound();
    else if (path === '/shop') shop();
    else if (path.startsWith('/product/')) productPage(decodeURIComponent(path.split('/').pop()));
    else {
      homepage();
      if (location.hash) document.getElementById(location.hash.slice(1))?.scrollIntoView();
    }
  }
} catch (error) {
  loadFailure(error);
}
