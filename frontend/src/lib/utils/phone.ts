/**
 * Indian phone-number helpers shared by every phone field in the app
 * (public Contact form, Cost Estimator lead capture, Leads, Customers,
 * Vendors, Staff). Owner requirement: "+91 should be automatically coming
 * while writing or inputting phone numbers."
 *
 * Canonical stored/display form: "+91 98765 43210" (country code, then the
 * 10-digit national number grouped 5+5), matching the mock data already in
 * the app.
 */
export const PHONE_PREFIX = "+91";
const NATIONAL_LENGTH = 10;

/** Digits of the national (10-digit) part of whatever the user typed/pasted. */
export function nationalDigits(raw: string): string {
  const value = raw.trim();
  let digits: string;
  if (value.startsWith("+")) {
    digits = value.replace(/\D/g, "");
    if (digits.startsWith("91")) digits = digits.slice(2);
  } else {
    digits = value.replace(/\D/g, "");
    // "91XXXXXXXXXX" pasted without a plus, or "0XXXXXXXXXX" trunk-prefixed.
    if (digits.length > NATIONAL_LENGTH && digits.startsWith("91")) digits = digits.slice(2);
    if (digits.length > NATIONAL_LENGTH && digits.startsWith("0")) digits = digits.slice(1);
  }
  return digits.slice(0, NATIONAL_LENGTH);
}

/** Format into "+91 98765 43210". Always returns the prefix (even if empty). */
export function formatIndianPhone(raw: string): string {
  const d = nationalDigits(raw);
  if (d.length <= 5) return d ? `${PHONE_PREFIX} ${d}` : `${PHONE_PREFIX} `;
  return `${PHONE_PREFIX} ${d.slice(0, 5)} ${d.slice(5)}`;
}

/** True when nothing but the country code is present. */
export function isPrefixOnly(raw: string): boolean {
  return nationalDigits(raw).length === 0;
}

/** A complete Indian number: +91 followed by exactly 10 digits. */
export function isValidIndianPhone(raw: string): boolean {
  return nationalDigits(raw).length === NATIONAL_LENGTH;
}
