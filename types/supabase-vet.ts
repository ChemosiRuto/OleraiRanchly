/**
 * Supabase Veterinary Management TypeScript Definitions
 * Schema: public
 * Tables: profiles, patients, consultations, follow_ups
 */

export type Profile = {
  id: string;
  first_name: string | null;
  last_name: string | null;
  full_name: string | null;
  role: string;
  created_at: string;
  updated_at: string;
};

export type Patient = {
  id: string;
  owner_id: string | null;
  name: string;
  species: string;
  health_status: string;
  needs_care: boolean;
  created_at: string;
  updated_at: string;
};

export type Consultation = {
  id: string;
  patient_id: string | null;
  status: 'scheduled' | 'in_progress' | 'completed' | 'missed' | 'cancelled' | string;
  fee: number;
  scheduled_at: string;
  created_at: string;
  updated_at: string;
};

export type FollowUp = {
  id: string;
  patient_id: string | null;
  due_date: string;
  status: 'pending' | 'completed' | 'cancelled' | string;
  created_at: string;
  updated_at: string;
};

export type MetricCardState<T> = {
  data: T;
  isLoading: boolean;
  error: string | null;
};

export type VetDashboardMetrics = {
  activePatients: MetricCardState<number>;
  todaysConsults: MetricCardState<number>;
  monthEarnings: MetricCardState<number>;
  followUpsDue: MetricCardState<number>;
  refetch: () => Promise<void>;
};
