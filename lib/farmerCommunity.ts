import { createClient } from '@/lib/supabase/client';

export type ForumTopic =
  | 'Animal Health'
  | 'Dairy & Milk'
  | 'Feeds & Nutrition'
  | 'Goats & Sheep'
  | 'Breeding & AI'
  | 'Farm Business';

export const FORUM_TOPICS: ForumTopic[] = [
  'Animal Health',
  'Dairy & Milk',
  'Feeds & Nutrition',
  'Goats & Sheep',
  'Breeding & AI',
  'Farm Business',
];

export type CommunityEventCategory =
  | 'Trade Fair'
  | 'Vet Camp'
  | 'Workshop'
  | 'Livestock Auction';

export const EVENT_CATEGORIES: CommunityEventCategory[] = [
  'Trade Fair',
  'Vet Camp',
  'Workshop',
  'Livestock Auction',
];

export type LearningCategory =
  | 'Herd Health'
  | 'Dairy Yield'
  | 'Feeds & Fodder'
  | 'Small Ruminants'
  | 'Biosecurity';

export const LEARNING_CATEGORIES: LearningCategory[] = [
  'Herd Health',
  'Dairy Yield',
  'Feeds & Fodder',
  'Small Ruminants',
  'Biosecurity',
];

export type ForumReply = {
  id: string;
  postId: string;
  authorId: string;
  author: string;
  authorEmail: string;
  authorRole: string;
  county: string;
  isVerifiedVet: boolean;
  createdAtIso: string;
  body: string;
  upvotes: number;
};

export type ForumPost = {
  id: string;
  authorId: string;
  title: string;
  body: string;
  topic: ForumTopic;
  speciesTag: string;
  author: string;
  authorEmail: string;
  authorRole: string;
  county: string;
  createdAtIso: string;
  createdAtMs: number;
  upvotes: number;
  hasVetReply: boolean;
  replies: ForumReply[];
};

export type CommunityEventAgendaItem = {
  time: string;
  item: string;
};

export type CommunityEvent = {
  id: string;
  createdBy: string;
  createdByEmail: string;
  title: string;
  category: CommunityEventCategory;
  organizer: string;
  venue: string;
  county: string;
  eventDate: string; // YYYY-MM-DD
  endDate?: string; // optional YYYY-MM-DD
  startTime: string; // HH:mm
  endTime: string; // HH:mm
  spotsTotal: number | null;
  spotsUsed: number;
  isOpenCapacity: boolean;
  entryFeeLabel: string;
  summary: string;
  highlights: string[];
  agenda: CommunityEventAgendaItem[];
  whatToBring: string[];
  createdAtIso: string;
};

export type LearningGuide = {
  id: string;
  createdBy: string;
  createdByEmail: string;
  title: string;
  category: LearningCategory;
  format: 'Playbook' | 'Checklist' | 'Seasonal Guide';
  difficulty: 'Beginner' | 'Intermediate' | 'Field Guide';
  readMinutes: number;
  species: string;
  author: string;
  summary: string;
  keyTakeaways: string[];
  checklist: string[];
  safetyNote: string;
  createdAtIso: string;
};

export type FarmerGroup = {
  id: string;
  createdBy: string;
  createdByEmail: string;
  name: string;
  county: string;
  focus: string;
  membersCount: number;
  description: string;
  mentorName: string;
  createdAtIso: string;
};

export type EventAlertPreferences = {
  enabled: boolean;
  categories: CommunityEventCategory[];
};

export type FarmerCommunityData = {
  posts: ForumPost[];
  events: CommunityEvent[];
  guides: LearningGuide[];
  groups: FarmerGroup[];
};

export type FarmerCommunityUserPrefs = {
  upvotedPostIds: string[];
  upvotedReplyIds: string[];
  savedPostIds: string[];
  rsvpedEventIds: string[];
  savedGuideIds: string[];
  completedGuideIds: string[];
  checkedGuideItems: Record<string, string[]>;
  joinedGroupIds: string[];
  eventAlerts: EventAlertPreferences;
};

