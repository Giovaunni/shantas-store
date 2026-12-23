// The bag and its three steps: bag, details, review. Typed details stay in this browser tab.
import { api, base, bindSteppers, clearToast, esc, icon, money, picture, stepper } from './ui.js';
import { bagTotal, chatLink, orderDate, orderMessage, orderReference, parishes, plainLine, showNumber } from './order.js';
import { closeDialog, openDialog, pop, removeRow, slideStep } from './motion.js';

const dialog = document.querySelector('#bag');
const bagKey = 'shantas-shopping-bag-v1';
const detailsKey = 'shantas-order-details';
// Longer links are not reliable in every phone browser, so those orders are copied instead.
const longestLink = 4000;
let catalog;
let bag = readBag();
let removedItems = [];
let undo = null;
let checking = null;
let step = 0;
let order = null;

const blankDetails = { name: '', method: '', parish: '', area: '', note: '' };
const details = { ...blankDetails, ...readStored(sessionStorage, detailsKey, {}) };

function readStored(storage, key, fallback) {
  try { return JSON.parse(storage.getItem(key)) ?? fallback; } catch { return fallback; }
}
function store(storageName, key, value) {
  try { window[storageName].setItem(key, JSON.stringify(value)); } catch { /* Still works until the page closes. */ }
}

function readBag() {
  let lines = [];
  try { lines = JSON.parse(localStorage.getItem(bagKey)) ?? []; } catch { /* Start with an empty bag. */ }
  if (!Array.isArray(lines)) return [];
  return lines.filter((line) => line && typeof line.id === 'string' && typeof line.variant === 'string' &&
    Number.isInteger(line.quantity) && line.quantity >= 1 && line.quantity <= 99 && Number.isSafeInteger(line.price)).slice(0, 100);
}

const itemCount = () => bag.reduce((sum, line) => sum + line.quantity, 0);
const lineKey = (line) => line.id + '/' + line.variant;
const itemOf = (line) => catalog?.products.find((item) => item.id === line.id);
const choiceOf = (line) => { const item = itemOf(line); return line.variant ? item?.variants.find((variant) => variant.id === line.variant) : item; };
const mostOf = (line) => choiceOf(line)?.left ?? 99;

export function updateBag(animate = false) {
  store('localStorage', bagKey, bag);
  const count = itemCount();
  const button = document.querySelector('[data-open-bag]');
  button?.setAttribute('aria-label', 'Shopping bag, ' + count + (count === 1 ? ' item' : ' items'));
  const badge = button?.querySelector('.bag-count');
  if (!badge) return;
  badge.textContent = String(count);
  badge.hidden = !count;
  if (animate) pop(badge);
}

export function startBag(value) {
  catalog = value;
  updateBag();
}

export function addToBag(item, variant, quantity) {
  const key = item.id + '/' + (variant?.id ?? '');
  const found = bag.find((line) => lineKey(line) === key);
  const choice = variant ?? item;
  if (choice.state === 'out' || (item.variants.length && !variant)) return 'Choose an option that’s in stock.';
  if (!Number.isInteger(quantity) || quantity < 1) return 'Enter a quantity of 1 or more.';
  const total = quantity + (found?.quantity ?? 0);
  if (choice.left && total > choice.left) return found
    ? `Only ${choice.left} left, and ${found.quantity === choice.left ? (choice.left === 1 ? 'it’s' : 'they’re all') : `${found.quantity} ${found.quantity === 1 ? 'is' : 'are'}`} already in your bag.`
    : `Only ${choice.left} left, so ${choice.left} is the most you can add.`;
  if (total > 99) return 'You can order up to 99 of one item.';
  if (!found && bag.length >= 100) return 'Your bag is full. Send this order first, then start another.';
  if (found) Object.assign(found, { quantity: total, price: choice.price });
  else bag.push({ id: item.id, variant: variant?.id ?? '', option: variant?.label ?? '', quantity, name: item.name, price: choice.price, photo: item.photos[0] ?? '', sample: Boolean(item.sample) });
  setTimeout(() => updateBag(true), 320);
  store('localStorage', bagKey, bag);
  return '';
}

