/** Reduce any way of typing a phone number to digits. US numbers lose the leading 1. */
export function normalizePhone(raw: string): string | null {
  const digits = raw.replace(/\D/g, '');
  const international = raw.trim().startsWith('+') && !digits.startsWith('1');
  if (international) return digits.length >= 8 && digits.length <= 15 ? `+${digits}` : null;
  const ten = digits.length === 11 && digits.startsWith('1') ? digits.slice(1) : digits;
  return /^[2-9]\d{9}$/.test(ten) ? ten : null;
}

export function formatPhone(phone: string): string {
  return /^\d{10}$/.test(phone)
    ? `(${phone.slice(0, 3)}) ${phone.slice(3, 6)}-${phone.slice(6)}`
    : phone;
}