export const EMPTY_COMMUNITY_DATA: FarmerCommunityData = {
  posts: [],
  events: [],
  guides: [],
  groups: [],
};

export const EMPTY_COMMUNITY_PREFS: FarmerCommunityUserPrefs = {
  upvotedPostIds: [],
  upvotedReplyIds: [],
  savedPostIds: [],
  rsvpedEventIds: [],
  savedGuideIds: [],
  completedGuideIds: [],
  checkedGuideItems: {},
  joinedGroupIds: [],
  eventAlerts: {
    enabled: false,
    categories: ['Trade Fair', 'Vet Camp', 'Workshop', 'Livestock Auction'],
  },
};

export class CommunityDataError extends Error {
  code?: string;
  isMissingSchema: boolean;

  constructor(message: string, code?: string) {
    super(message);
    this.name = 'CommunityDataError';
    this.code = code;
    this.isMissingSchema = code === 'PGRST205' || code === '42P01';
  }
}

type PostRow = {
  id: string;
  author_id: string;
  author_name: string;
  author_email: string;
  author_role: string;
  county: string;
  title: string;
  body: string;
  topic: ForumTopic;
  species_tag: string;
  upvotes: number;
  has_vet_reply: boolean;
  created_at: string;
};

type ReplyRow = {
  id: string;
  post_id: string;
  author_id: string;
  author_name: string;
  author_email: string;
  author_role: string;
  county: string;
  is_verified_vet: boolean;
  body: string;
  upvotes: number;
  created_at: string;
};

type EventRow = {
  id: string;
  created_by: string;
  created_by_email: string;
  title: string;
  category: CommunityEventCategory;
  organizer: string;
  venue: string;
  county: string;
  event_date: string;
  end_date: string | null;
  start_time: string;
  end_time: string;
  spots_total: number | null;
  spots_used: number;
  is_open_capacity: boolean;
  entry_fee_label: string;
  summary: string;
  highlights: string[] | null;
  agenda: unknown;
  what_to_bring: string[] | null;
  created_at: string;
};

type GuideRow = {
  id: string;
  created_by: string;
  created_by_email: string;
  author_name: string;
  title: string;
  category: LearningCategory;
  format: 'Playbook' | 'Checklist' | 'Seasonal Guide';
  difficulty: 'Beginner' | 'Intermediate' | 'Field Guide';
  read_minutes: number;
  species: string;
  summary: string;
  key_takeaways: string[] | null;
  checklist: string[] | null;
  safety_note: string;
  created_at: string;
};

type GroupRow = {
  id: string;
  created_by: string;
  created_by_email: string;
  name: string;
  county: string;
  focus: string;
  mentor_name: string;
  description: string;
  members_count: number;
  created_at: string;
};

type PrefsRow = {
  saved_post_ids: string[] | null;
  saved_guide_ids: string[] | null;
  completed_guide_ids: string[] | null;
  checked_guide_items: Record<string, string[]> | null;
  event_alerts_enabled: boolean;
  event_alert_categories: string[] | null;
};

function requireSupabase() {
  const supabase = createClient();
  if (!supabase) {
    throw new CommunityDataError(
      'Supabase is not configured. Check NEXT_PUBLIC_SUPABASE_URL and key in .env.local.',
      'CONFIG_MISSING',
    );
  }
  return supabase;
}

function mapReplyRow(row: ReplyRow): ForumReply {
  return {
    id: row.id,
    postId: row.post_id,
    authorId: row.author_id,
    author: row.author_name,
    authorEmail: row.author_email,
    authorRole: row.author_role,
    county: row.county,
    isVerifiedVet: Boolean(row.is_verified_vet),
    createdAtIso: row.created_at,
    body: row.body,
    upvotes: Number(row.upvotes) || 0,
  };
}

