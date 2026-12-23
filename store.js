import { api, base, brand, categoriesUrl, esc, icon, loadFailure, main, money, picture, staticSite, toast } from './ui.js';

const wordmark = `<a class="wordmark" href="${base}/" aria-label="${brand} home">Shanta’s<span>Fashionable Finds</span></a>`;
const dialog = document.querySelector('#bag');
const bagContent = document.querySelector('#bag-content');
const bagKey = 'shantas-shopping-bag-v1';
let catalog;
let bag = readBag();
let cartChanges = [];
let quotePending = false;

function readBag() {
  try {
    const lines = JSON.parse(localStorage.getItem(bagKey) || '[]');
    if (!Array.isArray(lines)) return [];
    return lines.filter((line) => line && typeof line.id === 'string' && typeof line.variant === 'string' &&
      Number.isInteger(line.quantity) && line.quantity >= 1 && line.quantity <= 99 && Number.isSafeInteger(line.price)).slice(0, 100);
  } catch {
    return [];
  }
}

function updateBag() {
  try { localStorage.setItem(bagKey, JSON.stringify(bag)); } catch { /* Bag remains usable for this visit. */ }
  const count = bag.reduce((sum, line) => sum + line.quantity, 0);
  const button = document.querySelector('[data-open-bag]');
  button?.setAttribute('aria-label', 'Shopping bag, ' + count + (count === 1 ? ' item' : ' items'));
  const countText = button?.querySelector('.bag-count');
  if (countText) { countText.textContent = String(count); countText.hidden = !count; }
}