/* Drawer frame. The heading and progress bar stay in place while the steps change below them. */
function frame() {
  if (dialog.querySelector('#bag-content')) return;
  dialog.innerHTML = `<div class="drawer-frame"><div class="drawer-head"><div class="drawer-title"><button type="button" class="icon-button" aria-label="Back one step" data-back hidden>${icon('back')}</button>
    <h2 id="bag-title" tabindex="-1"></h2></div>
    <button type="button" class="icon-button close-button" aria-label="Close bag" data-close-bag>${icon('close')}</button>
    <ol class="progress" aria-label="Order progress">${['Bag', 'Your details', 'Review and send'].map((label) => `<li>${label}</li>`).join('')}</ol>
    <div class="progress-bar" aria-hidden="true"><span></span></div></div><div id="bag-content"></div></div>`;
  dialog.querySelector('[data-close-bag]').onclick = () => closeDialog(dialog);
  dialog.querySelector('[data-back]').onclick = () => go(Math.min(step, 3) - 1);
}

const content = () => dialog.querySelector('#bag-content');

function show(next, title, html, focus = true) {
  const direction = next - step;
  step = next;
  dialog.dataset.step = String(step);
  dialog.querySelector('#bag-title').innerHTML = title;
  dialog.querySelector('[data-back]').hidden = !step;
  dialog.querySelectorAll('.progress li').forEach((item, index) => {
    item.className = index < step ? 'done' : index === step ? 'current' : '';
    item.toggleAttribute('aria-current', index === step);
    if (index === step) item.setAttribute('aria-current', 'step');
  });
  content().innerHTML = html;
  if (direction) {
    slideStep(content().querySelector('.drawer-body'), Math.sign(direction));
    if (focus) dialog.querySelector('#bag-title').focus();
  }
}

function go(next) {
  if (next <= 0) showBag();
  else if (next === 1) showDetails();
  else showReview();
}

/* Step 1: the bag */
function lineChanges(line) {
  if (!line.was) return '';
  const notes = [];
  if (line.was.quantity) notes.push(`<span>Quantity changed from <s>${line.was.quantity}</s> to <strong>${line.quantity}</strong>. That’s all we have left.</span>`);
  if (line.was.price) notes.push(`<span>Price changed from <s>${money(line.was.price)}</s> to <strong>${money(line.price)}</strong>.</span>`);
  return `<p class="line-change">${notes.join(' ')}</p>`;
}

function bagLine(line, index) {
  const item = itemOf(line);
  const name = line.name + (line.option ? ', ' + line.option : '');
  const options = item?.variants.filter((variant) => variant.state !== 'out' || variant.id === line.variant) ?? [];
  return `<li class="bag-line${line.was ? ' has-change' : ''}" data-key="${esc(lineKey(line))}">${picture(line.photo)}
    <div class="bag-line-copy"><h3>${esc(line.name)}</h3>
    ${options.length > 1 ? `<label class="line-option"><span class="visually-hidden">Option for ${esc(line.name)}</span><select data-option="${index}">${options.map((variant) => `<option value="${esc(variant.id)}" ${variant.id === line.variant ? 'selected' : ''}>${esc(variant.label)}</option>`).join('')}</select></label>` : line.option ? `<p>${esc(line.option)}</p>` : ''}
    <p>${money(line.price)} each</p></div>
    <strong class="line-total" data-line-total="${index}">${money(line.quantity * line.price)}</strong>
    <div class="bag-line-controls">${stepper('q' + index, line.quantity, 'quantity for ' + name, mostOf(line))}
    <button class="text-link remove" type="button" data-remove="${index}" aria-label="Remove ${esc(name)}">Remove</button></div>
    ${lineChanges(line)}<p class="line-note" data-line-note="${index}" role="status"></p></li>`;
}