function mapPostRow(row: PostRow, replies: ForumReply[]): ForumPost {
  const ms = new Date(row.created_at).getTime();
  return {
    id: row.id,
    authorId: row.author_id,
    title: row.title,
    body: row.body,
    topic: row.topic,
    speciesTag: row.species_tag,
    author: row.author_name,
    authorEmail: row.author_email,
    authorRole: row.author_role,
    county: row.county,
    createdAtIso: row.created_at,
    createdAtMs: Number.isFinite(ms) ? ms : 0,
    upvotes: Number(row.upvotes) || 0,
    hasVetReply: Boolean(row.has_vet_reply),
    replies,
  };
}

function parseAgenda(raw: unknown): CommunityEventAgendaItem[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter(
      (item): item is { time?: unknown; item?: unknown } =>
        Boolean(item) && typeof item === 'object',
    )
    .map((entry) => ({
      time: typeof entry.time === 'string' ? entry.time : '',
      item: typeof entry.item === 'string' ? entry.item : '',
    }))
    .filter((entry) => entry.item.length > 0);
}

function mapEventRow(row: EventRow): CommunityEvent {
  return {
    id: row.id,
    createdBy: row.created_by,
    createdByEmail: row.created_by_email,
    title: row.title,
    category: row.category,
    organizer: row.organizer,
    venue: row.venue,
    county: row.county,
    eventDate: row.event_date,
    endDate: row.end_date ?? undefined,
    startTime: row.start_time,
    endTime: row.end_time,
    spotsTotal: row.spots_total,
    spotsUsed: Number(row.spots_used) || 0,
    isOpenCapacity: Boolean(row.is_open_capacity),
    entryFeeLabel: row.entry_fee_label,
    summary: row.summary,
    highlights: Array.isArray(row.highlights) ? row.highlights : [],
    agenda: parseAgenda(row.agenda),
    whatToBring: Array.isArray(row.what_to_bring) ? row.what_to_bring : [],
    createdAtIso: row.created_at,
  };
}

function mapGuideRow(row: GuideRow): LearningGuide {
  return {
    id: row.id,
    createdBy: row.created_by,
    createdByEmail: row.created_by_email,
    title: row.title,
    category: row.category,
    format: row.format,
    difficulty: row.difficulty,
    readMinutes: Number(row.read_minutes) || 5,
    species: row.species,
    author: row.author_name,
    summary: row.summary,
    keyTakeaways: Array.isArray(row.key_takeaways) ? row.key_takeaways : [],
    checklist: Array.isArray(row.checklist) ? row.checklist : [],
    safetyNote: row.safety_note,
    createdAtIso: row.created_at,
  };
}

function mapGroupRow(row: GroupRow): FarmerGroup {
  return {
    id: row.id,
    createdBy: row.created_by,
    createdByEmail: row.created_by_email,
    name: row.name,
    county: row.county,
    focus: row.focus,
    membersCount: Number(row.members_count) || 0,
    description: row.description,
    mentorName: row.mentor_name,
    createdAtIso: row.created_at,
  };
}

function toCommunityError(error: { message?: string; code?: string }, fallback: string): CommunityDataError {
  if (error.code === 'PGRST205' || error.code === '42P01') {
    return new CommunityDataError(
      'Community tables are not created in Supabase yet. Run the SQL migration in your Supabase SQL Editor to activate live sync.',
      error.code,
    );
  }
  return new CommunityDataError(error.message || fallback, error.code);
}

/**
 * Loads all Community & Learning tables plus the authenticated user's engagement preferences.
 */
