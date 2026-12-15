import { NextResponse } from 'next/server';
import { createClient as createAdminClient } from '@supabase/supabase-js';
import { createClient } from '@/lib/supabase/server';
import { getSupabasePublicConfig } from '@/lib/supabase/config';

export const dynamic = 'force-dynamic';

export async function POST(request: Request) {
  try {
    const supabase = await createClient();
    if (!supabase) {
      return NextResponse.json(
        { error: 'Authentication service is not configured.' },
        { status: 503 },
      );
    }

    const {
      data: { user },
      error: userError,
    } = await supabase.auth.getUser();

    if (userError || !user) {
      return NextResponse.json(
        { error: 'Please sign in before requesting account deletion.' },
        { status: 401 },
      );
    }

    let reason = '';
    try {
      const body = (await request.json()) as { reason?: unknown; confirmEmail?: unknown };
      if (typeof body.reason === 'string') {
        reason = body.reason.trim().slice(0, 500);
      }
      if (
        typeof body.confirmEmail === 'string' &&
        body.confirmEmail.trim() &&
        user.email &&
        body.confirmEmail.trim().toLowerCase() !== user.email.toLowerCase()
      ) {
        return NextResponse.json(
          { error: 'The confirmation email does not match your signed-in account.' },
          { status: 400 },
        );
      }
    } catch {
      // Optional JSON body
    }

    // 1. Delete uploaded storage files under animal-photos/{user.id}/
    try {
      const { data: files } = await supabase.storage.from('animal-photos').list(user.id, { limit: 100 });
      if (files && files.length > 0) {
        const paths = files.map((file) => `${user.id}/${file.name}`);
        await supabase.storage.from('animal-photos').remove(paths);
      }
    } catch {
      // Continue deletion even if storage bucket is empty or unconfigured
    }

    // Service-role admin client when configured. Used both to log the
    // deletion tombstone in the fallback purge path and to permanently
    // remove the auth.users record so the outcome is deterministic.
    const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
    const publicConfig = getSupabasePublicConfig();
    const admin =
      serviceRoleKey && publicConfig
        ? createAdminClient(publicConfig.url, serviceRoleKey, {
            auth: { autoRefreshToken: false, persistSession: false },
          })
        : null;

    // 2. Purge application data via SECURITY DEFINER RPC (if migration 0017+ is applied)
    const { error: rpcError } = await supabase.rpc('delete_my_account_data', {
      p_reason: reason || null,
    });

    if (rpcError) {
      // Graceful fallback if migration 0017 has not been run in Supabase yet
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
        supabase.from('dashboard_entitlements').delete().eq('owner_id', user.id),
        supabase.from('profiles').delete().eq('id', user.id),
      ]);

      // The RPC normally writes this tombstone; in the fallback path write it
      // via the admin client (when configured) so re-entry after deletion is
      // recognised consistently by the login flow.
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

    // 3. Permanently remove auth.users record if SUPABASE_SERVICE_ROLE_KEY is configured.
    //    When it is not, the auth record survives as a tombstoned shell whose
    //    data is already purged; the login flow restores it to a fresh
    //    workspace on the user's next sign-in (see /api/auth/login).
    let authDeleted = false;

    if (admin) {
      const { error: deleteAuthError } = await admin.auth.admin.deleteUser(user.id);
      if (!deleteAuthError) {
        authDeleted = true;
        await admin
          .from('account_deletion_requests')
          .update({ status: 'completed', completed_at: new Date().toISOString() })
          .eq('email', user.email ?? '')
          .eq('status', 'data_purged');
      }
    }

    await supabase.auth.signOut().catch(() => {});

    return NextResponse.json({
      ok: true,
      authDeleted,
      message: authDeleted
        ? 'Your Olerai Ranchly account and associated workspace data have been permanently deleted. You may register again with the same email address at any time to start fresh.'
        : 'All your Olerai Ranchly workspace data has been purged and your account deletion request has been logged. You have been signed out — you can sign in again at any time to return to a fresh workspace.',
    });
  } catch {
    return NextResponse.json(
      { error: 'Unable to complete account deletion right now. Please try again or contact privacy@olerairanchly.co.ke.' },
      { status: 500 },
    );
  }
}