function shell(settings, admin = false) {
  const navLinks = `<a href="${base}/shop">Shop all</a><a href="${base}/#collections">Categories</a><a href="${base}/#ordering">How to order</a>`;
  const strip = admin ? '' : settings.showSamples
    ? '<div class="preview-bar">Store preview · Sample products and prices</div>'
    : `<div class="preview-bar">${icon('chat')} Order on WhatsApp · Prices in JMD</div>`;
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

function available(item) {
  return item.available && (!item.variants.length || item.variants.some((variant) => variant.available));
}

function productCard(item) {
  const buyable = available(item);
  const label = !buyable ? 'Sold out' : item.sample ? 'Sample' : '';
  const href = base + '/product/' + encodeURIComponent(item.id);
  const action = !buyable ? ''
    : item.variants.length
      ? `<a class="card-action" href="${href}" aria-label="Choose options for ${esc(item.name)}">Choose options</a>`
      : `<button class="card-action" type="button" data-quick-add="${esc(item.id)}" aria-label="Add ${esc(item.name)} to bag">${icon('plus')} Add</button>`;
  return `<article class="product-card${buyable ? '' : ' is-out'}"><a class="card-link" href="${href}">
    <span class="card-media">${picture(item.photos[0], item.name)}${label ? `<span class="badge">${label}</span>` : ''}</span>
    <span class="cat">${esc(categoryName(item.category_id))}</span>
    <h3>${esc(item.name)}</h3></a><div class="price-row"><span class="price">${money(item.price)}</span>${action}</div></article>`;
}

function bindQuickAdd(root = main) {
  root.querySelectorAll('[data-quick-add]').forEach((button) => button.onclick = () => {
    const item = catalog.products.find((entry) => entry.id === button.dataset.quickAdd);
    const problem = item && addToBag(item, null, 1);
    if (problem) toast(problem);
    else if (item) {
      toast(item.name + ' added to your bag.');
      button.innerHTML = icon('check') + ' Added';
      setTimeout(() => { button.innerHTML = icon('plus') + ' Add'; }, 1600);
    }
  });
}

function orderSteps() {
  const steps = [
    ['bag', 'Add your finds', 'Pick sizes or scents and add them to your bag.'],
    ['check', 'Review your order', 'See your items and subtotal in JMD before you send anything.'],
    ['chat', 'Send it on WhatsApp', 'We confirm availability, payment and delivery or pickup with you in chat.']
  ];
  return `<ol class="steps">${steps.map(([name, title, text], i) => `<li><span class="step-icon">${icon(name)}</span>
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
      return `<a class="collection" href="${categoriesUrl(category.id)}">${picture(categoryPhoto)}<span class="collection-copy"><h3>${esc(category.name)}</h3>
        <small>${n ? n + (n === 1 ? ' product' : ' products') : 'Coming soon'}</small></span></a>`;
    }).join('')}</div>${active.length ? '' : '<p class="notice">Products are coming soon.</p>'}</section>
    ${featured.length ? `<section class="section section-tinted"><div class="wrap"><div class="section-head"><div><span class="kicker">Handpicked</span><h2>Featured finds</h2></div><a class="text-link" href="${base}/shop">Shop all ${icon('arrow')}</a></div>
    <div class="product-grid">${featured.map(productCard).join('')}</div></div></section>` : ''}
    <section id="ordering" class="section wrap"><div class="section-head"><div><span class="kicker">How to order</span><h2>Three steps, no account needed</h2></div></div>
    ${orderSteps()}
    <div class="order-note"><p>${catalog.settings.checkoutEnabled ? 'Ready when you are. Your bag stays saved on this device while you browse.'
      : 'WhatsApp ordering opens when the store is ready. You can still browse and try the order summary.'}
    ${catalog.settings.fulfillment ? ' ' + esc(catalog.settings.fulfillment) : ''}</p><a class="btn" href="${base}/shop">Start shopping ${icon('arrow')}</a></div></section>`;
  bindQuickAdd();
}

function shop() {
  const params = new URLSearchParams(location.search);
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
    <div class="result-bar"><p class="result-count" id="result-count" role="status"></p><button id="reset-shop" class="text-link" type="button" hidden>Clear filters</button></div>
    <div id="results"></div></section>`;
  const search = document.querySelector('#search');
  const sort = document.querySelector('#sort');
  const chips = [...document.querySelectorAll('.chip')];
  const reset = document.querySelector('#reset-shop');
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
    const products = order(catalog.products.filter((item) => (!category || item.category_id === category) &&
      [item.name, item.description, categoryName(item.category_id), ...item.variants.map((variant) => variant.label)].some((text) => text.toLowerCase().includes(keyword))));
    const name = categoryName(category) || 'Shop all';
    document.querySelector('#shop-title').textContent = name;
    document.title = name + ' | ' + brand;
    chips.forEach((chip) => chip.setAttribute('aria-pressed', String(chip.dataset.category === category)));
    document.querySelector('#result-count').textContent = products.length + (products.length === 1 ? ' product' : ' products') + (keyword ? ` for “${search.value.trim()}”` : '');
    document.querySelector('#results').innerHTML = products.length ? `<div class="product-grid">${products.map(productCard).join('')}</div>`
      : `<div class="empty"><h3>Nothing matches yet</h3><p>Try a shorter word, or look in another category.</p><button type="button" class="btn secondary" data-clear>Show all products</button></div>`;
    document.querySelector('[data-clear]')?.addEventListener('click', () => reset.click());
    bindQuickAdd();
    reset.hidden = !keyword && !category;
    if (updateUrl) {
      const query = new URLSearchParams();
      if (category) query.set('category', category);
      if (keyword) query.set('q', search.value.trim());
      if (sort.value !== 'featured') query.set('sort', sort.value);
      history.replaceState(null, '', base + '/shop' + (query.size ? '?' + query : ''));
    }
  };
  search.oninput = () => render(true);
  sort.onchange = () => render(true);
  chips.forEach((chip) => chip.onclick = () => { category = chip.dataset.category; render(true); });
  reset.onclick = () => { search.value = ''; category = ''; render(true); search.focus(); };
  render(false);
  if (params.has('focus')) search.focus();
}