export async function loadCommunityBundleFromSupabase(): Promise<{
  userId: string | null;
  data: FarmerCommunityData;
  prefs: FarmerCommunityUserPrefs;
}> {
  const supabase = requireSupabase();
  const { data: userRes, error: userErr } = await supabase.auth.getUser();
  if (userErr) {
    throw new CommunityDataError(userErr.message, userErr.code);
  }
  const userId = userRes.user?.id ?? null;

  const [
    postsRes,
    repliesRes,
    eventsRes,
    guidesRes,
    groupsRes,
    postUpvotesRes,
    replyUpvotesRes,
    rsvpsRes,
    membershipsRes,
    prefsRes,
  ] = await Promise.all([
    supabase.from('community_posts').select('*').order('created_at', { ascending: false }),
    supabase.from('community_replies').select('*').order('created_at', { ascending: true }),
    supabase.from('community_events').select('*').order('event_date', { ascending: true }),
    supabase.from('community_learning_guides').select('*').order('created_at', { ascending: false }),
    supabase.from('community_groups').select('*').order('created_at', { ascending: false }),
    supabase.from('community_post_upvotes').select('post_id'),
    supabase.from('community_reply_upvotes').select('reply_id'),
    supabase.from('community_event_rsvps').select('event_id'),
    supabase.from('community_group_members').select('group_id'),
    userId
      ? supabase.from('community_user_preferences').select('*').eq('user_id', userId).maybeSingle()
      : Promise.resolve({ data: null, error: null }),
  ]);

  const firstError =
    postsRes.error ||
    repliesRes.error ||
    eventsRes.error ||
    guidesRes.error ||
    groupsRes.error ||
    postUpvotesRes.error ||
    replyUpvotesRes.error ||
    rsvpsRes.error ||
    membershipsRes.error ||
    prefsRes.error;

  if (firstError) {
    throw toCommunityError(firstError, 'Could not load community data from Supabase.');
  }

  const repliesByPost = new Map<string, ForumReply[]>();
  for (const row of (repliesRes.data ?? []) as ReplyRow[]) {
    const mapped = mapReplyRow(row);
    const list = repliesByPost.get(mapped.postId) ?? [];
    list.push(mapped);
    repliesByPost.set(mapped.postId, list);
  }

  const posts = ((postsRes.data ?? []) as PostRow[]).map((row) =>
    mapPostRow(row, repliesByPost.get(row.id) ?? []),
  );
  const events = ((eventsRes.data ?? []) as EventRow[]).map(mapEventRow);
  const guides = ((guidesRes.data ?? []) as GuideRow[]).map(mapGuideRow);
  const groups = ((groupsRes.data ?? []) as GroupRow[]).map(mapGroupRow);

  const prefRow = (prefsRes.data ?? null) as PrefsRow | null;
  const validCategories = (prefRow?.event_alert_categories ?? EVENT_CATEGORIES).filter(
    (cat): cat is CommunityEventCategory =>
      (EVENT_CATEGORIES as readonly string[]).includes(cat),
  );

  const prefs: FarmerCommunityUserPrefs = {
    upvotedPostIds: (postUpvotesRes.data ?? []).map((r: { post_id: string }) => r.post_id),
    upvotedReplyIds: (replyUpvotesRes.data ?? []).map((r: { reply_id: string }) => r.reply_id),
    savedPostIds: Array.isArray(prefRow?.saved_post_ids) ? prefRow.saved_post_ids : [],
    rsvpedEventIds: (rsvpsRes.data ?? []).map((r: { event_id: string }) => r.event_id),
    savedGuideIds: Array.isArray(prefRow?.saved_guide_ids) ? prefRow.saved_guide_ids : [],
    completedGuideIds: Array.isArray(prefRow?.completed_guide_ids)
      ? prefRow.completed_guide_ids
      : [],
    checkedGuideItems:
      prefRow?.checked_guide_items && typeof prefRow.checked_guide_items === 'object'
        ? prefRow.checked_guide_items
        : {},
    joinedGroupIds: (membershipsRes.data ?? []).map((r: { group_id: string }) => r.group_id),
    eventAlerts: {
      enabled: Boolean(prefRow?.event_alerts_enabled),
      categories: validCategories.length > 0 ? validCategories : [...EVENT_CATEGORIES],
    },
  };

  return {
    userId,
    data: { posts, events, guides, groups },
    prefs,
  };
}

// ----------------------------------------------------------------------------
// FORUM MUTATIONS
// ----------------------------------------------------------------------------

