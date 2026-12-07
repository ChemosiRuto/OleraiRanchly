export type SupabasePublicConfig = {
  url: string;
  publishableKey: string;
};

export function getSupabasePublicConfig(): SupabasePublicConfig | null {
  const rawUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const rawKey =
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ||
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

  if (!rawUrl || !rawKey) return null;

  const url = rawUrl.trim().replace(/^["']|["']$/g, '');
  const publishableKey = rawKey.trim().replace(/^["']|["']$/g, '');

  if (!url || !publishableKey) return null;

  return { url, publishableKey };
}
