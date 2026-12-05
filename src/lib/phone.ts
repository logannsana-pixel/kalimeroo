/** Accepts Congolese numbers and international numbers with a country code. */
export const isValidCongoPhone = (phone: string): boolean => {
  const raw = phone.trim();
  let digits = raw.replace(/\D/g, "");
  if (raw.startsWith("00")) digits = digits.slice(2);
  const hasPlus = raw.startsWith("+") || raw.startsWith("00");
  if (digits.startsWith("242") && (hasPlus || digits.length > 9)) {
    const national = digits.slice(3);
    return /^0?[0-9]\d{7}$/.test(national);
  }
  if (hasPlus) return /^[1-9]\d{6,14}$/.test(digits);
  return /^0[0-9]\d{7}$/.test(digits) || /^[1-9]\d{7}$/.test(digits);
};

/** Normalizes Congolese numbers to +242 and preserves international country codes. */
export const normalizeCongoPhone = (phone: string): string => {
  const raw = phone.trim();
  let digits = raw.replace(/\D/g, "");
  if (raw.startsWith("00")) digits = digits.slice(2);
  const hasPlus = raw.startsWith("+") || raw.startsWith("00");
  if (hasPlus && !digits.startsWith("242")) return "+" + digits;
  let national = digits.startsWith("242") ? digits.slice(3) : digits;
  if (/^[1-9]\d{7}$/.test(national)) national = "0" + national;
  return "+242" + national;
};
