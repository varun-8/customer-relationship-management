// Turns whatever was typed into a phone field into numbers the dialer and WhatsApp accept. Pure: testable with Node.

const COUNTRY = '91'; // India

/**
 * { valid, intl, dial }
 *  intl: digits with country code (WhatsApp), e.g. 919840556677
 *  dial: what to hand the dialer, e.g. +919840556677
 */
export const parsePhone = (raw) => {
  // a field may hold two numbers ("98405 56677 / 94441 12233"): use the first
  const first = String(raw ?? '')
    .split(/\/|,|;|\||&|\bor\b/i)
    .map((part) => part.trim())
    .find((part) => /\d/.test(part)) || '';
  const explicitIntl = first.startsWith('+') || first.startsWith('00');
  let digits = first.replace(/\D/g, '');
  if (first.startsWith('00')) digits = digits.slice(2);

  if (!digits) return { valid: false, intl: '', dial: '' };

  let intl = '';
  if (explicitIntl) {
    if (digits.length >= 8 && digits.length <= 15) intl = digits;
  } else {
    // trunk prefix: 09840556677 -> 9840556677
    if (digits.length === 11 && digits.startsWith('0')) digits = digits.slice(1);
    // any 10-digit number is local, INCLUDING mobiles that themselves start with 91
    if (digits.length === 10) intl = `${COUNTRY}${digits}`;
    else if (digits.length === 12 && digits.startsWith(COUNTRY)) intl = digits;
  }

  if (intl) return { valid: true, intl, dial: `+${intl}` };
  // short or unusual numbers can still be dialled as typed, but are not WhatsApp numbers
  return { valid: false, intl: '', dial: digits };
};