function addToBag(item, variant, quantity) {
  const found = bag.find((line) => line.id === item.id && line.variant === (variant?.id ?? ''));
  if (item.variants.length && !variant?.available) return 'Choose an available option.';
  if (!Number.isInteger(quantity) || quantity < 1) return 'Enter a quantity from 1 to 99.';
  if (quantity + (found?.quantity ?? 0) > 99 || (!found && bag.length >= 100)) return 'This bag has reached its limit for this item or number of different items.';
  if (found) found.quantity += quantity;
  else bag.push({ id: item.id, variant: variant?.id ?? '', option: variant?.label ?? '', quantity, name: item.name, price: item.price, photo: item.photos[0] ?? '', sample: Boolean(item.sample) });
  updateBag();
  return '';
}

function stepper(name, value, label) {
  return `<span class="stepper"><button type="button" data-step="-1" aria-label="Decrease ${label}">${icon('minus')}</button>
    <input name="${name}" type="number" inputmode="numeric" min="1" max="99" value="${value}" aria-label="${label}">
    <button type="button" data-step="1" aria-label="Increase ${label}">${icon('plus')}</button></span>`;
}

function bindSteppers(root, onChange) {
  root.querySelectorAll('.stepper').forEach((box) => {
    const input = box.querySelector('input');
    box.querySelectorAll('[data-step]').forEach((button) => button.onclick = () => {
      const next = Math.min(99, Math.max(1, (Number(input.value) || 1) + Number(button.dataset.step)));
      input.value = next;
      input.dispatchEvent(new Event('input', { bubbles: true }));
      onChange?.(input);
    });
  });
}

