// Order rules shared by the server, the shop pages and the GitHub Pages copy.
const idPattern = /^[a-zA-Z0-9-]{1,64}$/;
const format = new Intl.NumberFormat('en-JM', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const wholeFormat = new Intl.NumberFormat('en-JM', { maximumFractionDigits: 0 });
export const money = (cents) => 'JMD $' + (cents % 100 === 0 ? wholeFormat : format).format(cents / 100);

export const parishes = ['Clarendon', 'Hanover', 'Kingston', 'Manchester', 'Portland', 'St. Andrew', 'St. Ann',
  'St. Catherine', 'St. Elizabeth', 'St. James', 'St. Mary', 'St. Thomas', 'Trelawny', 'Westmoreland'];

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

// Returns the digits WhatsApp links need, or '' when the number is not complete.
export function whatsappNumber(value) {
  const text = String(value ?? '').trim();
  if (!/^[+\d\s().-]*$/.test(text)) return '';
  const digits = text.replace(/\D/g, '').replace(/^(?:00|011)/, '');
  if (/^(?:876|658)[2-9]\d{6}$/.test(digits)) return '1' + digits;
  if (digits.startsWith('1')) return /^1[2-9]\d{2}[2-9]\d{6}$/.test(digits) ? digits : '';
  return /^(?:\+|00|011)/.test(text) && /^[2-9]\d{7,14}$/.test(digits) ? digits : '';
}

export function showNumber(digits) {
  const local = /^1(\d{3})(\d{3})(\d{4})$/.exec(digits);
  return local ? `+1 ${local[1]}-${local[2]}-${local[3]}` : digits ? '+' + digits : '';
}

export const chatLink = (number, text = '') => 'https://wa.me/' + number + (text ? '?text=' + encodeURIComponent(text) : '');

// Checks a bag against the catalog. Products carry variants (or one unnamed choice), each with a price,
// buyable, and limit: how many are left, or null when the item is not counted.
export function checkBag(products, input) {
  if (!Array.isArray(input?.lines) || input.lines.length > 100) throw new InputError('Use up to 100 different items in your bag.');
  const byId = new Map(products.map((item) => [item.id, item]));
  const lines = [];
  const removed = [];
  const seen = new Set();
  for (const line of input.lines) {
    if (!line || !Number.isInteger(line.quantity) || line.quantity < 1 || line.quantity > 99) throw new InputError('Each item quantity must be between 1 and 99.');
    const key = verifiedId(line.id) + '/' + (line.variant ? verifiedId(line.variant) : '');
    if (seen.has(key)) throw new InputError('Combine quantities for matching items.');
    seen.add(key);
    const item = byId.get(line.id);
    const variant = item?.variants.find((entry) => entry.id === line.variant);
    const choice = !item ? null : item.variants.length ? variant : line.variant ? null : item;
    if (!choice?.buyable) {
      removed.push({ name: String(line.name ?? 'An item').slice(0, 100), option: String(line.option ?? '').slice(0, 72) });
      continue;
    }
    const quantity = choice.limit === null ? line.quantity : Math.min(line.quantity, choice.limit);
    const was = {};
    if (line.price !== choice.price && Number.isSafeInteger(line.price)) was.price = line.price;
    if (quantity !== line.quantity) was.quantity = line.quantity;
    lines.push({
      id: item.id, variant: variant?.id ?? '', option: variant?.label ?? '', quantity, name: item.name, price: choice.price,
      photo: item.photos[0] ?? '', sample: Boolean(item.sample), ...(Object.keys(was).length && { was })
    });
  }
  return { lines, removed, subtotal: bagTotal(lines) };
}

export const bagTotal = (lines) => lines.reduce((sum, line) => sum + line.price * line.quantity, 0);

export function orderReference() {
  const letters = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ';
  return 'SF-' + Array.from(crypto.getRandomValues(new Uint8Array(4)), (byte) => letters[byte % 32]).join('');
}

export const orderDate = (now = new Date()) => new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'America/Jamaica' }).format(now);

// Typed text becomes one plain line, so a note cannot look like another order line or heading.
export const plainLine = (value, max = 300) => String(value ?? '').replace(/[*~`]/g, '').replace(/[\s\u0000-\u001f\u007f-\u009f\u2028\u2029]+/g, ' ').trim().slice(0, max);

export function orderMessage({ lines, details, reference, date }) {
  const text = [
    'Hi Shanta’s Fashionable Finds! I’d like to place an order.', '',
    ...(lines.some((line) => line.sample) ? ['*Test order: these are sample products*', ''] : []), `*Order ${reference}* · ${date}`, '',
    ...lines.flatMap((line, index) => [
      `${index + 1}. ${plainLine(line.name)}${line.option ? ` (${plainLine(line.option)})` : ''}`,
      `   ${line.quantity} × ${money(line.price)} = ${money(line.price * line.quantity)}`
    ]), '',
    `*Subtotal: ${money(bagTotal(lines))}*`
  ];
  if (details.method === 'delivery') text.push('Delivery fee: please confirm');
  text.push('', `*Name:* ${plainLine(details.name, 80)}`);
  if (details.method === 'delivery') text.push(`*Delivery to:* ${plainLine(details.area, 120)}, ${plainLine(details.parish, 40)}`);
  else text.push('Pickup: please confirm the time and place');
  if (plainLine(details.note)) text.push(`*Note:* ${plainLine(details.note)}`);
  text.push('', `Please confirm stock, payment and ${details.method}. Thank you!`);
  return text.join('\n');
}
