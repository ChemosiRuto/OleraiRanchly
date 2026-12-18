import { NextResponse, type NextRequest } from 'next/server';
import { createClient as createAdminClient } from '@supabase/supabase-js';
import { LAST_ROLE_COOKIE } from '@/lib/appMode';
import {
  PRIVATE_NO_STORE_HEADERS,
  checkRateLimit,
  verifySameOrigin,
} from '@/lib/security';
import { createClient } from '@/lib/supabase/server';
import { getSupabasePublicConfig } from '@/lib/supabase/config';

export const dynamic = 'force-dynamic';

function jsonNoStore(body: unknown, status: number) {
  return NextResponse.json(body, {
    status,
    headers: { ...PRIVATE_NO_STORE_HEADERS, Pragma: 'no-cache' },
  });
}

export async function POST(request: NextRequest) {
  try {
    const originCheck = verifySameOrigin(request);
    if (!originCheck.ok) {
      return jsonNoStore({ error: originCheck.reason }, 403);
    }

    const contentType = request.headers.get('content-type')?.toLowerCase() ?? '';
    if (!contentType.includes('application/json')) {
      return jsonNoStore({ error: 'Invalid content type. Expected application/json.' }, 415);
    }

    const supabase = await createClient();
    if (!supabase) {
      return jsonNoStore({ error: 'Authentication service is not configured.' }, 503);
    }

    const {
      data: { user },
      error: userError,
    } = await supabase.auth.getUser();

    if (userError || !user) {
      return jsonNoStore({ error: 'Please sign in before requesting account deletion.' }, 401);
    }

    const rate = checkRateLimit(`delete:user:${user.id}`, 3, 15 * 60 * 1000);
    if (!rate.allowed) {
      return jsonNoStore({ error: 'Too many requests. Please wait before trying again.' }, 429);
    }

    let body: { reason?: unknown; confirmEmail?: unknown };
    try {
      body = (await request.json()) as { reason?: unknown; confirmEmail?: unknown };
    } catch {
      return jsonNoStore({ error: 'Invalid deletion request payload.' }, 400);
    }

    const confirmEmail = typeof body.confirmEmail === 'string' ? body.confirmEmail.trim().toLowerCase() : '';
    const accountEmail = (user.email ?? '').trim().toLowerCase();
    if (!confirmEmail || !accountEmail || confirmEmail !== accountEmail) {
      return jsonNoStore(
        { error: 'Please type your exact account email address to confirm permanent deletion.' },
        400,
      );
    }

    const reason = typeof body.reason === 'string' ? body.reason.trim().slice(0, 500) : '';

    // 1. Delete uploaded storage files under animal-photos/{user.id}/ (paginated)
    try {
      for (let page = 0; page < 20; page += 1) {
        const { data: files } = await supabase.storage
          .from('animal-photos')
          .list(user.id, { limit: 100, offset: page * 100 });
        if (!files || files.length === 0) break;
        const paths = files.map((file) => `${user.id}/${file.name}`);
        await supabase.storage.from('animal-photos').remove(paths);
        if (files.length < 100) break;
      }
    } catch {
      // Continue deletion even if storage bucket is empty or unconfigured
    }

    const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
    const publicConfig = getSupabasePublicConfig();
    const admin =
      serviceRoleKey && publicConfig
        ? createAdminClient(publicConfig.url, serviceRoleKey, {
            auth: { autoRefreshToken: false, persistSession: false },
          })
        : null;

    // 2. Purge application data via SECURITY DEFINER RPC
    const { error: rpcError } = await supabase.rpc('delete_my_account_data', {
      p_reason: reason || null,
    });

    if (rpcError) {
      await Promise.allSettled([
        supabase.from('farmer_expenses').delete().eq('owner_id', user.id),
        supabase.from('farmer_other_incomes').delete().eq('owner_id', user.id),
        supabase.from('farmer_milk_pricing_settings').delete().eq('user_id', user.id),
        supabase.from('milk_records').delete().eq('owner_id', user.id),
        supabase.from('medicine_records').delete().eq('owner_id', user.id),
        supabase.from('animals').delete().eq('owner_id', user.id),
        supabase.from('marketplace_listings').delete().eq('owner_id', user.id),
        supabase.from('farmer_weekly_reports').delete().eq('user_id', user.id),
        supabase.from('farmer_profiles').delete().eq('user_id', user.id),
        supabase.from('farmer_settings').delete().eq('user_id', user.id),
        supabase.from('farmer_presence').delete().eq('user_id', user.id),
        supabase.from('agro_chemist_dashboard_state').delete().eq('owner_id', user.id),
        supabase.from('agro_chemist_profiles').delete().eq('user_id', user.id),
        supabase.from('agro_chemist_settings').delete().eq('user_id', user.id),
        supabase.from('agro_chemist_price_memory').delete().eq('owner_id', user.id),
        supabase.from('agro_chemist_presence').delete().eq('seller_id', user.id),
        supabase.from('veterinarian_profiles').delete().eq('owner_id', user.id),
        supabase.from('patients').delete().eq('owner_id', user.id),
        supabase.from('farmer_expenses').delete().eq('owner_id', user.id),
        supabase.from('farmer_other_incomes').delete().eq('owner_id', user.id),
        supabase.from('farmer_milk_pricing_settings').delete().eq('user_id', user.id),
        supabase.from('community_reply_upvotes').delete().eq('user_id', user.id),
        supabase.from('community_post_upvotes').delete().eq('user_id', user.id),
        supabase.from('community_posts').delete().eq('author_id', user.id),
        supabase.from('community_replies').delete().eq('author_id', user.id),
        supabase.from('community_event_rsvps').delete().eq('user_id', user.id),
        supabase.from('community_events').delete().eq('created_by', user.id),
        supabase.from('community_learning_guides').delete().eq('created_by', user.id),
        supabase.from('community_group_members').delete().eq('user_id', user.id),
        supabase.from('community_groups').delete().eq('created_by', user.id),
        supabase.from('community_user_preferences').delete().eq('user_id', user.id),
        supabase.from('user_blocks').delete().eq('blocker_id', user.id),
        supabase.from('content_reports').delete().eq('reporter_id', user.id),
      ]);

      if (admin && user.email) {
        await admin.from('account_deletion_requests').insert({
          user_id: user.id,
          email: user.email,
          reason: reason || null,
          source: 'in_app',
          status: 'data_purged',
        });
      }
    }

    // 3. Sign out active session before deleting auth.users record
    await supabase.auth.signOut({ scope: 'global' }).catch(() => {});

    let authDeleted = false;
    if (admin) {
      const { error: deleteAuthError } = await admin.auth.admin.deleteUser(user.id);
      if (deleteAuthError) {
        return jsonNoStore(
          {
            error:
              'Your workspace data was purged, but final account removal could not be completed. Please retry or contact privacy@olerairanchly.co.ke.',
          },
          500,
        );
      }
      authDeleted = true;
      await admin
        .from('account_deletion_requests')
        .update({ status: 'completed', completed_at: new Date().toISOString() })
        .eq('email', user.email ?? '')
        .eq('status', 'data_purged');
    }

    const response = jsonNoStore(
      {
        ok: true,
        authDeleted,
        message: authDeleted
          ? 'Your OleraiRanchly account and associated workspace data have been permanently deleted.'
          : 'All your OleraiRanchly workspace data has been permanently purged and your account deletion request has been logged for final removal.',
      },
      200,
    );

    // Explicitly expire all Supabase auth cookies and last-role cookie
    for (const existing of request.cookies.getAll()) {
      if (existing.name.startsWith('sb-') && existing.name.includes('auth-token')) {
        response.cookies.set(existing.name, '', {
          path: '/',
          maxAge: 0,
          sameSite: 'lax',
          secure: process.env.NODE_ENV === 'production',
        });
      }
    }
    response.cookies.delete(LAST_ROLE_COOKIE);

    return response;
  } catch {
    return jsonNoStore(
      {
        error:
          'Unable to complete account deletion right now. Please try again or contact privacy@olerairanchly.co.ke.',
      },
      500,
    );
  }
}
