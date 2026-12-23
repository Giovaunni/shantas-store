// Small motion helpers. Every one leaves the page complete and usable if animation is off or unsupported.
const stillness = matchMedia('(prefers-reduced-motion: reduce)');
const easeOut = 'cubic-bezier(.2, .7, .2, 1)';
const easeIn = 'cubic-bezier(.6, 0, .9, .4)';

function play(element, frames, options) {
  if (!element?.animate) return Promise.resolve();
  const still = stillness.matches;
  const steps = still ? frames.map(({ opacity = 1 }) => ({ opacity })) : frames;
  const timing = { easing: easeOut, ...options, ...(still && { duration: 100, delay: 0 }) };
  return element.animate(steps, timing).finished.catch(() => {});
}

let watcher;
export function reveal(root) {
  if (!('IntersectionObserver' in window)) return;
  watcher ??= new IntersectionObserver((entries) => {
    let order = 0;
    for (const entry of entries) {
      if (!entry.isIntersecting) continue;
      watcher.unobserve(entry.target);
      play(entry.target, [{ opacity: 0, transform: 'translateY(12px)' }, { opacity: 1, transform: 'none' }], { duration: 300, delay: Math.min(order++, 5) * 45, fill: 'backwards' });
    }
  });
  root.querySelectorAll('[data-reveal]').forEach((element) => watcher.observe(element));
}

export function swapText(element, text) {
  if (!element || element.textContent === text) return;
  element.textContent = text;
  play(element, [{ opacity: .2 }, { opacity: 1 }], { duration: 150 });
}

export function rollNumber(element, up) {
  play(element, [{ opacity: 0, transform: `translateY(${up ? 8 : -8}px)` }, { opacity: 1, transform: 'none' }], { duration: 150 });
}

export function flyToBag(source) {
  const target = document.querySelector('[data-open-bag]');
  const image = source?.querySelector?.('img') ?? source;
  if (!target || !(image instanceof HTMLImageElement) || stillness.matches || !image.animate) return;
  const from = image.getBoundingClientRect();
  const to = target.getBoundingClientRect();
  if (from.bottom < 0 || from.top > innerHeight || !from.width) return;
  const size = Math.min(110, from.width);
  const copy = image.cloneNode();
  copy.className = 'flying';
  copy.alt = '';
  copy.setAttribute('aria-hidden', 'true');
  Object.assign(copy.style, { left: from.left + (from.width - size) / 2 + 'px', top: from.top + (from.height - size) / 2 + 'px', width: size + 'px', height: size + 'px' });
  document.body.append(copy);
  const x = to.left + to.width / 2 - (from.left + from.width / 2);
  const y = to.top + to.height / 2 - (from.top + from.height / 2);
  play(copy, [
    { transform: 'none', opacity: 1 },
    { transform: `translate(${x * .55}px, ${y * .75 - 30}px) scale(.6)`, opacity: 1, offset: .55 },
    { transform: `translate(${x}px, ${y}px) scale(.12)`, opacity: .4 }
  ], { duration: 400, easing: 'ease-in-out' }).then(() => copy.remove());
}

export function pop(element) {
  play(element, [{ transform: 'scale(.5)' }, { transform: 'scale(1.2)', offset: .6 }, { transform: 'none' }], { duration: 300 });
}

export function slideStep(element, direction) {
  play(element, [{ opacity: 0, transform: `translateX(${direction * 28}px)` }, { opacity: 1, transform: 'none' }], { duration: 250 });
}

// Fades one item out, then lets the ones after it glide into place.
export async function removeRow(row, change) {
  const list = row.parentElement;
  await play(row, [{ opacity: 1 }, { opacity: 0 }], { duration: 100, easing: easeIn, fill: 'forwards' });
  const places = new Map([...list.children].map((child) => [child.dataset.key, child.getBoundingClientRect().top]));
  change();
  const next = document.contains(list) ? list : document.querySelector('[data-bag-lines]');
  for (const child of next?.children ?? []) {
    const shift = places.get(child.dataset.key) - child.getBoundingClientRect().top;
    if (shift && !stillness.matches) play(child, [{ transform: `translateY(${shift}px)` }, { transform: 'none' }], { duration: 200 });
  }
}

export function openDialog(dialog) {
  if (!dialog.open) dialog.showModal();
  if (dialog.dataset.ready) return;
  dialog.dataset.ready = 'yes';
  dialog.addEventListener('cancel', (event) => { event.preventDefault(); closeDialog(dialog); });
  dialog.addEventListener('mousedown', (event) => {
    if (event.target !== dialog) return;
    const box = dialog.getBoundingClientRect();
    if (event.clientX < box.left || event.clientX > box.right || event.clientY < box.top || event.clientY > box.bottom) closeDialog(dialog);
  });
}

export async function closeDialog(dialog) {
  if (!dialog.open || dialog.classList.contains('closing')) return;
  dialog.classList.add('closing');
  const sideways = dialog.classList.contains('drawer');
  await play(dialog, [{ opacity: 1, transform: 'none' }, { opacity: 0, transform: sideways ? 'translateX(60px)' : 'translateY(12px)' }], { duration: 200, easing: easeIn });
  dialog.classList.remove('closing');
  dialog.close();
}
