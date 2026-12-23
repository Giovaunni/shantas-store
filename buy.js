// Choosing a size or scent: used on the product page and in the small panel opened from the shop.
import { addToBag, openBag } from './bag.js';
import { bindSteppers, esc, icon, money, picture, stepper, toast } from './ui.js';
import { closeDialog, flyToBag, openDialog, swapText } from './motion.js';

export const optionWord = (item) => item.option_name ? item.option_name.toLowerCase() : 'option';
const article = (word) => (/^[aeiou]/.test(word) ? 'an ' : 'a ') + word;
export const pricesDiffer = (item) => new Set(item.variants.map((variant) => variant.price)).size > 1;
export const priceText = (item) => (pricesDiffer(item) ? 'From ' : '') + money(item.price);

export function stockText(choice) {
  if (choice.state === 'out') return 'Sold out';
  if (choice.state === 'low') return `Only ${choice.left} left`;
  if (choice.state === 'in') return 'In stock';
  return 'We’ll confirm stock with you on WhatsApp';
}

export function buyForm(item) {
  const word = optionWord(item);
  const differ = pricesDiffer(item);
  return `<form class="buy-form" novalidate>${item.variants.length ? `<fieldset class="options"><legend>Choose ${article(word)}</legend>
    <div class="option-pills">${item.variants.map((variant) => `<label class="pill is-${variant.state}"><input type="radio" name="variant" value="${esc(variant.id)}" ${variant.state === 'out' ? 'disabled' : ''}>
    <span><strong>${esc(variant.label)}</strong>${differ ? `<small>${money(variant.price)}</small>` : ''}${variant.state === 'low' || variant.state === 'out' ? `<small class="pill-stock">${stockText(variant)}</small>` : ''}</span></label>`).join('')}</div></fieldset>` : ''}
    <p class="stock-line" data-stock role="status"></p>
    <div class="buy-row"><div class="field"><span>Quantity</span>${stepper('quantity', 1, 'quantity')}</div>
    <button class="btn btn-buy" type="submit">${icon('bag')}<span>Add to bag</span> <span data-total></span></button></div>
    <p class="error" data-error role="alert"></p></form>`;
}

export function bindBuyForm(root, item, { priceElement, onAdded }) {
  const form = root.querySelector('.buy-form');
  if (!form) return null;
  const quantity = form.elements.quantity;
  const error = form.querySelector('[data-error]');
  const word = optionWord(item);
  const chosen = () => item.variants.length ? item.variants.find((variant) => variant.id === form.querySelector('[name="variant"]:checked')?.value) : item;
  const limitText = (left) => `Only ${left} left, so ${left} is the most you can add.`;
  const update = () => {
    const choice = chosen();
    const stock = form.querySelector('[data-stock]');
    stock.className = 'stock-line is-' + (choice?.state ?? 'none');
    swapText(stock, choice ? stockText(choice) : `Pick ${article(word)} to see what’s in stock.`);
    quantity.max = choice?.left ?? 99;
    if (Number(quantity.value) > Number(quantity.max)) { quantity.value = quantity.max; error.textContent = limitText(choice.left); }
    if (choice) swapText(priceElement, money(choice.price));
    swapText(form.querySelector('[data-total]'), choice ? money(choice.price * Math.max(1, Number(quantity.value) || 1)) : '');
  };
  bindSteppers(form, (input, max) => { error.textContent = max < 99 ? limitText(max) : 'You can add up to 99 of one item.'; });
  quantity.addEventListener('input', () => { error.textContent = ''; update(); });
  form.addEventListener('change', (event) => {
    if (event.target.name !== 'variant') return;
    error.textContent = '';
    form.querySelector('.options').classList.remove('needs-choice');
    update();
  });
  form.onsubmit = (event) => {
    event.preventDefault();
    const choice = chosen();
    if (!choice) {
      error.textContent = `Choose ${article(word)} first.`;
      form.querySelector('.options').classList.add('needs-choice');
      form.querySelector('.options').scrollIntoView({ behavior: 'smooth', block: 'center' });
      form.querySelector('[name="variant"]:not(:disabled)').focus({ preventScroll: true });
      return;
    }
    const amount = Number(quantity.value);
    const problem = addToBag(item, item.variants.length ? choice : null, amount);
    error.textContent = problem;
    if (!problem) onAdded(choice, amount);
  };
  const open = item.variants.filter((variant) => variant.state !== 'out');
  if (open.length === 1) form.querySelector(`[name="variant"][value="${CSS.escape(open[0].id)}"]`).checked = true;
  update();
  return form;
}

export function announceAdded(item, choice, amount) {
  const name = item.name + (choice?.label ? ` (${choice.label})` : '');
  toast(`${amount > 1 ? amount + ' × ' : ''}${name} added to your bag.`, { label: 'View bag', run: openBag });
}

export function openOptions(item, opener) {
  const panel = document.querySelector('#options');
  panel.innerHTML = `<div class="panel-top">${picture(item.photos[0])}<div><h2 id="options-title">${esc(item.name)}</h2><p class="price" data-price>${priceText(item)}</p></div>
    <button type="button" class="icon-button" aria-label="Close options" data-close>${icon('close')}</button></div>${buyForm(item)}`;
  panel.querySelector('[data-close]').onclick = () => closeDialog(panel);
  bindBuyForm(panel, item, {
    priceElement: panel.querySelector('[data-price]'),
    onAdded: async (choice, amount) => {
      await closeDialog(panel);
      flyToBag(opener.closest('.product-card')?.querySelector('.card-media'));
      announceAdded(item, choice, amount);
    }
  });
  openDialog(panel);
  (panel.querySelector('[name="variant"]:checked') ?? panel.querySelector('[name="variant"]:not(:disabled)'))?.focus();
}