function showBag(error = '') {
  const count = itemCount();
  const notices = [
    removedItems.length ? `<div class="notice" role="status"><p><strong>No longer available, so we took ${removedItems.length === 1 ? 'it' : 'them'} out:</strong> ${removedItems.map((item) => esc(item.name + (item.option ? ` (${item.option})` : ''))).join(', ')}.</p></div>` : '',
    undo ? `<div class="undo" role="status"><span>${esc(undo.line.name)} removed.</span><button type="button" class="text-link" data-undo>Undo</button></div>` : '',
    error ? `<p class="error" role="alert">${esc(error)}</p>` : ''
  ].join('');
  show(0, bag.length ? `Your bag <span class="hint">(${count})</span>` : 'Your bag', `<div class="drawer-body">${notices}
    ${bag.length ? `<ul class="bag-lines" data-bag-lines>${bag.map(bagLine).join('')}</ul>`
      : `<div class="bag-empty">${icon('bag')}<h3>Your bag is empty</h3><p>Add a few finds and they’ll wait here for you.</p><a class="btn" href="${base}/shop">Start shopping</a></div>`}</div>
    ${bag.length ? `<div class="drawer-foot"><div class="subtotal"><span>Subtotal</span><span id="bag-total">${money(bagTotal(bag))}</span></div>
      <p class="hint">Next: tell us your name and how you’d like to get your order.</p>
      <button type="button" class="btn" data-continue>Continue to your details ${icon('arrow')}</button></div>` : ''}`);
  const root = content();
  root.querySelector('[data-undo]')?.addEventListener('click', () => {
    const existing = bag.find((line) => lineKey(line) === lineKey(undo.line));
    if (!existing) bag.splice(undo.index, 0, undo.line);
    undo = null;
    updateBag();
    showBag();
    root.querySelector('[data-remove], [data-continue]')?.focus();
  });
  bindSteppers(root, (input, max) => {
    const index = Number(input.name.slice(1));
    root.querySelector(`[data-line-note="${index}"]`).textContent = max < 99 ? `Only ${max} left, so ${max} is the most you can add.` : 'You can order up to 99 of one item.';
  });
  root.querySelectorAll('.stepper input').forEach((input) => {
    const index = Number(input.name.slice(1));
    const line = bag[index];
    input.oninput = () => {
      const quantity = input.valueAsNumber;
      if (!Number.isInteger(quantity) || quantity < 1) return;
      const most = Number(input.max);
      line.quantity = Math.min(quantity, most);
      delete line.was;
      updateBag();
      root.querySelector(`[data-line-note="${index}"]`).textContent = quantity > most ? `Only ${most} left, so ${most} is the most you can add.` : '';
      root.querySelector(`[data-line-total="${index}"]`).textContent = money(line.price * line.quantity);
      root.querySelector('#bag-total').textContent = money(bagTotal(bag));
      dialog.querySelector('#bag-title .hint').textContent = `(${itemCount()})`;
    };
    input.onblur = () => { input.value = line.quantity; };
  });
  root.querySelectorAll('[data-remove]').forEach((button) => button.onclick = () => {
    const index = Number(button.dataset.remove);
    removeRow(button.closest('.bag-line'), () => {
      undo = { index, line: bag[index] };
      bag.splice(index, 1);
      updateBag();
      showBag();
      root.querySelector('[data-undo]')?.focus({ preventScroll: true });
    });
  });
  root.querySelectorAll('[data-option]').forEach((select) => select.onchange = () => changeOption(Number(select.dataset.option), select.value));
  root.querySelector('[data-continue]')?.addEventListener('click', async (event) => {
    if (await checkWithStore(event.currentTarget)) showDetails();
  });
}

function changeOption(index, id) {
  const line = bag[index];
  const variant = itemOf(line).variants.find((entry) => entry.id === id);
  const same = bag.find((entry) => entry !== line && entry.id === line.id && entry.variant === id);
  const most = variant.left ?? 99;
  if (same) {
    same.quantity = Math.min(most, same.quantity + line.quantity);
    bag.splice(index, 1);
  } else {
    Object.assign(line, { variant: id, option: variant.label, price: variant.price, quantity: Math.min(most, line.quantity) });
    delete line.was;
  }
  updateBag();
  showBag();
  content().querySelector(`[data-option="${Math.min(index, bag.length - 1)}"]`)?.focus();
}

