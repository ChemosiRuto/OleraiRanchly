'use client';

import { useCallback, useEffect, useState } from 'react';
import { createClient } from '@/lib/supabase/client';
import type { VetDashboardMetrics } from '@/types/supabase-vet';

type FallbackMetrics = {
  fallbackActivePatients?: number;
  fallbackTodaysConsults?: number;
  fallbackMonthEarnings?: number;
  fallbackFollowUpsDue?: number;
};

export function useVetMetrics(fallbacks?: FallbackMetrics): VetDashboardMetrics {
  const [activePatients, setActivePatients] = useState({
    data: fallbacks?.fallbackActivePatients ?? 0,
    isLoading: true,
    error: null as string | null,
  });

  const [todaysConsults, setTodaysConsults] = useState({
    data: fallbacks?.fallbackTodaysConsults ?? 0,
    isLoading: true,
    error: null as string | null,
  });

  const [monthEarnings, setMonthEarnings] = useState({
    data: fallbacks?.fallbackMonthEarnings ?? 0,
    isLoading: true,
    error: null as string | null,
  });

  const [followUpsDue, setFollowUpsDue] = useState({
    data: fallbacks?.fallbackFollowUpsDue ?? 0,
    isLoading: true,
    error: null as string | null,
  });

  const fetchMetrics = useCallback(async () => {
    const supabase = createClient();
    if (!supabase) {
      // Supabase is not configured yet in .env.local; keep fallback data with loading set to false
      setActivePatients((prev) => ({ ...prev, isLoading: false }));
      setTodaysConsults((prev) => ({ ...prev, isLoading: false }));
      setMonthEarnings((prev) => ({ ...prev, isLoading: false }));
      setFollowUpsDue((prev) => ({ ...prev, isLoading: false }));
      return;
    }

    const now = new Date();

    // 1. Local day range for today's consultations
    const startOfDay = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 0, 0, 0, 0).toISOString();
    const endOfDay = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 23, 59, 59, 999).toISOString();

    // 2. Active month range for earnings aggregation
    const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1, 0, 0, 0, 0).toISOString();
    const endOfMonth = new Date(now.getFullYear(), now.getMonth() + 1, 0, 23, 59, 59, 999).toISOString();

    // 3. Local date string (YYYY-MM-DD) for due_date
    const localDateStr = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;

    // Query 1: Active Patients (needs_care = true)
    try {
      setActivePatients((prev) => ({ ...prev, isLoading: true, error: null }));
      const { count, error } = await supabase
        .from('patients')
        .select('*', { count: 'exact', head: true })
        .eq('needs_care', true);

      if (error) throw error;
      setActivePatients({ data: count ?? 0, isLoading: false, error: null });
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Failed to query active patients';
      setActivePatients((prev) => ({ ...prev, isLoading: false, error: msg }));
    }

    // Query 2: Consults Today (scheduled_at in today's window)
    try {
      setTodaysConsults((prev) => ({ ...prev, isLoading: true, error: null }));
      const { count, error } = await supabase
        .from('consultations')
        .select('*', { count: 'exact', head: true })
        .gte('scheduled_at', startOfDay)
        .lte('scheduled_at', endOfDay);

      if (error) throw error;
      setTodaysConsults({ data: count ?? 0, isLoading: false, error: null });
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Failed to query consults for today';
      setTodaysConsults((prev) => ({ ...prev, isLoading: false, error: msg }));
    }

    // Query 3: Earnings This Month (status = 'completed' in active month)
    try {
      setMonthEarnings((prev) => ({ ...prev, isLoading: true, error: null }));
      const { data, error } = await supabase
        .from('consultations')
        .select('fee')
        .eq('status', 'completed')
        .gte('scheduled_at', startOfMonth)
        .lte('scheduled_at', endOfMonth);

      if (error) throw error;
      const total = (data || []).reduce((acc, row) => acc + (Number(row.fee) || 0), 0);
      setMonthEarnings({ data: total, isLoading: false, error: null });
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Failed to aggregate month earnings';
      setMonthEarnings((prev) => ({ ...prev, isLoading: false, error: msg }));
    }

    // Query 4: Follow-Ups Due (due_date = CURRENT_DATE and status = 'pending')
    try {
      setFollowUpsDue((prev) => ({ ...prev, isLoading: true, error: null }));
      const { count, error } = await supabase
        .from('follow_ups')
        .select('*', { count: 'exact', head: true })
        .eq('due_date', localDateStr)
        .eq('status', 'pending');

      if (error) throw error;
      setFollowUpsDue({ data: count ?? 0, isLoading: false, error: null });
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Failed to query follow-ups due';
      setFollowUpsDue((prev) => ({ ...prev, isLoading: false, error: msg }));
    }
  }, []);

  useEffect(() => {
    let active = true;
    const timer = setTimeout(() => {
      if (!active) return;
      void fetchMetrics();
    }, 0);

    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [fetchMetrics]);

  return {
    activePatients,
    todaysConsults,
    monthEarnings,
    followUpsDue,
    refetch: fetchMetrics,
  };
}