export async function createCommunityPost(input: {
  title: string;
  body: string;
  topic: ForumTopic;
  speciesTag: string;
  authorName: string;
  authorEmail: string;
  authorRole?: string;
  county: string;
}): Promise<ForumPost> {
  const supabase = requireSupabase();
  const { data: created, error } = await supabase
    .from('community_posts')
    .insert({
      title: input.title,
      body: input.body,
      topic: input.topic,
      species_tag: input.speciesTag || 'Livestock',
      author_name: input.authorName,
      author_email: input.authorEmail,
      author_role: input.authorRole ?? 'Farmer Member',
      county: input.county,
    })
    .select('*')
    .single();

  if (error || !created) {
    throw toCommunityError(error ?? {}, 'Could not publish question.');
  }

  const row = created as PostRow;
  // Auto-upvote own post via community_post_upvotes trigger
  const { error: upvoteErr } = await supabase
    .from('community_post_upvotes')
    .insert({ post_id: row.id });

  return mapPostRow(
    { ...row, upvotes: upvoteErr ? row.upvotes : row.upvotes + 1 },
    [],
  );
}

export async function deleteCommunityPost(postId: string): Promise<void> {
  const supabase = requireSupabase();
  const { error } = await supabase.from('community_posts').delete().eq('id', postId);
  if (error) throw toCommunityError(error, 'Could not delete discussion.');
}

export async function createCommunityReply(input: {
  postId: string;
  body: string;
  authorName: string;
  authorEmail: string;
  authorRole?: string;
  county: string;
  isVerifiedVet?: boolean;
}): Promise<ForumReply> {
  const supabase = requireSupabase();
  const { data: created, error } = await supabase
    .from('community_replies')
    .insert({
      post_id: input.postId,
      body: input.body,
      author_name: input.authorName,
      author_email: input.authorEmail,
      author_role: input.authorRole ?? 'Farmer Member',
      county: input.county,
      is_verified_vet: Boolean(input.isVerifiedVet),
    })
    .select('*')
    .single();

  if (error || !created) {
    throw toCommunityError(error ?? {}, 'Could not post answer.');
  }

  const row = created as ReplyRow;
  const { error: upvoteErr } = await supabase
    .from('community_reply_upvotes')
    .insert({ reply_id: row.id });

  return mapReplyRow({ ...row, upvotes: upvoteErr ? row.upvotes : row.upvotes + 1 });
}

export async function deleteCommunityReply(replyId: string): Promise<void> {
  const supabase = requireSupabase();
  const { error } = await supabase.from('community_replies').delete().eq('id', replyId);
  if (error) throw toCommunityError(error, 'Could not delete answer.');
}

export async function toggleCommunityPostUpvote(
  postId: string,
  currentlyUpvoted: boolean,
): Promise<void> {
  const supabase = requireSupabase();
  if (currentlyUpvoted) {
    const { data: userRes } = await supabase.auth.getUser();
    const userId = userRes.user?.id;
    if (!userId) throw new CommunityDataError('Sign in to manage upvotes.');
    const { error } = await supabase
      .from('community_post_upvotes')
      .delete()
      .eq('post_id', postId)
      .eq('user_id', userId);
    if (error) throw toCommunityError(error, 'Could not remove upvote.');
  } else {
    const { error } = await supabase
      .from('community_post_upvotes')
      .insert({ post_id: postId });
    if (error && error.code !== '23505') {
      throw toCommunityError(error, 'Could not save upvote.');
    }
  }
}

export async function toggleCommunityReplyUpvote(
  replyId: string,
  currentlyUpvoted: boolean,
): Promise<void> {
  const supabase = requireSupabase();
  if (currentlyUpvoted) {
    const { data: userRes } = await supabase.auth.getUser();
    const userId = userRes.user?.id;
    if (!userId) throw new CommunityDataError('Sign in to manage upvotes.');
    const { error } = await supabase
      .from('community_reply_upvotes')
      .delete()
      .eq('reply_id', replyId)
      .eq('user_id', userId);
    if (error) throw toCommunityError(error, 'Could not remove upvote.');
  } else {
    const { error } = await supabase
      .from('community_reply_upvotes')
      .insert({ reply_id: replyId });
    if (error && error.code !== '23505') {
      throw toCommunityError(error, 'Could not save upvote.');
    }
  }
}