// Asks the store for current prices and stock. Returns true when nothing changed, so the shopper can move on.
async function checkWithStore(button) {
  if (button?.getAttribute('aria-busy') === 'true') return false;
  button?.setAttribute('aria-busy', 'true');
  // The bag is also checked when it opens. If that is still running, use its answer rather than ignore the press.
  if (checking && await checking) { button?.removeAttribute('aria-busy'); return true; }
  if (button && !button.isConnected) return false;
  checking = runCheck(button).finally(() => { checking = null; });
  return checking;
}

async function runCheck(button) {
  if (!bag.length) return false;
  const before = JSON.stringify(bag);
  let result;
  let problem = '';
  try {
    result = await api('/api/quote', { lines: bag.map(({ was, ...line }) => line) });
  } catch (error) { problem = error.message; }
  button?.removeAttribute('aria-busy');
  if (!dialog.open) return false;
  if (JSON.stringify(bag) !== before) return button?.isConnected ? runCheck(button) : false;
  if (problem) { if (button) showBag(problem); return false; }
  const changed = result.removed.length > 0 || result.lines.some((line) => line.was);
  bag = result.lines;
  removedItems = result.removed;
  order = { ...order, sendTo: result.sendTo, unchecked: Boolean(result.unchecked) };
  if (changed) {
    refreshCatalog(result.lines);
    updateBag();
    showBag();
    content().querySelector('.has-change, .notice')?.scrollIntoView({ block: 'nearest' });
  }
  return !changed;
}

// Keeps this page's limits in step with what the store just told us.
function refreshCatalog(lines) {
  for (const line of lines) {
    const choice = choiceOf(line);
    if (!choice) continue;
    choice.price = line.price;
    if (line.was?.quantity) Object.assign(choice, { state: 'low', left: line.quantity });
  }
}

/* Step 2: details */
const checks = {
  name: () => plainLine(details.name) ? '' : 'Enter your name so we know who to reply to.',
  method: () => details.method ? '' : 'Choose delivery or pickup.',
  parish: () => details.method !== 'delivery' || parishes.includes(details.parish) ? '' : 'Choose the parish we’re delivering to.',
  area: () => details.method !== 'delivery' || plainLine(details.area) ? '' : 'Enter your area or a landmark, such as Half Way Tree.'
};

function showDetails() {
  const { fulfillment } = catalog.settings;
  const error = (name) => `<p class="error" id="error-${name}" data-error="${name}"></p>`;
  show(1, 'Your details', `<form class="drawer-form" novalidate><div class="drawer-body">
    <p class="hint">These details go only into your WhatsApp message. We don’t save them.</p>
    <div class="field"><label for="order-name">Your name</label><input id="order-name" name="name" autocomplete="name" maxlength="80" value="${esc(details.name)}" aria-describedby="error-name">${error('name')}</div>
    <fieldset class="choice" aria-describedby="error-method"><legend>How would you like to get your order?</legend><div class="choice-row">
      ${[['delivery', 'Delivery', 'truck', 'To your home or work'], ['pickup', 'Pickup', 'bag', 'Collect it from us']].map(([value, label, symbol, hint]) => `<label class="choice-card"><input type="radio" name="method" value="${value}" ${details.method === value ? 'checked' : ''}><span>${icon(symbol)}<strong>${label}</strong><small>${hint}</small></span></label>`).join('')}
    </div>${error('method')}${fulfillment ? `<p class="hint">${esc(fulfillment)}</p>` : ''}</fieldset>
    <div class="delivery-fields" ${details.method === 'delivery' ? '' : 'hidden'}>
      <div class="field"><label for="order-parish">Parish</label><select id="order-parish" name="parish" aria-describedby="error-parish"><option value="">Choose a parish</option>${parishes.map((parish) => `<option ${parish === details.parish ? 'selected' : ''}>${parish}</option>`).join('')}</select>${error('parish')}</div>
      <div class="field"><label for="order-area">Area or landmark</label><input id="order-area" name="area" autocomplete="off" maxlength="120" value="${esc(details.area)}" aria-describedby="error-area">${error('area')}</div>
    </div>
    <div class="field"><label for="order-note">Note for the store <span class="hint">(optional)</span></label><textarea id="order-note" name="note" rows="3" maxlength="300">${esc(details.note)}</textarea><small data-note-count>${details.note.length} of 300</small></div>
    </div><div class="drawer-foot"><div class="subtotal"><span>Subtotal</span><span>${money(bagTotal(bag))}</span></div>
    <button type="submit" class="btn">Review order ${icon('arrow')}</button></div></form>`);
  const form = content().querySelector('form');
  const mark = (name) => {
    const message = checks[name]();
    form.querySelector(`[data-error="${name}"]`).textContent = message;
    for (const field of form.querySelectorAll(`[name="${name}"]`)) field.setAttribute('aria-invalid', String(Boolean(message)));
    return !message;
  };
  form.addEventListener('input', (event) => {
    const { name, value } = event.target;
    details[name] = value;
    store('sessionStorage', detailsKey, details);
    if (name === 'note') form.querySelector('[data-note-count]').textContent = `${value.length} of 300`;
    if (name === 'method') form.querySelector('.delivery-fields').hidden = value !== 'delivery';
    if (checks[name] && form.querySelector(`[data-error="${name}"]`).textContent) mark(name);
  });
  form.addEventListener('focusout', (event) => {
    if (['name', 'parish', 'area'].includes(event.target.name) && form.contains(event.relatedTarget)) mark(event.target.name);
  });
  form.onsubmit = async (event) => {
    event.preventDefault();
    const wrong = Object.keys(checks).filter((name) => !mark(name));
    if (wrong.length) {
      form.querySelector(`[name="${wrong[0]}"]`).focus();
      return;
    }
    if (await checkWithStore(event.submitter)) showReview();
  };
}

