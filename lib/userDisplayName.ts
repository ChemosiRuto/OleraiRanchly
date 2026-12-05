const HONORIFIC_RE = /^(?:dr|mr|mrs|ms|miss|prof)\.?\s+/i;
const GENERIC_PLACEHOLDERS = new Set([
  'farmer',
  'veterinarian',
  'veterinary officer',
  'agro-chemist',
  'agro chemist',
  'your agro-chemist shop',
  'agro-vet',
  'agro vet',
  'your agro-vet shop',
]);

function formatFirstNameToken(token: string): string {
  const trimmed = token.trim();
  if (!trimmed) return '';
  if (trimmed === trimmed.toUpperCase() && trimmed.length > 1) {
    return trimmed.charAt(0).toUpperCase() + trimmed.slice(1).toLowerCase();
  }
  return trimmed.charAt(0).toUpperCase() + trimmed.slice(1);
}

/**
 * Extracts ONLY the user's first name from prioritized name candidates
 * (e.g. `first_name`, `full_name`, profile name), stripping titles like "Dr."
 * and falling back cleanly to the first alphabetic token of their email local part.
 */
export function extractFirstName(
  candidates: ReadonlyArray<string | null | undefined>,
  email: string,
  fallback = 'Member',
): string {
  for (const raw of candidates) {
    if (typeof raw !== 'string') continue;
    const cleaned = raw.trim();
    if (!cleaned || cleaned.includes('@')) continue;
    if (GENERIC_PLACEHOLDERS.has(cleaned.toLowerCase())) continue;

    const withoutTitle = cleaned.replace(HONORIFIC_RE, '').trim();
    const firstToken = withoutTitle.split(/[\s._-]+/).filter(Boolean)[0] ?? '';
    if (!firstToken) continue;

    const formatted = formatFirstNameToken(firstToken);
    if (formatted) return formatted;
  }

  // Fallback to first clean alphabetic token from email local part
  const localPart = (email || '').split('@')[0]?.trim() ?? '';
  if (localPart) {
    const firstSegment = localPart.split(/[._-\s]+/).filter(Boolean)[0] ?? '';
    const alphaOnly = firstSegment.replace(/\d+$/g, '').trim() || firstSegment;
    const formatted = formatFirstNameToken(alphaOnly);
    if (formatted && !GENERIC_PLACEHOLDERS.has(formatted.toLowerCase())) {
      return formatted;
    }
  }

  return fallback;
}
