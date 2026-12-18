import { createClient } from '@/lib/supabase/client';

export type UgcTargetType =
  | 'forum_post'
  | 'forum_reply'
  | 'marketplace_listing'
  | 'community_event'
  | 'community_guide'
  | 'community_group'
  | 'user';

export const UGC_REPORT_REASONS = [
  'Spam or scam',
  'Counterfeit or illegal veterinary drugs',
  'Harassment or hate speech',
  'Misleading or fake listing',
  'Inappropriate or unsafe content',
  'Other policy violation',
] as const;

const LOCAL_BLOCKS_KEY = 'olerai_user_blocks_v1';

function readLocalBlocks(): string[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(LOCAL_BLOCKS_KEY);
    const parsed = raw ? (JSON.parse(raw) as unknown) : [];
    return Array.isArray(parsed) ? parsed.filter((v): v is string => typeof v === 'string') : [];
  } catch {
    return [];
  }
}

function writeLocalBlocks(values: string[]): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(LOCAL_BLOCKS_KEY, JSON.stringify(Array.from(new Set(values))));
  } catch {
    // Ignore storage errors
  }
}

export async function loadBlockedIdentifiers(): Promise<string[]> {
  const local = readLocalBlocks();
  const supabase = createClient();
  if (!supabase) return local;

  try {
    const { data, error } = await supabase
      .from('user_blocks')
      .select('blocked_identifier');
    if (error || !data) return local;
    const merged = Array.from(
      new Set([
        ...local,
        ...data.map((row) => String(row.blocked_identifier ?? '').trim().toLowerCase()).filter(Boolean),
      ]),
    );
    writeLocalBlocks(merged);
    return merged;
  } catch {
    return local;
  }
}

export async function submitContentReport(input: {
  targetType: UgcTargetType;
  targetId: string;
  reportedUserIdentifier?: string;
  reason: string;
  details?: string;
}): Promise<{ ok: boolean; persistedRemote: boolean }> {
  const supabase = createClient();
  if (!supabase) return { ok: true, persistedRemote: false };

  try {
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) return { ok: false, persistedRemote: false };

    const { error } = await supabase.from('content_reports').insert({
      reporter_id: user.id,
      target_type: input.targetType,
      target_id: input.targetId,
      reported_user_identifier: input.reportedUserIdentifier?.trim().slice(0, 200) || null,
      reason: input.reason.trim().slice(0, 120),
      details: input.details?.trim().slice(0, 1000) || null,
    });

    return { ok: !error, persistedRemote: !error };
  } catch {
    return { ok: false, persistedRemote: false };
  }
}

export async function blockUserIdentifier(
  identifier: string,
  label?: string,
): Promise<string[]> {
  const clean = identifier.trim().toLowerCase();
  if (!clean) return readLocalBlocks();

  const nextLocal = Array.from(new Set([...readLocalBlocks(), clean]));
  writeLocalBlocks(nextLocal);

  const supabase = createClient();
  if (supabase) {
    try {
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (user) {
        await supabase.from('user_blocks').upsert(
          {
            blocker_id: user.id,
            blocked_identifier: clean,
            blocked_label: label?.trim().slice(0, 120) || null,
          },
          { onConflict: 'blocker_id,blocked_identifier' },
        );
      }
    } catch {
      // Local block still protects the user immediately
    }
  }

  return nextLocal;
}