// ----------------------------------------------------------------------------
// EVENT MUTATIONS
// ----------------------------------------------------------------------------

export async function createCommunityEvent(input: {
  title: string;
  category: CommunityEventCategory;
  organizer: string;
  createdByEmail: string;
  venue: string;
  county: string;
  eventDate: string;
  endDate?: string;
  startTime: string;
  endTime: string;
  spotsTotal: number | null;
  isOpenCapacity: boolean;
  entryFeeLabel: string;
  summary: string;
  highlights: string[];
  agenda: CommunityEventAgendaItem[];
  whatToBring: string[];
}): Promise<CommunityEvent> {
  const supabase = requireSupabase();
  const { data: created, error } = await supabase
    .from('community_events')
    .insert({
      title: input.title,
      category: input.category,
      organizer: input.organizer,
      created_by_email: input.createdByEmail,
      venue: input.venue,
      county: input.county,
      event_date: input.eventDate,
      end_date: input.endDate ?? null,
      start_time: input.startTime,
      end_time: input.endTime,
      spots_total: input.isOpenCapacity ? null : input.spotsTotal,
      is_open_capacity: input.isOpenCapacity,
      entry_fee_label: input.entryFeeLabel,
      summary: input.summary,
      highlights: input.highlights,
      agenda: input.agenda,
      what_to_bring: input.whatToBring,
    })
    .select('*')
    .single();

  if (error || !created) {
    throw toCommunityError(error ?? {}, 'Could not publish event.');
  }

  const row = created as EventRow;
  // Auto-RSVP the organizer
  const { error: rsvpErr } = await supabase
    .from('community_event_rsvps')
    .insert({ event_id: row.id });

  return mapEventRow({ ...row, spots_used: rsvpErr ? row.spots_used : row.spots_used + 1 });
}

export async function deleteCommunityEvent(eventId: string): Promise<void> {
  const supabase = requireSupabase();
  const { error } = await supabase.from('community_events').delete().eq('id', eventId);
  if (error) throw toCommunityError(error, 'Could not delete event.');
}

export async function toggleCommunityEventRsvp(
  eventId: string,
  currentlyRsvped: boolean,
): Promise<void> {
  const supabase = requireSupabase();
  if (currentlyRsvped) {
    const { data: userRes } = await supabase.auth.getUser();
    const userId = userRes.user?.id;
    if (!userId) throw new CommunityDataError('Sign in to manage RSVPs.');
    const { error } = await supabase
      .from('community_event_rsvps')
      .delete()
      .eq('event_id', eventId)
      .eq('user_id', userId);
    if (error) throw toCommunityError(error, 'Could not cancel RSVP.');
  } else {
    const { error } = await supabase
      .from('community_event_rsvps')
      .insert({ event_id: eventId });
    if (error && error.code !== '23505') {
      throw toCommunityError(error, 'Could not confirm RSVP.');
    }
  }
}

// ----------------------------------------------------------------------------
// LEARNING GUIDE MUTATIONS
// ----------------------------------------------------------------------------

export async function createCommunityLearningGuide(input: {
  title: string;
  category: LearningCategory;
  format: 'Playbook' | 'Checklist' | 'Seasonal Guide';
  difficulty: 'Beginner' | 'Intermediate' | 'Field Guide';
  readMinutes: number;
  species: string;
  authorName: string;
  createdByEmail: string;
  summary: string;
  keyTakeaways: string[];
  checklist: string[];
  safetyNote: string;
}): Promise<LearningGuide> {
  const supabase = requireSupabase();
  const { data: created, error } = await supabase
    .from('community_learning_guides')
    .insert({
      title: input.title,
      category: input.category,
      format: input.format,
      difficulty: input.difficulty,
      read_minutes: input.readMinutes,
      species: input.species,
      author_name: input.authorName,
      created_by_email: input.createdByEmail,
      summary: input.summary,
      key_takeaways: input.keyTakeaways,
      checklist: input.checklist,
      safety_note: input.safetyNote,
    })
    .select('*')
    .single();

  if (error || !created) {
    throw toCommunityError(error ?? {}, 'Could not publish learning guide.');
  }

  return mapGuideRow(created as GuideRow);
}

