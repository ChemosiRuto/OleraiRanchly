const HONORIFIC_RE = /^(?:dr|mr|mrs|ms|miss|prof)\.?\s+/i;
const GENERIC_PLACEHOLDERS = new Set([
  'farmer',
  'doctor',
  'member',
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

function normalizeHandle(value: string): string {
  return value.toLowerCase().replace(/[^a-z0-9]/g, '');
}

/**
 * Returns true when a display name candidate is just an auto-generated form
 * of the user's email handle (e.g., `"Dr. Rutocheruyot06"` or `"Rutocheruyot06"`
 * for `rutocheruyot06@gmail.com`), so real account names are never shadowed by it.
 */
export function isEmailDerivedName(
  candidate: string | null | undefined,
  email: string,
): boolean {
  if (typeof candidate !== 'string') return false;
  const cleaned = candidate.trim();
  if (!cleaned) return false;
  if (cleaned.includes('@')) return true;

  const localPart = (email || '').split('@')[0]?.trim() ?? '';
  if (!localPart) return false;

  const withoutTitle = cleaned.replace(HONORIFIC_RE, '').trim();
  const normCandidate = normalizeHandle(withoutTitle);
  const normLocal = normalizeHandle(localPart);
  if (!normCandidate || !normLocal) return false;

  if (normCandidate === normLocal) return true;
  const normLocalNoDigits = normLocal.replace(/\d+$/g, '');
  if (normLocalNoDigits && normCandidate === normLocalNoDigits && /\d/.test(localPart)) {
    return true;
  }

  return false;
}

/**
 * Extracts ONLY the user's first name from prioritized name candidates
 * (e.g. `first_name`, `full_name`, profile name), stripping titles like "Dr."
 * and ignoring generic placeholders or auto-generated email handles.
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
    if (isEmailDerivedName(cleaned, email)) continue;

    const withoutTitle = cleaned.replace(HONORIFIC_RE, '').trim();
    const firstToken = withoutTitle.split(/[\s._-]+/).filter(Boolean)[0] ?? '';
    if (!firstToken) continue;

    const formatted = formatFirstNameToken(firstToken);
    if (formatted && !GENERIC_PLACEHOLDERS.has(formatted.toLowerCase())) {
      return formatted;
    }
  }

  // Only derive from email local part when it clearly has a separated alphabetic first name
  // (e.g. `john.doe@domain.com`), never raw handles with digits like `rutocheruyot06`.
  const localPart = (email || '').split('@')[0]?.trim() ?? '';
  if (localPart && /[._-]/.test(localPart)) {
    const firstSegment = localPart.split(/[._-\s]+/).filter(Boolean)[0] ?? '';
    const alphaOnly = firstSegment.replace(/\d+$/g, '').trim();
    if (alphaOnly.length >= 2 && /^[a-z]+$/i.test(alphaOnly)) {
      const formatted = formatFirstNameToken(alphaOnly);
      if (formatted && !GENERIC_PLACEHOLDERS.has(formatted.toLowerCase())) {
        return formatted;
      }
    }
  }

  return fallback;
}