function productPage(id) {
  const item = catalog.products.find((entry) => entry.id === id);
  if (!item) {
    main.innerHTML = `<section class="section wrap empty-page"><h1>Product unavailable</h1><p class="hint">This product may have moved or been removed.</p><a class="btn" href="${base}/shop">Browse the shop</a></section>`;
    return;
  }
  document.title = item.name + ' | ' + brand;
  const options = item.variants;
  const category = categoryName(item.category_id);
  const buyable = available(item);
  const related = catalog.products.filter((entry) => entry.id !== item.id && entry.category_id === item.category_id)
    .concat(catalog.products.filter((entry) => entry.id !== item.id && entry.category_id !== item.category_id && available(entry))).slice(0, 4);
  main.innerHTML = `<article class="product-detail wrap"><nav class="breadcrumbs" aria-label="Breadcrumb">
    <a href="${base}/">Home</a> / <a href="${base}/shop">Shop</a> / <a href="${categoriesUrl(item.category_id)}">${esc(category)}</a></nav>
    <div class="detail-grid"><div class="gallery"><div id="primary-photo">${picture(item.photos[0], item.name, true)}</div>
    ${item.photos.length > 1 ? `<div class="thumbs">${item.photos.map((photo, i) => `<button type="button" class="thumb" data-i="${i}" aria-label="View product photo ${i + 1}" aria-pressed="${i === 0}"><img src="${esc(photo)}" alt=""></button>`).join('')}</div>` : ''}
    </div><div class="detail-copy"><a class="cat" href="${categoriesUrl(item.category_id)}">${esc(category)}</a>
    <h1>${esc(item.name)}</h1><div class="detail-price"><span class="price">${money(item.price)}</span>${item.sample ? '<span class="badge">Sample product</span>' : ''}</div>
    <p class="description">${esc(item.description)}</p>
    ${buyable ? `<form id="add-form" novalidate>${options.length ? `<fieldset class="options"><legend>Choose ${options.length > 1 ? 'an option' : 'option'} <span id="picked" class="hint"></span></legend>
      <div class="option-pills">${options.map((variant) => `<label class="pill${variant.available ? '' : ' is-out'}"><input type="radio" name="variant" value="${esc(variant.id)}" ${variant.available ? '' : 'disabled'}>
      <span>${esc(variant.label)}${variant.available ? '' : ' · Sold out'}</span></label>`).join('')}</div></fieldset>` : ''}
    <div class="buy-row"><div class="field"><span>Quantity</span>${stepper('quantity', 1, 'quantity')}</div>
    <button class="btn btn-buy" type="submit">${icon('bag')} Add to bag · <span id="buy-total">${money(item.price)}</span></button></div>
    <p class="error" id="add-error" role="status"></p></form>` : '<p class="notice">This item is sold out right now. Check back soon or browse similar finds below.</p>'}
    <ul class="assurance">
      <li>${icon('chat')}<span><strong>Order on WhatsApp.</strong> Review your bag, then send it to us in one tap.</span></li>
      <li>${icon('truck')}<span><strong>Delivery or pickup.</strong> ${catalog.settings.fulfillment ? esc(catalog.settings.fulfillment) : 'Arranged with you in chat.'}</span></li>
      <li>${icon('tag')}<span><strong>Pay when confirmed.</strong> We confirm availability and payment before anything is final.</span></li>
    </ul>
    </div></div></article>
    ${related.length ? `<section class="section section-tinted"><div class="wrap"><div class="section-head"><div><span class="kicker">Keep browsing</span><h2>You may also like</h2></div></div>
    <div class="product-grid">${related.map(productCard).join('')}</div></div></section>` : ''}
    ${buyable ? `<div class="sticky-buy" aria-hidden="true"><div><strong>${esc(item.name)}</strong><span>${money(item.price)}</span></div><button class="btn" type="button" tabindex="-1" data-sticky-add>Add to bag</button></div>` : ''}`;
  main.querySelectorAll('.thumb').forEach((button) => button.onclick = () => {
    main.querySelector('#primary-photo').innerHTML = picture(item.photos[Number(button.dataset.i)], item.name, true);
    main.querySelectorAll('.thumb').forEach((thumb) => thumb.setAttribute('aria-pressed', String(thumb === button)));
  });
  bindQuickAdd();
  const form = document.querySelector('#add-form');
  if (!form) return;
  const error = document.querySelector('#add-error');
  const qty = form.querySelector('input[name="quantity"]');
  const total = () => { document.querySelector('#buy-total').textContent = money(item.price * Math.min(99, Math.max(1, Number(qty.value) || 1))); };
  bindSteppers(form);
  qty.addEventListener('input', total);
  form.addEventListener('change', (event) => {
    if (event.target.name !== 'variant') return;
    document.querySelector('#picked').textContent = '· ' + options.find((option) => option.id === event.target.value)?.label;
    error.textContent = '';
  });
  form.onsubmit = (event) => {
    event.preventDefault();
    const input = new FormData(form);
    const variant = options.find((option) => option.id === input.get('variant'));
    const quantity = Number(input.get('quantity'));
    const problem = addToBag(item, variant, quantity);
    error.textContent = problem;
    if (problem) {
      form.querySelector('.options')?.classList.toggle('needs-choice', !variant);
      return;
    }
    form.querySelector('.options')?.classList.remove('needs-choice');
    openBag();
  };
  const sticky = document.querySelector('.sticky-buy');
  const buyButton = form.querySelector('.btn-buy');
  if (sticky && 'IntersectionObserver' in window) {
    new IntersectionObserver(([entry]) => sticky.classList.toggle('show', !entry.isIntersecting && entry.boundingClientRect.top < 0)).observe(buyButton);
    sticky.querySelector('[data-sticky-add]').onclick = () => {
      if (options.length && !form.querySelector('input[name="variant"]:checked')) {
        form.scrollIntoView({ behavior: 'smooth', block: 'center' });
        form.querySelector('input[name="variant"]:not(:disabled)')?.focus();
      } else form.requestSubmit();
    };
  }
}