/* Step 3: review and send */
function showReview() {
  order = { reference: orderReference(), ...order, date: orderDate() };
  const message = orderMessage({ lines: bag, details, reference: order.reference, date: order.date });
  const link = order.sendTo && chatLink(order.sendTo, message);
  const tooLong = link.length > longestLink;
  const { liveStore } = catalog.settings;
  const delivery = details.method === 'delivery';
  const main = !link
    ? `<div class="preview-note"><span class="badge">Preview</span><p>${liveStore ? 'This is a preview of the store. Orders are taken on the live store.' : 'WhatsApp ordering isn’t open yet. This is how your order will look.'}</p></div>
      ${liveStore ? `<a class="btn" href="${esc(liveStore)}">Open the live store ${icon('arrow')}</a>` : ''}`
    : tooLong ? `<p class="hint">This is a big order, so we’ll copy it for you. Paste it into the chat that opens.</p><a href="${esc(chatLink(order.sendTo))}" class="btn whatsapp" target="_blank" rel="noopener noreferrer" data-send data-copy-first>${icon('chat')} Copy order and open WhatsApp</a>`
      : `<a href="${esc(link)}" class="btn whatsapp" target="_blank" rel="noopener noreferrer" data-send>${icon('chat')} Send order on WhatsApp</a>`;
  show(2, 'Review your order', `<div class="drawer-body"><article class="receipt" aria-label="Order summary">
    <header><svg class="receipt-tick" viewBox="0 0 48 48" aria-hidden="true"><circle cx="24" cy="24" r="21" pathLength="1"/><path d="m15 24.500 6.200 6.200L33.500 18" pathLength="1"/></svg>
      <div><h3>Order ${order.reference}</h3><p>${order.date}</p></div></header>
    <section><div class="receipt-head"><h4>Items</h4><button type="button" class="text-link" data-go="0">Edit<span class="visually-hidden"> items</span></button></div>
      <ul>${bag.map((line) => `<li>${picture(line.photo)}<div><strong>${esc(line.name)}</strong>${line.option ? `<span>${esc(line.option)}</span>` : ''}<span>${line.quantity} × ${money(line.price)}</span></div><strong class="price">${money(line.quantity * line.price)}</strong></li>`).join('')}</ul></section>
    <section><div class="receipt-head"><h4>${delivery ? 'Delivery' : 'Pickup'}</h4><button type="button" class="text-link" data-go="1">Edit<span class="visually-hidden"> your details</span></button></div>
      <p><strong>${esc(plainLine(details.name, 80))}</strong></p><p>${delivery ? esc(plainLine(details.area, 120) + ', ' + details.parish) : 'Time and place confirmed on WhatsApp'}</p>${plainLine(details.note) ? `<p class="receipt-note">“${esc(plainLine(details.note))}”</p>` : ''}</section>
    <dl class="receipt-totals"><div><dt>Subtotal</dt><dd>${money(bagTotal(bag))}</dd></div>${delivery ? '<div><dt>Delivery fee</dt><dd>Confirmed on WhatsApp</dd></div>' : ''}
      <div class="receipt-total"><dt>${delivery ? 'Total before delivery' : 'Total'}</dt><dd>${money(bagTotal(bag))}</dd></div></dl></article>
    ${bag.some((line) => line.sample) ? '<p class="notice"><strong>This is a test order.</strong> These are sample products, so they can’t be delivered yet.</p>' : ''}
    ${order.unchecked ? '<p class="notice">We’ll confirm stock with you on WhatsApp.</p>' : ''}
    <section class="next-steps"><h3>What happens next</h3><ol><li>We check your items are in stock.</li><li>We agree payment with you.</li><li>We arrange ${delivery ? 'delivery' : 'pickup'}.</li></ol></section>
    <details class="message"><summary>See the message</summary><pre tabindex="0">${esc(message)}</pre></details>
    </div><div class="drawer-foot">${main}
    <button type="button" class="btn secondary" data-copy>${icon('copy')} Copy order</button><p class="copy-status" role="status"></p></div>`);
  const root = content();
  root.querySelectorAll('[data-go]').forEach((button) => button.onclick = () => go(Number(button.dataset.go)));
  root.querySelector('[data-copy]').onclick = () => copyOrder(message);
  root.querySelector('[data-send]')?.addEventListener('click', (event) => {
    if ('copyFirst' in event.currentTarget.dataset) copyOrder(message);
    const { href } = event.currentTarget;
    setTimeout(() => showSent(message, href), 400);
  });
}