export async function deleteCommunityLearningGuide(guideId: string): Promise<void> {
  const supabase = requireSupabase();
  const { error } = await supabase
    .from('community_learning_guides')
    .delete()
    .eq('id', guideId);
  if (error) throw toCommunityError(error, 'Could not delete learning guide.');
}

// ----------------------------------------------------------------------------
// FARMER GROUP MUTATIONS
// ----------------------------------------------------------------------------

export async function createCommunityGroup(input: {
  name: string;
  county: string;
  focus: string;
  mentorName: string;
  description: string;
  createdByEmail: string;
}): Promise<FarmerGroup> {
  const supabase = requireSupabase();
  const { data: created, error } = await supabase
    .from('community_groups')
    .insert({
      name: input.name,
      county: input.county,
      focus: input.focus,
      mentor_name: input.mentorName,
      description: input.description,
      created_by_email: input.createdByEmail,
    })
    .select('*')
    .single();

  if (error || !created) {
    throw toCommunityError(error ?? {}, 'Could not create farmer group.');
  }

  const row = created as GroupRow;
  // Auto-join creator
  const { error: joinErr } = await supabase
    .from('community_group_members')
    .insert({ group_id: row.id });

  return mapGroupRow({
    ...row,
    members_count: joinErr ? row.members_count : row.members_count + 1,
  });
}

export async function deleteCommunityGroup(groupId: string): Promise<void> {
  const supabase = requireSupabase();
  const { error } = await supabase.from('community_groups').delete().eq('id', groupId);
  if (error) throw toCommunityError(error, 'Could not delete farmer group.');
}

export async function toggleCommunityGroupMembership(
  groupId: string,
  currentlyJoined: boolean,
): Promise<void> {
  const supabase = requireSupabase();
  if (currentlyJoined) {
    const { data: userRes } = await supabase.auth.getUser();
    const userId = userRes.user?.id;
    if (!userId) throw new CommunityDataError('Sign in to manage group membership.');
    const { error } = await supabase
      .from('community_group_members')
      .delete()
      .eq('group_id', groupId)
      .eq('user_id', userId);
    if (error) throw toCommunityError(error, 'Could not leave farmer group.');
  } else {
    const { error } = await supabase
      .from('community_group_members')
      .insert({ group_id: groupId });
    if (error && error.code !== '23505') {
      throw toCommunityError(error, 'Could not join farmer group.');
    }
  }
}

// ----------------------------------------------------------------------------
// PER-USER PREFERENCES MUTATION
// ----------------------------------------------------------------------------

export async function saveCommunityUserPreferences(
  prefs: Pick<
    FarmerCommunityUserPrefs,
    'savedPostIds' | 'savedGuideIds' | 'completedGuideIds' | 'checkedGuideItems' | 'eventAlerts'
  >,
): Promise<void> {
  const supabase = requireSupabase();
  const { data: userRes } = await supabase.auth.getUser();
  const userId = userRes.user?.id;
  if (!userId) throw new CommunityDataError('Sign in to save preferences.');

  const { error } = await supabase.from('community_user_preferences').upsert(
    {
      user_id: userId,
      saved_post_ids: prefs.savedPostIds,
      saved_guide_ids: prefs.savedGuideIds,
      completed_guide_ids: prefs.completedGuideIds,
      checked_guide_items: prefs.checkedGuideItems,
      event_alerts_enabled: prefs.eventAlerts.enabled,
      event_alert_categories: prefs.eventAlerts.categories,
      updated_at: new Date().toISOString(),
    },
    { onConflict: 'user_id' },
  );

  if (error) throw toCommunityError(error, 'Could not save preferences.');
}

