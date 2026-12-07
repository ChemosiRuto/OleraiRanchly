import type { SupabaseClient } from '@supabase/supabase-js';

export type VerifiedClaimsResult = {
  claims: Record<string, unknown> | null;
  error: unknown;
};

/**
 * Safely validates the active Supabase session claims on the server.
 *
 * `@supabase/auth-js`'s `getClaims()` re-throws non-AuthError failures
 * (such as transient network/JWKS errors or malformed cookies). Wrapping it
 * prevents SSR routes (`/login`, `/portal`, `/dashboard/*`, `/account/*`)
 * from crashing with a 500 Internal Server Error.
 */
export async function getVerifiedClaims(
  supabase: SupabaseClient,
): Promise<VerifiedClaimsResult> {
  try {
    const { data, error } = await supabase.auth.getClaims();
    if (error || !data?.claims) {
      return { claims: null, error: error ?? null };
    }
    return {
      claims: data.claims as Record<string, unknown>,
      error: null,
    };
  } catch (caughtError) {
    return { claims: null, error: caughtError };
  }
}
