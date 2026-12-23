// Order checks shared by the server and the static GitHub Pages build.
const idPattern = /^[a-zA-Z0-9-]{1,64}$/;
export const phonePattern = /^[1-9]\d{7,14}$/;
const fmt = new Intl.NumberFormat('en-JM', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const money = (cents) => 'JMD $' + fmt.format(cents / 100);

export class InputError extends Error {
  constructor(message, status = 400) {
    super(message);
    this.status = status;
  }
}

export function verifiedId(value) {
  if (typeof value !== 'string' || !idPattern.test(value)) throw new InputError('Invalid record ID.');
  return value;
}

export function quote(catalogProducts, settings, input) {
  if (!Array.isArray(input.lines) || input.lines.length > 100) throw new InputError('Use up to 100 different items in your bag.');
  const products = new Map(catalogProducts.map((item) => [item.id, item]));
  const changes = [];
  const lines = [];
  const seen = new Set();
  for (const line of input.lines) {
    if (!line || !Number.isInteger(line.quantity) || line.quantity < 1 || line.quantity > 99) throw new InputError('Each item quantity must be between 1 and 99.');
    const key = verifiedId(line.id) + '/' + (line.variant ? verifiedId(line.variant) : '');
    if (seen.has(key)) throw new InputError('Combine quantities for matching items.');
    seen.add(key);
    const item = products.get(line.id);
    const variant = item?.variants.find((entry) => entry.id === line.variant);
    const label = typeof line.name === 'string' ? line.name.slice(0, 100) : 'An item';
    if (!item?.available || (item.variants.length ? !variant?.available : Boolean(line.variant))) {
      changes.push(label + ' is no longer available and was removed.');
      continue;
    }
    if (line.price !== item.price) changes.push(item.name + ' now costs ' + money(item.price) + '.');
    lines.push({ id: item.id, variant: variant?.id ?? '', option: variant?.label ?? '', quantity: line.quantity, name: item.name, price: item.price, photo: item.photos[0] ?? '', sample: Boolean(item.sample) });
  }
  const subtotal = lines.reduce((sum, line) => sum + line.price * line.quantity, 0);
  const summary = lines.length ? [
    'Hi Shanta’s Fashionable Finds! I’d like to order:',
    ...lines.map((line) => line.quantity + ' × ' + line.name + (line.option ? ' (' + line.option + ')' : '') + ' — ' + money(line.quantity * line.price)),
    '',
    'Merchandise subtotal: ' + money(subtotal),
    'Please confirm availability, payment, and delivery or pickup.'
  ].join('\n') : '';
  const whatsappUrl = summary && settings.checkout_enabled && !settings.show_samples && settings.fulfillment && phonePattern.test(settings.whatsapp)
    ? 'https://wa.me/' + settings.whatsapp + '?text=' + encodeURIComponent(summary) : '';
  return { lines, changes, subtotal, summary, whatsappUrl };
}