function bagHeader(title, step) {
  const steps = ['Bag', 'Review', 'Send'];
  return `<div class="drawer-head"><div><h2 id="bag-title">${title}</h2>
    <ol class="progress" aria-label="Order progress">${steps.map((label, i) => `<li class="${i < step ? 'done' : i === step ? 'current' : ''}" ${i === step ? 'aria-current="step"' : ''}>${label}</li>`).join('')}</ol></div>
    <button type="button" class="icon-button close-button" aria-label="Close bag" data-close-bag>${icon('close')}</button></div>`;
}

function bindClose() {
  dialog.querySelector('[data-close-bag]').onclick = () => dialog.close();
}

function showBag(error = '') {
  const total = bag.reduce((sum, line) => sum + line.quantity * line.price, 0);
  const count = bag.reduce((sum, line) => sum + line.quantity, 0);
  bagContent.innerHTML = bagHeader(bag.length ? `Your bag <span class="hint">(${count})</span>` : 'Your bag', 0) + `<div class="drawer-body">
    ${cartChanges.length ? `<div class="notice" role="status">${cartChanges.map((change) => `<p>${esc(change)}</p>`).join('')}</div>` : ''}
    ${error ? `<p class="error" role="status">${esc(error)}</p>` : ''}
    ${bag.length ? bag.map((line, i) => `<div class="bag-line">
      ${picture(line.photo)}<div class="bag-line-copy"><h3>${esc(line.name)}</h3><p>${esc(line.option)}${line.sample ? (line.option ? ' · Sample' : 'Sample') : ''}</p>
      <div class="bag-line-controls">${stepper('q' + i, line.quantity, 'quantity for ' + esc(line.name) + (line.option ? ', ' + esc(line.option) : '')).replace('name="q' + i + '"', 'name="q' + i + '" data-quantity="' + i + '"')}
      <button class="text-link remove" type="button" data-remove="${i}" aria-label="Remove ${esc(line.name)}${line.option ? ', ' + esc(line.option) : ''}">Remove</button></div></div>
      <strong data-line-total="${i}">${money(line.quantity * line.price)}</strong></div>`).join('') : `<div class="bag-empty">${icon('bag')}<h3>Your bag is empty</h3><p>Add a few finds and they’ll wait here for you.</p><a class="btn" href="${base}/shop">Start shopping</a></div>`}
    </div>${bag.length ? `<div class="drawer-foot"><div class="subtotal"><span>Subtotal</span><span id="bag-total">${money(total)}</span></div>
      <p class="hint">Delivery or pickup and payment are confirmed with you on WhatsApp.</p>
      <button type="button" class="btn" data-review ${quotePending ? 'disabled' : ''}>Review order ${icon('arrow')}</button></div>` : ''}`;
  bindClose();
  bindSteppers(bagContent);
  bagContent.querySelectorAll('[data-quantity]').forEach((input) => {
    const index = Number(input.dataset.quantity);
    input.oninput = () => {
      const quantity = input.valueAsNumber;
      if (!Number.isInteger(quantity) || quantity < 1 || quantity > 99) return;
      bag[index].quantity = quantity;
      updateBag();
      bagContent.querySelector('[data-line-total="' + index + '"]').textContent = money(bag[index].price * quantity);
      bagContent.querySelector('#bag-total').textContent = money(bag.reduce((sum, line) => sum + line.price * line.quantity, 0));
      bagContent.querySelector('#bag-title .hint').textContent = '(' + bag.reduce((sum, line) => sum + line.quantity, 0) + ')';
    };
    input.onblur = () => { if (bag[index]) input.value = bag[index].quantity; };
  });
  bagContent.querySelectorAll('[data-remove]').forEach((button) => button.onclick = () => {
    bag.splice(Number(button.dataset.remove), 1);
    updateBag();
    showBag();
    bagContent.querySelector('[data-remove], [data-close-bag]')?.focus();
  });
  bagContent.querySelector('[data-review]')?.addEventListener('click', () => refreshQuote(true));
}

