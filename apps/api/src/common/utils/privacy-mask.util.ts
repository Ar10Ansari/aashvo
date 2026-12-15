/**
 * Privacy masking helpers for public-facing property, visit, and inquiry responses.
 */

const EXACT_UNIT_SEGMENT_RE =
  /\b(?:flat|apt|apartment|house|h\.?\s*no\.?|plot|door|unit|room|floor|villa|bungalow|tower|wing)\b\s*[#:.-]*[A-Za-z0-9/-]+(?:\s*[,;-]\s*|\s+)?/gi;
const LEADING_NUMBER_BLOCK_RE = /^(?:#?\d+(?:[/-]\d+[A-Za-z]?)?)\s*[,-]?\s+(?!ft\b|m\b|km\b)/i;

/**
 * Masks exact street/flat numbers in public property addresses while preserving
 * area, block, and landmark context (e.g. "Near Galleria Market", "DLF Phase 2").
 */
export function maskPublicAddress(
  addressShort: string | null | undefined,
  locality: string,
  city: string,
): string {
  const fallback = `${locality}, ${city}`;
  if (!addressShort) {
    return fallback;
  }

  const trimmed = addressShort.trim();
  if (!trimmed) {
    return fallback;
  }

  const lower = trimmed.toLowerCase();
  if (
    lower.startsWith('near ') ||
    lower.startsWith('opp') ||
    lower.startsWith('beside ') ||
    lower.startsWith('behind ') ||
    lower.startsWith('sector ')
  ) {
    return trimmed.replace(EXACT_UNIT_SEGMENT_RE, '').replace(/[,;\s-]+$/g, '').trim() || fallback;
  }

  const stripped = trimmed
    .replace(EXACT_UNIT_SEGMENT_RE, '')
    .replace(LEADING_NUMBER_BLOCK_RE, '')
    .replace(/^[,\s-]+|[,\s-]+$/g, '')
    .trim();

  if (stripped.length >= 4 && !/^\d+$/.test(stripped)) {
    return stripped;
  }

  return fallback;
}

/**
 * Masks Indian/international phone numbers for unaccepted inquiries and unconfirmed visits.
 */
export function maskPhoneNumber(phone: string | null | undefined): string {
  if (!phone) {
    return '***';
  }
  const digits = phone.replace(/\D/g, '');
  if (digits.length <= 4) {
    return '****';
  }
  const last4 = digits.slice(-4);
  return `${phone.startsWith('+') ? '+' : ''}******${last4}`;
}

/**
 * Masks email addresses until an inquiry is accepted or viewed by its sender.
 */
export function maskEmailAddress(email: string | null | undefined): string {
  if (!email || !email.includes('@')) {
    return '***';
  }
  const [localPart, domain] = email.split('@');
  if (!localPart || !domain) {
    return '***';
  }
  const visiblePrefix = localPart.slice(0, Math.min(2, localPart.length));
  return `${visiblePrefix}***@${domain}`;
}