// ----------------------------------------------------------------------------
// FORMATTING & CALENDAR HELPERS
// ----------------------------------------------------------------------------

export function formatEventDateRange(startDate: string, endDate?: string): string {
  if (!startDate) return 'Date TBD';
  const parseDate = (iso: string) => {
    const [y, m, d] = iso.split('-').map(Number);
    if (!y || !m || !d) return null;
    return new Date(y, m - 1, d);
  };
  const start = parseDate(startDate);
  if (!start) return startDate;

  const fmtFull = new Intl.DateTimeFormat('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
  if (!endDate || endDate === startDate) {
    return fmtFull.format(start);
  }
  const end = parseDate(endDate);
  if (!end) return fmtFull.format(start);

  if (start.getFullYear() === end.getFullYear() && start.getMonth() === end.getMonth()) {
    const month = new Intl.DateTimeFormat('en-US', { month: 'short' }).format(start);
    return `${month} ${start.getDate()}–${end.getDate()}, ${start.getFullYear()}`;
  }
  return `${fmtFull.format(start)} – ${fmtFull.format(end)}`;
}

export function formatEventTimeWindow(startTime: string, endTime: string): string {
  const format12h = (hhmm: string) => {
    const [hStr, mStr] = hhmm.split(':');
    const h = Number(hStr);
    const m = Number(mStr);
    if (!Number.isFinite(h) || !Number.isFinite(m)) return hhmm;
    const period = h >= 12 ? 'PM' : 'AM';
    const hour12 = h % 12 === 0 ? 12 : h % 12;
    return `${hour12}:${String(m).padStart(2, '0')} ${period}`;
  };
  if (startTime && endTime) return `${format12h(startTime)} – ${format12h(endTime)}`;
  if (startTime) return format12h(startTime);
  return 'All day';
}

export function formatPostedDate(iso: string): string {
  const dt = new Date(iso);
  if (Number.isNaN(dt.getTime())) return 'Recently';
  return new Intl.DateTimeFormat('en-GB', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(dt);
}

function toIcsTimestamp(dateIso: string, hhmm: string): string {
  const cleanDate = dateIso.replace(/[^0-9]/g, '').slice(0, 8) || '20261201';
  const [hStr = '09', mStr = '00'] = (hhmm || '09:00').split(':');
  const h = String(Number(hStr) || 9).padStart(2, '0');
  const m = String(Number(mStr) || 0).padStart(2, '0');
  return `${cleanDate}T${h}${m}00`;
}

export function downloadEventIcs(event: CommunityEvent): void {
  if (typeof window === 'undefined') return;
  const escapeIcs = (value: string) =>
    value
      .replace(/\r\n?/g, '\n')
      .replace(/\\/g, '\\\\')
      .replace(/;/g, '\\;')
      .replace(/,/g, '\\,')
      .replace(/\n/g, '\\n');

  const dtStart = toIcsTimestamp(event.eventDate, event.startTime);
  const dtEnd = toIcsTimestamp(event.endDate || event.eventDate, event.endTime || event.startTime);

  const ics = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//OleraiRanchly//Farmer Community//EN',
    'BEGIN:VEVENT',
    `UID:${event.id}@olerairanchly.local`,
    `DTSTART:${dtStart}`,
    `DTEND:${dtEnd}`,
    `SUMMARY:${escapeIcs(event.title)}`,
    `LOCATION:${escapeIcs(`${event.venue}, ${event.county}`)}`,
    `DESCRIPTION:${escapeIcs(`${event.summary} | Organizer: ${event.organizer} | ${event.entryFeeLabel}`)}`,
    'END:VEVENT',
    'END:VCALENDAR',
  ].join('\r\n');

  const blob = new Blob([ics], { type: 'text/calendar;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `${event.title.toLowerCase().replace(/[^a-z0-9]+/g, '-')}.ics`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