function showReview(result) {
  bagContent.innerHTML = bagHeader('Review your order', 1) + `<div class="drawer-body">
    <p>${result.whatsappUrl ? 'This is the message we’ll receive. Send it, and we’ll reply to confirm availability, payment and delivery or pickup.' : 'Preview mode. WhatsApp ordering isn’t open yet, but you can copy this message to test the order flow.'}</p>
    <pre class="summary" tabindex="0">${esc(result.summary)}</pre>
    ${catalog.settings.fulfillment ? `<p class="hint">${esc(catalog.settings.fulfillment)}</p>` : ''}
    </div><div class="drawer-foot">
    ${result.whatsappUrl ? `<a href="${esc(result.whatsappUrl)}" class="btn whatsapp" target="_blank" rel="noopener noreferrer">${icon('chat')} Send order on WhatsApp</a>` : ''}
    <button type="button" class="btn secondary" id="copy-order">Copy order summary</button>
    <button type="button" class="text-link" id="back-to-bag">Back to bag</button>
    <p id="copy-status" role="status"></p></div>`;
  bindClose();
  dialog.querySelector('#back-to-bag').onclick = () => { showBag(); dialog.querySelector('[data-review]')?.focus(); };
  dialog.querySelector('#copy-order').onclick = async () => {
    const status = dialog.querySelector('#copy-status');
    try {
      await navigator.clipboard.writeText(result.summary);
      status.textContent = 'Order summary copied.';
    } catch {
      const text = dialog.querySelector('.summary');
      const range = document.createRange();
      range.selectNodeContents(text);
      const selection = window.getSelection();
      selection.removeAllRanges();
      selection.addRange(range);
      status.textContent = 'The summary is selected. Use your device’s copy command.';
    }
  };
  (dialog.querySelector('.whatsapp') ?? dialog.querySelector('#copy-order')).focus();
}

async function refreshQuote(review = false) {
  if (!bag.length || quotePending) return;
  quotePending = true;
  const before = JSON.stringify(bag);
  const reviewButton = dialog.querySelector('[data-review]');
  if (reviewButton) reviewButton.disabled = true;
  try {
    const result = await api('/api/quote', { lines: bag });
    quotePending = false;
    if (!dialog.open) return;
    if (JSON.stringify(bag) !== before) {
      showBag();
      return;
    }
    if (result.changes.length) cartChanges = result.changes;
    bag = result.lines;
    updateBag();
    if (review && bag.length && !result.changes.length) showReview(result);
    else if (result.changes.length) {
      showBag();
      dialog.querySelector('[data-review], [data-close-bag]')?.focus();
    } else if (reviewButton) reviewButton.disabled = false;
  } catch (error) {
    quotePending = false;
    if (dialog.open) showBag(error.message);
  }
}

function openBag() {
  cartChanges = [];
  showBag();
  if (!dialog.open) dialog.showModal();
  refreshQuote();
}

dialog.addEventListener('click', (event) => {
  if (event.target !== dialog) return;
  const bounds = dialog.getBoundingClientRect();
  if (event.clientX < bounds.left || event.clientX > bounds.right || event.clientY < bounds.top || event.clientY > bounds.bottom) dialog.close();
});

window.addEventListener('storage', (event) => {
  if (event.key !== bagKey) return;
  bag = readBag();
  updateBag();
  if (dialog.open) showBag();
});

const path = location.pathname.slice(base.length).replace(/\/$/, '') || '/';
try {
  if (path === '/admin') {
    shell({}, true);
    await (await import('./admin.js')).startAdmin();
  } else {
    catalog = await api('/api/catalog');
    shell(catalog.settings);
    if (path === '/shop') shop();
    else if (path.startsWith('/product/')) productPage(decodeURIComponent(path.split('/').pop()));
    else {
      homepage();
      if (location.hash) document.getElementById(location.hash.slice(1))?.scrollIntoView();
    }
  }
} catch (error) {
  loadFailure(error);
  toast('The shop could not load.');
}