async function copyOrder(message) {
  const status = content().querySelector('.copy-status');
  try {
    await navigator.clipboard.writeText(message);
    status.textContent = 'Order copied. You can paste it into WhatsApp.';
  } catch {
    const text = content().querySelector('.message pre');
    text.closest('details').open = true;
    getSelection().selectAllChildren(text);
    status.textContent = 'The message is selected. Use your device’s copy command.';
  }
}

function showSent(message, href) {
  show(3, 'Did your message send?', `<div class="drawer-body"><div class="sent">${icon('chat')}<p>Your order <strong>${order.reference}</strong> should be open in WhatsApp${order.sendTo ? `, ready to send to <strong>${showNumber(order.sendTo)}</strong>` : ''}. We only get it once you press send there.</p></div>
    <details class="message"><summary>See the message</summary><pre tabindex="0">${esc(message)}</pre></details></div>
    <div class="drawer-foot"><button type="button" class="btn" data-finish>Yes, start a new order</button>
    <a class="btn secondary" href="${esc(href)}" target="_blank" rel="noopener noreferrer">${icon('chat')} Open WhatsApp again</a>
    <button type="button" class="text-link" data-copy>Copy order</button><p class="copy-status" role="status"></p></div>`);
  content().querySelector('[data-copy]').onclick = () => copyOrder(message);
  content().querySelector('[data-finish]').onclick = () => {
    bag = [];
    order = null;
    removedItems = [];
    undo = null;
    Object.assign(details, blankDetails);
    try { sessionStorage.removeItem(detailsKey); } catch { /* Nothing was stored. */ }
    updateBag();
    showBag();
  };
}

export function openBag() {
  clearToast();
  undo = null;
  removedItems = [];
  frame();
  step = 0;
  showBag();
  openDialog(dialog);
  dialog.querySelector('#bag-title').focus();
  checkWithStore();
}

window.addEventListener('storage', (event) => {
  if (event.key !== bagKey) return;
  bag = readBag();
  updateBag();
  if (dialog.open) showBag();
});
