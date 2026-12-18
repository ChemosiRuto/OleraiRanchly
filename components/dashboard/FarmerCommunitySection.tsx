'use client';

import { type FormEvent, useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Award,
  Ban,
  Bell,
  BellRing,
  Bookmark,
  BookOpen,
  CalendarDays,
  CalendarPlus,
  Check,
  CheckCircle2,
  CircleHelp,
  Clock,
  Filter,
  Flag,
  Flame,
  GraduationCap,
  MapPin,
  MessageCircle,
  MessageSquareText,
  Plus,
  RefreshCw,
  Search,
  Send,
  ShieldCheck,
  Sparkles,
  Stethoscope,
  ThumbsUp,
  Ticket,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import {
  type CommunityEvent,
  type CommunityEventCategory,
  CommunityDataError,
  EMPTY_COMMUNITY_DATA,
  EMPTY_COMMUNITY_PREFS,
  EVENT_CATEGORIES,
  FORUM_TOPICS,
  type FarmerCommunityData,
  type FarmerCommunityUserPrefs,
  type ForumPost,
  type ForumTopic,
  LEARNING_CATEGORIES,
  type LearningCategory,
  type LearningGuide,
  createCommunityEvent,
  createCommunityGroup,
  createCommunityLearningGuide,
  createCommunityPost,
  createCommunityReply,
  deleteCommunityEvent,
  deleteCommunityGroup,
  deleteCommunityLearningGuide,
  deleteCommunityPost,
  deleteCommunityReply,
  downloadEventIcs,
  formatEventDateRange,
  formatEventTimeWindow,
  formatPostedDate,
  loadCommunityBundleFromSupabase,
  saveCommunityUserPreferences,
  toggleCommunityEventRsvp,
  toggleCommunityGroupMembership,
  toggleCommunityPostUpvote,
  toggleCommunityReplyUpvote,
} from '@/lib/farmerCommunity';
import {
  UGC_REPORT_REASONS,
  type UgcTargetType,
  blockUserIdentifier,
  loadBlockedIdentifiers,
  submitContentReport,
} from '@/lib/ugcModeration';

type CommunityTab = 'forum' | 'events' | 'learning' | 'groups';
type ForumSort = 'recent' | 'upvotes' | 'discussed' | 'vet-verified' | 'saved';

type FarmerCommunitySectionProps = {
  email: string;
  farmerName: string;
  farmerLocation: string;
  onNotify: (message: string) => void;
  onOpenVet: () => void;
};

function getInitials(name: string): string {
  return (
    name
      .split(' ')
      .filter(Boolean)
      .slice(0, 2)
      .map((part) => part.charAt(0).toUpperCase())
      .join('') || 'F'
  );
}

const EVENT_CATEGORY_BADGE: Record<CommunityEventCategory, string> = {
  'Trade Fair': 'border-[#60A5FA]/35 bg-[#60A5FA]/15 text-[#93C5FD]',
  'Vet Camp': 'border-[#34D399]/35 bg-[#34D399]/15 text-[#6EE7B7]',
  Workshop: 'border-[#FBBF24]/35 bg-[#FBBF24]/15 text-[#FCD34D]',
  'Livestock Auction': 'border-[#22D3EE]/35 bg-[#22D3EE]/15 text-[#67E8F9]',
};

const TOPIC_BADGE: Record<ForumTopic, string> = {
  'Animal Health': 'border-[#F97362]/35 bg-[#F97362]/15 text-[#FCA5A5]',
  'Dairy & Milk': 'border-[#60A5FA]/35 bg-[#60A5FA]/15 text-[#93C5FD]',
  'Feeds & Nutrition': 'border-[#FBBF24]/35 bg-[#FBBF24]/15 text-[#FCD34D]',
  'Goats & Sheep': 'border-[#34D399]/35 bg-[#34D399]/15 text-[#6EE7B7]',
  'Breeding & AI': 'border-[#22D3EE]/35 bg-[#22D3EE]/15 text-[#67E8F9]',
  'Farm Business': 'border-[#C084FC]/35 bg-[#C084FC]/15 text-[#E9D5FF]',
};

export default function FarmerCommunitySection({
  email,
  farmerName,
  farmerLocation,
  onNotify,
  onOpenVet,
}: FarmerCommunitySectionProps) {
  const normalizedEmail = email.trim().toLowerCase();

  const [currentUserId, setCurrentUserId] = useState<string | null>(null);
  const [data, setData] = useState<FarmerCommunityData>(EMPTY_COMMUNITY_DATA);
  const [prefs, setPrefs] = useState<FarmerCommunityUserPrefs>(EMPTY_COMMUNITY_PREFS);
  const [isLoading, setIsLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [syncError, setSyncError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const fetchCommunity = useCallback(async (showSpinner = false) => {
    if (showSpinner) setIsRefreshing(true);
    try {
      const bundle = await loadCommunityBundleFromSupabase();
      setCurrentUserId(bundle.userId);
      setData(bundle.data);
      setPrefs(bundle.prefs);
      setSyncError(null);
    } catch (err: unknown) {
      const msg =
        err instanceof CommunityDataError
          ? err.message
          : err instanceof Error
            ? err.message
            : 'Could not load community data from Supabase.';
      setSyncError(msg);
    } finally {
      setIsLoading(false);
      setIsRefreshing(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    const timer = window.setTimeout(() => {
      if (!active) return;
      void fetchCommunity(false);
    }, 0);
    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [fetchCommunity]);

  const [activeTab, setActiveTab] = useState<CommunityTab>('forum');

  // Forum state
  const [forumSearch, setForumSearch] = useState('');
  const [selectedTopic, setSelectedTopic] = useState<'All Topics' | ForumTopic>('All Topics');
  const [forumSort, setForumSort] = useState<ForumSort>('recent');
  const [activePostId, setActivePostId] = useState<string | null>(null);
  const [replyDraft, setReplyDraft] = useState('');
  const [askModalOpen, setAskModalOpen] = useState(false);

  // Ask question form fields
  const [questionTitle, setQuestionTitle] = useState('');
  const [questionTopic, setQuestionTopic] = useState<ForumTopic>('Animal Health');
  const [questionSpecies, setQuestionSpecies] = useState('Dairy Cattle');
  const [questionBody, setQuestionBody] = useState('');

  // Events state
  const [eventSearch, setEventSearch] = useState('');
  const [selectedEventCategory, setSelectedEventCategory] = useState<
    'All Events' | 'My RSVPs' | CommunityEventCategory
  >('All Events');
  const [activeEventId, setActiveEventId] = useState<string | null>(null);
  const [createEventModalOpen, setCreateEventModalOpen] = useState(false);

  // Create event form fields
  const [eventTitle, setEventTitle] = useState('');
  const [eventCategory, setEventCategory] = useState<CommunityEventCategory>('Workshop');
  const [eventOrganizer, setEventOrganizer] = useState('');
  const [eventVenue, setEventVenue] = useState('');
  const [eventCounty, setEventCounty] = useState(farmerLocation || '');
  const [eventDate, setEventDate] = useState('');
  const [eventEndDate, setEventEndDate] = useState('');
  const [eventStartTime, setEventStartTime] = useState('09:00');
  const [eventEndTime, setEventEndTime] = useState('16:00');
  const [eventIsOpenCapacity, setEventIsOpenCapacity] = useState(true);
  const [eventCapacityInput, setEventCapacityInput] = useState('50');
  const [eventEntryFee, setEventEntryFee] = useState('Free Entry');
  const [eventSummary, setEventSummary] = useState('');
  const [eventHighlightsInput, setEventHighlightsInput] = useState('');
  const [eventAgendaInput, setEventAgendaInput] = useState('');
  const [eventBringInput, setEventBringInput] = useState('');

  // Learning state
  const [learningSearch, setLearningSearch] = useState('');
  const [selectedLearningCategory, setSelectedLearningCategory] = useState<
    'All Guides' | 'Saved' | LearningCategory
  >('All Guides');
  const [activeGuideId, setActiveGuideId] = useState<string | null>(null);
  const [createGuideModalOpen, setCreateGuideModalOpen] = useState(false);

  // Create learning guide form fields
  const [guideTitle, setGuideTitle] = useState('');
  const [guideCategory, setGuideCategory] = useState<LearningCategory>('Herd Health');
  const [guideFormat, setGuideFormat] = useState<'Playbook' | 'Checklist' | 'Seasonal Guide'>(
    'Playbook',
  );
  const [guideDifficulty, setGuideDifficulty] = useState<
    'Beginner' | 'Intermediate' | 'Field Guide'
  >('Field Guide');
  const [guideSpecies, setGuideSpecies] = useState('Dairy Cattle');
  const [guideReadMinutes, setGuideReadMinutes] = useState('5');
  const [guideSummary, setGuideSummary] = useState('');
  const [guideTakeawaysInput, setGuideTakeawaysInput] = useState('');
  const [guideChecklistInput, setGuideChecklistInput] = useState('');
  const [guideSafetyNote, setGuideSafetyNote] = useState('');

  // Groups state
  const [groupSearch, setGroupSearch] = useState('');
  const [createGroupModalOpen, setCreateGroupModalOpen] = useState(false);

  // Create group form fields
  const [groupName, setGroupName] = useState('');
  const [groupCounty, setGroupCounty] = useState(farmerLocation || '');
  const [groupFocus, setGroupFocus] = useState('');
  const [groupMentor, setGroupMentor] = useState(farmerName || '');
  const [groupDescription, setGroupDescription] = useState('');

  // Guidelines modal
  const [guidelinesOpen, setGuidelinesOpen] = useState(false);

  // UGC moderation: blocked users & report dialog
  const [blockedUsers, setBlockedUsers] = useState<string[]>([]);
  const [reportTarget, setReportTarget] = useState<{
    targetType: UgcTargetType;
    targetId: string;
    reportedUserIdentifier: string;
    authorName: string;
    preview: string;
  } | null>(null);
  const [reportReason, setReportReason] = useState<string>(UGC_REPORT_REASONS[0]);
  const [reportDetails, setReportDetails] = useState('');
  const [reportSubmitting, setReportSubmitting] = useState(false);

  useEffect(() => {
    let active = true;
    void loadBlockedIdentifiers().then((list) => {
      if (active) setBlockedUsers(list);
    });
    return () => {
      active = false;
    };
  }, []);

  const blockedUserSet = useMemo(
    () => new Set(blockedUsers.map((v) => v.toLowerCase())),
    [blockedUsers],
  );

  const isAuthorBlocked = useCallback(
    (authorId: string, authorEmail: string, authorName: string) => {
      const candidates = [authorEmail, authorId, authorName]
        .map((v) => v.trim().toLowerCase())
        .filter(Boolean);
      return candidates.some((id) => blockedUserSet.has(id));
    },
    [blockedUserSet],
  );

  const handleBlockAuthor = useCallback(
    async (identifier: string, label: string) => {
      const next = await blockUserIdentifier(identifier, label);
      setBlockedUsers(next);
      onNotify(`Blocked ${label || 'user'}. Their posts and replies are now hidden.`);
    },
    [onNotify],
  );

  const handleSubmitReport = async (e: FormEvent) => {
    e.preventDefault();
    if (!reportTarget) return;
    setReportSubmitting(true);
    try {
      const res = await submitContentReport({
        targetType: reportTarget.targetType,
        targetId: reportTarget.targetId,
        reportedUserIdentifier: reportTarget.reportedUserIdentifier,
        reason: reportReason,
        details: reportDetails,
      });
      if (!res.ok) {
        onNotify('Could not submit report right now. Check your connection and try again.');
        return;
      }
      setReportTarget(null);
      setReportDetails('');
      setReportReason(UGC_REPORT_REASONS[0]);
      onNotify('Content reported for moderation review. Thank you for helping keep the community safe.');
    } finally {
      setReportSubmitting(false);
    }
  };

  // Lookup Sets for user prefs
  const upvotedPostSet = useMemo(() => new Set(prefs.upvotedPostIds), [prefs.upvotedPostIds]);
  const upvotedReplySet = useMemo(() => new Set(prefs.upvotedReplyIds), [prefs.upvotedReplyIds]);
  const savedPostSet = useMemo(() => new Set(prefs.savedPostIds), [prefs.savedPostIds]);
  const rsvpedEventSet = useMemo(() => new Set(prefs.rsvpedEventIds), [prefs.rsvpedEventIds]);
  const savedGuideSet = useMemo(() => new Set(prefs.savedGuideIds), [prefs.savedGuideIds]);
  const completedGuideSet = useMemo(
    () => new Set(prefs.completedGuideIds),
    [prefs.completedGuideIds],
  );
  const joinedGroupSet = useMemo(() => new Set(prefs.joinedGroupIds), [prefs.joinedGroupIds]);

  const isOwnedByMe = useCallback(
    (ownerId: string, ownerEmail: string) =>
      Boolean(
        (currentUserId && ownerId === currentUserId) ||
          (normalizedEmail && ownerEmail.trim().toLowerCase() === normalizedEmail),
      ),
    [currentUserId, normalizedEmail],
  );

  // Persist user preferences helper
  const persistPrefs = useCallback(
    async (nextPrefs: FarmerCommunityUserPrefs, previousPrefs: FarmerCommunityUserPrefs) => {
      setPrefs(nextPrefs);
      try {
        await saveCommunityUserPreferences(nextPrefs);
      } catch (err: unknown) {
        setPrefs(previousPrefs);
        onNotify(
          err instanceof Error ? err.message : 'Could not save preferences to Supabase.',
        );
      }
    },
    [onNotify],
  );

  // Derived metrics
  const vetVerifiedPostsCount = useMemo(
    () => data.posts.filter((p) => p.hasVetReply).length,
    [data.posts],
  );
  const rsvpCount = useMemo(
    () => data.events.filter((e) => rsvpedEventSet.has(e.id)).length,
    [data.events, rsvpedEventSet],
  );
  const completedGuidesCount = useMemo(
    () => data.guides.filter((g) => completedGuideSet.has(g.id)).length,
    [data.guides, completedGuideSet],
  );
  const savedGuidesCount = useMemo(
    () => data.guides.filter((g) => savedGuideSet.has(g.id)).length,
    [data.guides, savedGuideSet],
  );
  const joinedGroupsCount = useMemo(
    () => data.groups.filter((g) => joinedGroupSet.has(g.id)).length,
    [data.groups, joinedGroupSet],
  );

  // Filtered Forum Posts
  const filteredPosts = useMemo(() => {
    const query = forumSearch.trim().toLowerCase();
    let list = data.posts.filter((post) => {
      if (
        !isOwnedByMe(post.authorId, post.authorEmail) &&
        isAuthorBlocked(post.authorId, post.authorEmail, post.author)
      ) {
        return false;
      }
      if (selectedTopic !== 'All Topics' && post.topic !== selectedTopic) return false;
      if (forumSort === 'vet-verified' && !post.hasVetReply) return false;
      if (forumSort === 'saved' && !savedPostSet.has(post.id)) return false;
      if (!query) return true;
      return (
        post.title.toLowerCase().includes(query) ||
        post.body.toLowerCase().includes(query) ||
        post.author.toLowerCase().includes(query) ||
        post.topic.toLowerCase().includes(query) ||
        post.speciesTag.toLowerCase().includes(query) ||
        post.county.toLowerCase().includes(query)
      );
    });

    list = [...list].sort((a, b) => {
      if (forumSort === 'upvotes') return b.upvotes - a.upvotes;
      if (forumSort === 'discussed') return b.replies.length - a.replies.length;
      return b.createdAtMs - a.createdAtMs;
    });
    return list;
  }, [data.posts, forumSearch, selectedTopic, forumSort, savedPostSet, isOwnedByMe, isAuthorBlocked]);

  // Filtered Events
  const filteredEvents = useMemo(() => {
    const query = eventSearch.trim().toLowerCase();
    return [...data.events]
      .filter((event) => {
        if (
          !isOwnedByMe(event.createdBy, event.createdByEmail) &&
          isAuthorBlocked(event.createdBy, event.createdByEmail, event.organizer)
        ) {
          return false;
        }
        if (selectedEventCategory === 'My RSVPs' && !rsvpedEventSet.has(event.id)) return false;
        if (
          selectedEventCategory !== 'All Events' &&
          selectedEventCategory !== 'My RSVPs' &&
          event.category !== selectedEventCategory
        ) {
          return false;
        }
        if (!query) return true;
        return (
          event.title.toLowerCase().includes(query) ||
          event.venue.toLowerCase().includes(query) ||
          event.county.toLowerCase().includes(query) ||
          event.organizer.toLowerCase().includes(query) ||
          event.category.toLowerCase().includes(query)
        );
      })
      .sort((a, b) => a.eventDate.localeCompare(b.eventDate));
  }, [data.events, eventSearch, selectedEventCategory, rsvpedEventSet, isOwnedByMe, isAuthorBlocked]);

  // Filtered Guides
  const filteredGuides = useMemo(() => {
    const query = learningSearch.trim().toLowerCase();
    return data.guides.filter((guide) => {
      if (
        !isOwnedByMe(guide.createdBy, guide.createdByEmail) &&
        isAuthorBlocked(guide.createdBy, guide.createdByEmail, '')
      ) {
        return false;
      }
      if (selectedLearningCategory === 'Saved' && !savedGuideSet.has(guide.id)) return false;
      if (
        selectedLearningCategory !== 'All Guides' &&
        selectedLearningCategory !== 'Saved' &&
        guide.category !== selectedLearningCategory
      ) {
        return false;
      }
      if (!query) return true;
      return (
        guide.title.toLowerCase().includes(query) ||
        guide.summary.toLowerCase().includes(query) ||
        guide.species.toLowerCase().includes(query) ||
        guide.category.toLowerCase().includes(query)
      );
    });
  }, [data.guides, learningSearch, selectedLearningCategory, savedGuideSet, isOwnedByMe, isAuthorBlocked]);

  // Filtered Groups
  const filteredGroups = useMemo(() => {
    const query = groupSearch.trim().toLowerCase();
    return data.groups.filter((g) => {
      if (
        !isOwnedByMe(g.createdBy, g.createdByEmail) &&
        isAuthorBlocked(g.createdBy, g.createdByEmail, g.mentorName)
      ) {
        return false;
      }
      if (!query) return true;
      return (
        g.name.toLowerCase().includes(query) ||
        g.county.toLowerCase().includes(query) ||
        g.focus.toLowerCase().includes(query) ||
        g.description.toLowerCase().includes(query)
      );
    });
  }, [data.groups, groupSearch, isOwnedByMe, isAuthorBlocked]);

  const activePost: ForumPost | null = useMemo(
    () => (activePostId ? data.posts.find((p) => p.id === activePostId) ?? null : null),
    [data.posts, activePostId],
  );

  const activeEvent: CommunityEvent | null = useMemo(
    () => (activeEventId ? data.events.find((e) => e.id === activeEventId) ?? null : null),
    [data.events, activeEventId],
  );

  const activeGuide: LearningGuide | null = useMemo(
    () => (activeGuideId ? data.guides.find((g) => g.id === activeGuideId) ?? null : null),
    [data.guides, activeGuideId],
  );

  // =========================================================================
  // HANDLERS — FORUM (SUPABASE)
  // =========================================================================
  const handleTogglePostUpvote = async (postId: string) => {
    const alreadyUpvoted = upvotedPostSet.has(postId);
    const prevData = data;
    const prevPrefs = prefs;

    setPrefs((current) => ({
      ...current,
      upvotedPostIds: alreadyUpvoted
        ? current.upvotedPostIds.filter((id) => id !== postId)
        : [...current.upvotedPostIds, postId],
    }));
    setData((current) => ({
      ...current,
      posts: current.posts.map((post) =>
        post.id === postId
          ? { ...post, upvotes: Math.max(0, post.upvotes + (alreadyUpvoted ? -1 : 1)) }
          : post,
      ),
    }));

    try {
      await toggleCommunityPostUpvote(postId, alreadyUpvoted);
    } catch (err: unknown) {
      setData(prevData);
      setPrefs(prevPrefs);
      onNotify(err instanceof Error ? err.message : 'Could not update upvote.');
    }
  };

  const handleTogglePostBookmark = (postId: string) => {
    const alreadySaved = savedPostSet.has(postId);
    const nextPrefs: FarmerCommunityUserPrefs = {
      ...prefs,
      savedPostIds: alreadySaved
        ? prefs.savedPostIds.filter((id) => id !== postId)
        : [...prefs.savedPostIds, postId],
    };
    void persistPrefs(nextPrefs, prefs);
    onNotify(
      alreadySaved ? 'Discussion removed from bookmarks.' : 'Discussion saved to your bookmarks.',
    );
  };

  const handleToggleReplyUpvote = async (postId: string, replyId: string) => {
    const alreadyUpvoted = upvotedReplySet.has(replyId);
    const prevData = data;
    const prevPrefs = prefs;

    setPrefs((current) => ({
      ...current,
      upvotedReplyIds: alreadyUpvoted
        ? current.upvotedReplyIds.filter((id) => id !== replyId)
        : [...current.upvotedReplyIds, replyId],
    }));
    setData((current) => ({
      ...current,
      posts: current.posts.map((post) => {
        if (post.id !== postId) return post;
        return {
          ...post,
          replies: post.replies.map((reply) =>
            reply.id === replyId
              ? { ...reply, upvotes: Math.max(0, reply.upvotes + (alreadyUpvoted ? -1 : 1)) }
              : reply,
          ),
        };
      }),
    }));

    try {
      await toggleCommunityReplyUpvote(replyId, alreadyUpvoted);
    } catch (err: unknown) {
      setData(prevData);
      setPrefs(prevPrefs);
      onNotify(err instanceof Error ? err.message : 'Could not update answer upvote.');
    }
  };

  const handleCreateQuestion = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const title = questionTitle.trim();
    const body = questionBody.trim();
    if (!title || !body) {
      onNotify('Please enter both a question title and details.');
      return;
    }

    setIsSubmitting(true);
    try {
      const created = await createCommunityPost({
        title,
        body,
        topic: questionTopic,
        speciesTag: questionSpecies.trim() || 'Livestock',
        authorName: farmerName || 'Farmer',
        authorEmail: normalizedEmail,
        county: farmerLocation || 'Location not set',
      });

      setData((current) => ({
        ...current,
        posts: [created, ...current.posts],
      }));
      setPrefs((current) => ({
        ...current,
        upvotedPostIds: [...current.upvotedPostIds, created.id],
      }));

      setQuestionTitle('');
      setQuestionBody('');
      setAskModalOpen(false);
      setActiveTab('forum');
      setSelectedTopic('All Topics');
      setForumSort('recent');
      setSyncError(null);
      onNotify('Question published to Supabase.');
    } catch (err: unknown) {
      onNotify(err instanceof Error ? err.message : 'Could not publish question.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleDeletePost = async (postId: string) => {
    const prevData = data;
    setData((current) => ({
      ...current,
      posts: current.posts.filter((p) => p.id !== postId),
    }));
    if (activePostId === postId) setActivePostId(null);

    try {
      await deleteCommunityPost(postId);
      onNotify('Discussion deleted.');
    } catch (err: unknown) {
      setData(prevData);
      onNotify(err instanceof Error ? err.message : 'Could not delete discussion.');
    }
  };

  const handleSubmitReply = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!activePost) return;
    const body = replyDraft.trim();
    if (!body) return;

    setIsSubmitting(true);
    try {
      const created = await createCommunityReply({
        postId: activePost.id,
        body,
        authorName: farmerName || 'Farmer',
        authorEmail: normalizedEmail,
        county: farmerLocation || 'Location not set',
      });

      setData((current) => ({
        ...current,
        posts: current.posts.map((post) =>
          post.id === activePost.id
            ? { ...post, replies: [...post.replies, created] }
            : post,
        ),
      }));
      setPrefs((current) => ({
        ...current,
        upvotedReplyIds: [...current.upvotedReplyIds, created.id],
      }));

      setReplyDraft('');
      onNotify('Answer saved to Supabase.');
    } catch (err: unknown) {
      onNotify(err instanceof Error ? err.message : 'Could not post answer.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleDeleteReply = async (postId: string, replyId: string) => {
    const prevData = data;
    setData((current) => ({
      ...current,
      posts: current.posts.map((post) =>
        post.id === postId
          ? { ...post, replies: post.replies.filter((r) => r.id !== replyId) }
          : post,
      ),
    }));

    try {
      await deleteCommunityReply(replyId);
      onNotify('Answer deleted.');
    } catch (err: unknown) {
      setData(prevData);
      onNotify(err instanceof Error ? err.message : 'Could not delete answer.');
    }
  };

  // =========================================================================
  // HANDLERS — EVENTS (SUPABASE)
  // =========================================================================
  const handleToggleEventRsvp = async (eventId: string) => {
    const target = data.events.find((e) => e.id === eventId);
    if (!target) return;
    const alreadyRsvped = rsvpedEventSet.has(eventId);

    if (!alreadyRsvped && !target.isOpenCapacity && target.spotsTotal !== null) {
      const remaining = Math.max(0, target.spotsTotal - target.spotsUsed);
      if (remaining <= 0) {
        onNotify(`"${target.title}" is currently full.`);
        return;
      }
    }

    const prevData = data;
    const prevPrefs = prefs;

    setPrefs((current) => ({
      ...current,
      rsvpedEventIds: alreadyRsvped
        ? current.rsvpedEventIds.filter((id) => id !== eventId)
        : [...current.rsvpedEventIds, eventId],
    }));
    setData((current) => ({
      ...current,
      events: current.events.map((evt) =>
        evt.id === eventId
          ? { ...evt, spotsUsed: Math.max(0, evt.spotsUsed + (alreadyRsvped ? -1 : 1)) }
          : evt,
      ),
    }));

    try {
      await toggleCommunityEventRsvp(eventId, alreadyRsvped);
      onNotify(
        alreadyRsvped
          ? `RSVP cancelled for "${target.title}".`
          : `RSVP confirmed for "${target.title}".`,
      );
    } catch (err: unknown) {
      setData(prevData);
      setPrefs(prevPrefs);
      onNotify(err instanceof Error ? err.message : 'Could not update RSVP.');
    }
  };

  const handleToggleEventAlerts = () => {
    const nextEnabled = !prefs.eventAlerts.enabled;
    const nextPrefs: FarmerCommunityUserPrefs = {
      ...prefs,
      eventAlerts: {
        ...prefs.eventAlerts,
        enabled: nextEnabled,
      },
    };
    void persistPrefs(nextPrefs, prefs);
    onNotify(
      nextEnabled
        ? 'Event alerts enabled for your selected categories.'
        : 'Event alerts paused.',
    );
  };

  const handleToggleAlertCategory = (category: CommunityEventCategory) => {
    const exists = prefs.eventAlerts.categories.includes(category);
    const nextCategories = exists
      ? prefs.eventAlerts.categories.filter((c) => c !== category)
      : [...prefs.eventAlerts.categories, category];
    const nextPrefs: FarmerCommunityUserPrefs = {
      ...prefs,
      eventAlerts: {
        ...prefs.eventAlerts,
        categories: nextCategories,
      },
    };
    void persistPrefs(nextPrefs, prefs);
  };

  const handleCreateEvent = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const title = eventTitle.trim();
    const venue = eventVenue.trim();
    if (!title || !venue || !eventDate) {
      onNotify('Please enter the event title, venue, and date.');
      return;
    }

    const parsedCapacity = Math.max(1, Number(eventCapacityInput) || 1);
    const highlights = eventHighlightsInput
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);

    const agenda = eventAgendaInput
      .split('\n')
      .map((line) => line.trim())
      .filter(Boolean)
      .map((line) => {
        const dashIdx = line.indexOf('-');
        if (dashIdx > 0 && dashIdx < 16) {
          return {
            time: line.slice(0, dashIdx).trim(),
            item: line.slice(dashIdx + 1).trim(),
          };
        }
        return { time: formatEventTimeWindow(eventStartTime, ''), item: line };
      });

    const whatToBring = eventBringInput
      .split('\n')
      .map((line) => line.trim())
      .filter(Boolean);

    setIsSubmitting(true);
    try {
      const created = await createCommunityEvent({
        title,
        category: eventCategory,
        organizer: eventOrganizer.trim() || farmerName || 'Community Organizer',
        createdByEmail: normalizedEmail,
        venue,
        county: eventCounty.trim() || farmerLocation || 'Location not set',
        eventDate,
        endDate: eventEndDate && eventEndDate >= eventDate ? eventEndDate : undefined,
        startTime: eventStartTime || '09:00',
        endTime: eventEndTime || '16:00',
        spotsTotal: eventIsOpenCapacity ? null : parsedCapacity,
        isOpenCapacity: eventIsOpenCapacity,
        entryFeeLabel: eventEntryFee.trim() || 'Free Entry',
        summary: eventSummary.trim(),
        highlights,
        agenda,
        whatToBring,
      });

      setData((current) => ({
        ...current,
        events: [created, ...current.events],
      }));
      setPrefs((current) => ({
        ...current,
        rsvpedEventIds: [...current.rsvpedEventIds, created.id],
      }));

      setEventTitle('');
      setEventOrganizer('');
      setEventVenue('');
      setEventDate('');
      setEventEndDate('');
      setEventSummary('');
      setEventHighlightsInput('');
      setEventAgendaInput('');
      setEventBringInput('');
      setCreateEventModalOpen(false);
      setActiveTab('events');
      setSelectedEventCategory('All Events');
      setSyncError(null);
      onNotify(`Event "${title}" published to Supabase.`);
    } catch (err: unknown) {
      onNotify(err instanceof Error ? err.message : 'Could not publish event.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleDeleteEvent = async (eventId: string) => {
    const prevData = data;
    const prevPrefs = prefs;

    setData((current) => ({
      ...current,
      events: current.events.filter((e) => e.id !== eventId),
    }));
    setPrefs((current) => ({
      ...current,
      rsvpedEventIds: current.rsvpedEventIds.filter((id) => id !== eventId),
    }));
    if (activeEventId === eventId) setActiveEventId(null);

    try {
      await deleteCommunityEvent(eventId);
      onNotify('Event deleted.');
    } catch (err: unknown) {
      setData(prevData);
      setPrefs(prevPrefs);
      onNotify(err instanceof Error ? err.message : 'Could not delete event.');
    }
  };

  // =========================================================================
  // HANDLERS — LEARNING GUIDES (SUPABASE)
  // =========================================================================
  const handleCreateGuide = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const title = guideTitle.trim();
    const summary = guideSummary.trim();
    if (!title || !summary) {
      onNotify('Please enter a guide title and summary.');
      return;
    }

    const keyTakeaways = guideTakeawaysInput
      .split('\n')
      .map((s) => s.trim())
      .filter(Boolean);
    const checklist = guideChecklistInput
      .split('\n')
      .map((s) => s.trim())
      .filter(Boolean);

    setIsSubmitting(true);
    try {
      const created = await createCommunityLearningGuide({
        title,
        category: guideCategory,
        format: guideFormat,
        difficulty: guideDifficulty,
        readMinutes: Math.max(1, Number(guideReadMinutes) || 5),
        species: guideSpecies.trim() || 'All Livestock',
        authorName: farmerName || 'Farmer',
        createdByEmail: normalizedEmail,
        summary,
        keyTakeaways,
        checklist,
        safetyNote: guideSafetyNote.trim(),
      });

      setData((current) => ({
        ...current,
        guides: [created, ...current.guides],
      }));

      setGuideTitle('');
      setGuideSummary('');
      setGuideTakeawaysInput('');
      setGuideChecklistInput('');
      setGuideSafetyNote('');
      setCreateGuideModalOpen(false);
      setActiveTab('learning');
      setSelectedLearningCategory('All Guides');
      setSyncError(null);
      onNotify(`Learning guide "${title}" published to Supabase.`);
    } catch (err: unknown) {
      onNotify(err instanceof Error ? err.message : 'Could not publish learning guide.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleDeleteGuide = async (guideId: string) => {
    const prevData = data;
    setData((current) => ({
      ...current,
      guides: current.guides.filter((g) => g.id !== guideId),
    }));
    if (activeGuideId === guideId) setActiveGuideId(null);

    try {
      await deleteCommunityLearningGuide(guideId);
      onNotify('Learning guide deleted.');
    } catch (err: unknown) {
      setData(prevData);
      onNotify(err instanceof Error ? err.message : 'Could not delete learning guide.');
    }
  };

  const handleToggleGuideBookmark = (guideId: string) => {
    const alreadySaved = savedGuideSet.has(guideId);
    const nextPrefs: FarmerCommunityUserPrefs = {
      ...prefs,
      savedGuideIds: alreadySaved
        ? prefs.savedGuideIds.filter((id) => id !== guideId)
        : [...prefs.savedGuideIds, guideId],
    };
    void persistPrefs(nextPrefs, prefs);
    onNotify(alreadySaved ? 'Guide removed from saved items.' : 'Guide saved to your library.');
  };

  const handleToggleGuideComplete = (guideId: string) => {
    const alreadyCompleted = completedGuideSet.has(guideId);
    const nextPrefs: FarmerCommunityUserPrefs = {
      ...prefs,
      completedGuideIds: alreadyCompleted
        ? prefs.completedGuideIds.filter((id) => id !== guideId)
        : [...prefs.completedGuideIds, guideId],
    };
    void persistPrefs(nextPrefs, prefs);
    onNotify(alreadyCompleted ? 'Guide marked as in progress.' : 'Guide marked as completed.');
  };

  const handleToggleChecklistItem = (guideId: string, item: string) => {
    const existing = prefs.checkedGuideItems[guideId] ?? [];
    const nextList = existing.includes(item)
      ? existing.filter((i) => i !== item)
      : [...existing, item];
    const nextPrefs: FarmerCommunityUserPrefs = {
      ...prefs,
      checkedGuideItems: {
        ...prefs.checkedGuideItems,
        [guideId]: nextList,
      },
    };
    void persistPrefs(nextPrefs, prefs);
  };

  // =========================================================================
  // HANDLERS — FARMER GROUPS (SUPABASE)
  // =========================================================================
  const handleCreateGroup = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const name = groupName.trim();
    const focus = groupFocus.trim();
    if (!name || !focus) {
      onNotify('Please enter a group name and focus area.');
      return;
    }

    setIsSubmitting(true);
    try {
      const created = await createCommunityGroup({
        name,
        county: groupCounty.trim() || farmerLocation || 'Regional',
        focus,
        mentorName: groupMentor.trim() || farmerName || 'Group Lead',
        description: groupDescription.trim(),
        createdByEmail: normalizedEmail,
      });

      setData((current) => ({
        ...current,
        groups: [created, ...current.groups],
      }));
      setPrefs((current) => ({
        ...current,
        joinedGroupIds: [...current.joinedGroupIds, created.id],
      }));

      setGroupName('');
      setGroupFocus('');
      setGroupDescription('');
      setCreateGroupModalOpen(false);
      setActiveTab('groups');
      setSyncError(null);
      onNotify(`Farmer group "${name}" created in Supabase.`);
    } catch (err: unknown) {
      onNotify(err instanceof Error ? err.message : 'Could not create farmer group.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleToggleJoinGroup = async (groupId: string) => {
    const target = data.groups.find((g) => g.id === groupId);
    if (!target) return;
    const alreadyJoined = joinedGroupSet.has(groupId);
    const prevData = data;
    const prevPrefs = prefs;

    setPrefs((current) => ({
      ...current,
      joinedGroupIds: alreadyJoined
        ? current.joinedGroupIds.filter((id) => id !== groupId)
        : [...current.joinedGroupIds, groupId],
    }));
    setData((current) => ({
      ...current,
      groups: current.groups.map((g) =>
        g.id === groupId
          ? { ...g, membersCount: Math.max(0, g.membersCount + (alreadyJoined ? -1 : 1)) }
          : g,
      ),
    }));

    try {
      await toggleCommunityGroupMembership(groupId, alreadyJoined);
      onNotify(alreadyJoined ? `Left "${target.name}".` : `Joined "${target.name}".`);
    } catch (err: unknown) {
      setData(prevData);
      setPrefs(prevPrefs);
      onNotify(err instanceof Error ? err.message : 'Could not update group membership.');
    }
  };

  const handleDeleteGroup = async (groupId: string) => {
    const prevData = data;
    const prevPrefs = prefs;

    setData((current) => ({
      ...current,
      groups: current.groups.filter((g) => g.id !== groupId),
    }));
    setPrefs((current) => ({
      ...current,
      joinedGroupIds: current.joinedGroupIds.filter((id) => id !== groupId),
    }));

    try {
      await deleteCommunityGroup(groupId);
      onNotify('Farmer group deleted.');
    } catch (err: unknown) {
      setData(prevData);
      setPrefs(prevPrefs);
      onNotify(err instanceof Error ? err.message : 'Could not delete farmer group.');
    }
  };

  const topicCounts = useMemo(() => {
    const counts = new Map<ForumTopic, number>();
    for (const topic of FORUM_TOPICS) counts.set(topic, 0);
    for (const post of data.posts) {
      counts.set(post.topic, (counts.get(post.topic) ?? 0) + 1);
    }
    return counts;
  }, [data.posts]);

  const learningProgressPct =
    data.guides.length > 0 ? Math.round((completedGuidesCount / data.guides.length) * 100) : 0;

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <p className="mb-2 text-[10px] font-bold uppercase tracking-[0.18em] text-[#34D399]">
            COMMUNITY / LEARNING
          </p>
          <h1 className="text-2xl font-bold leading-tight text-[#F0F5F2] sm:text-3xl">
            Community &amp; learning
          </h1>
          <p className="mt-2 max-w-2xl text-sm leading-relaxed text-[#9AA9A0]">
            Ask questions in the farmer forum, publish or RSVP to agricultural events, and share real livestock guides.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => void fetchCommunity(true)}
            disabled={isRefreshing}
            aria-label="Refresh community feed"
            className="inline-flex min-h-10 items-center gap-1.5 rounded-lg border border-[#2A4033] bg-[#111D18] px-3 text-xs font-semibold text-[#9AA9A0] transition-colors hover:border-[#34D399]/50 hover:text-white disabled:opacity-60"
          >
            <RefreshCw className={`size-3.5 ${isRefreshing ? 'animate-spin text-[#34D399]' : ''}`} />
            Sync
          </button>
          <button
            type="button"
            onClick={() => setCreateEventModalOpen(true)}
            className="inline-flex min-h-10 items-center gap-2 rounded-lg border border-[#2A4033] bg-[#111D18] px-3.5 text-xs font-bold text-[#E7EFEA] transition-colors hover:border-[#60A5FA]/50 hover:text-[#93C5FD]"
          >
            <CalendarPlus className="size-4 text-[#60A5FA]" />
            Post event
          </button>
          <button
            type="button"
            onClick={() => setAskModalOpen(true)}
            className="inline-flex min-h-10 items-center gap-2 rounded-lg bg-[#34D399] px-4 text-sm font-bold text-[#07150F] transition-colors hover:bg-[#6EE7B7]"
          >
            <Plus className="size-4" />
            Post a question
          </button>
        </div>
      </div>

      {/* Supabase Sync Error / Schema Notice */}
      {syncError && (
        <div
          role="alert"
          className="flex flex-col justify-between gap-3 rounded-xl border border-[#FBBF24]/40 bg-[#FBBF24]/10 p-4 sm:flex-row sm:items-center"
        >
          <div className="flex items-start gap-2.5 text-xs text-[#FDE68A]">
            <AlertTriangle className="mt-0.5 size-4 shrink-0 text-[#FBBF24]" />
            <div>
              <p className="font-bold text-[#FEF3C7]">Supabase sync notice</p>
              <p className="mt-0.5 leading-relaxed text-[#E7EFEA]">{syncError}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => void fetchCommunity(true)}
            className="inline-flex min-h-9 shrink-0 items-center gap-1.5 rounded-lg border border-[#FBBF24]/40 bg-[#0B1511] px-3.5 text-xs font-bold text-[#FCD34D] hover:bg-[#111D18]"
          >
            <RefreshCw className="size-3.5" />
            Retry sync
          </button>
        </div>
      )}

      {/* KPI Metrics Row */}
      <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
        <article className="relative overflow-hidden rounded-lg border border-[#24372D] bg-[#111D18] p-4 sm:p-5">
          <span
            aria-hidden="true"
            className="absolute inset-x-0 top-0 h-0.5 bg-gradient-to-r from-[#34D399]/70 to-transparent"
          />
          <div className="mb-3 flex items-start justify-between gap-2">
            <p className="text-[10px] font-bold uppercase tracking-[0.12em] text-[#829189]">
              Forum discussions
            </p>
            <span className="flex size-8 items-center justify-center rounded-md border border-[#34D399]/20 bg-[#34D399]/10 text-[#6EE7B7]">
              <MessageSquareText className="size-4" />
            </span>
          </div>
          {isLoading ? (
            <div className="h-7 w-14 animate-pulse rounded bg-[#1F3429]" />
          ) : (
            <p className="text-2xl font-black leading-none tracking-tight text-[#F0F5F2]">
              {data.posts.length}
            </p>
          )}
          <p className="mt-2 text-[11px] text-[#829189]">
            {data.posts.length === 0
              ? 'No questions posted yet'
              : `${vetVerifiedPostsCount} with verified vet answers`}
          </p>
        </article>

        <article className="relative overflow-hidden rounded-lg border border-[#24372D] bg-[#111D18] p-4 sm:p-5">
          <span
            aria-hidden="true"
            className="absolute inset-x-0 top-0 h-0.5 bg-gradient-to-r from-[#60A5FA]/70 to-transparent"
          />
          <div className="mb-3 flex items-start justify-between gap-2">
            <p className="text-[10px] font-bold uppercase tracking-[0.12em] text-[#829189]">
              Upcoming events
            </p>
            <span className="flex size-8 items-center justify-center rounded-md border border-[#60A5FA]/20 bg-[#60A5FA]/10 text-[#93C5FD]">
              <CalendarDays className="size-4" />
            </span>
          </div>
          {isLoading ? (
            <div className="h-7 w-14 animate-pulse rounded bg-[#1F3429]" />
          ) : (
            <p className="text-2xl font-black leading-none tracking-tight text-[#F0F5F2]">
              {data.events.length}
            </p>
          )}
          <p className="mt-2 text-[11px] text-[#829189]">
            {data.events.length === 0
              ? 'No events scheduled yet'
              : `${rsvpCount} ${rsvpCount === 1 ? 'RSVP' : 'RSVPs'} confirmed`}
          </p>
        </article>

        <article className="relative overflow-hidden rounded-lg border border-[#24372D] bg-[#111D18] p-4 sm:p-5">
          <span
            aria-hidden="true"
            className="absolute inset-x-0 top-0 h-0.5 bg-gradient-to-r from-[#FBBF24]/70 to-transparent"
          />
          <div className="mb-3 flex items-start justify-between gap-2">
            <p className="text-[10px] font-bold uppercase tracking-[0.12em] text-[#829189]">
              Learning playbooks
            </p>
            <span className="flex size-8 items-center justify-center rounded-md border border-[#FBBF24]/20 bg-[#FBBF24]/10 text-[#FCD34D]">
              <GraduationCap className="size-4" />
            </span>
          </div>
          {isLoading ? (
            <div className="h-7 w-14 animate-pulse rounded bg-[#1F3429]" />
          ) : (
            <p className="text-2xl font-black leading-none tracking-tight text-[#F0F5F2]">
              {data.guides.length}
            </p>
          )}
          <p className="mt-2 text-[11px] text-[#829189]">
            {data.guides.length === 0
              ? 'No guides added yet'
              : `${completedGuidesCount} completed · ${savedGuidesCount} saved`}
          </p>
        </article>

        <article className="relative overflow-hidden rounded-lg border border-[#24372D] bg-[#111D18] p-4 sm:p-5">
          <span
            aria-hidden="true"
            className="absolute inset-x-0 top-0 h-0.5 bg-gradient-to-r from-[#22D3EE]/70 to-transparent"
          />
          <div className="mb-3 flex items-start justify-between gap-2">
            <p className="text-[10px] font-bold uppercase tracking-[0.12em] text-[#829189]">
              Farmer groups
            </p>
            <span className="flex size-8 items-center justify-center rounded-md border border-[#22D3EE]/20 bg-[#22D3EE]/10 text-[#67E8F9]">
              <Users className="size-4" />
            </span>
          </div>
          {isLoading ? (
            <div className="h-7 w-14 animate-pulse rounded bg-[#1F3429]" />
          ) : (
            <p className="text-2xl font-black leading-none tracking-tight text-[#F0F5F2]">
              {data.groups.length}
            </p>
          )}
          <p className="mt-2 text-[11px] text-[#829189]">
            {data.groups.length === 0
              ? 'No circles created yet'
              : `${joinedGroupsCount} local circles joined`}
          </p>
        </article>
      </div>

      {/* Sub-Navigation Tabs */}
      <div
        role="tablist"
        aria-label="Community and learning views"
        className="flex flex-wrap gap-2 rounded-xl border border-[#24372D] bg-[#111D18] p-1.5"
      >
        {(
          [
            { id: 'forum', label: 'Forum & Q&A', icon: MessageSquareText, count: data.posts.length },
            { id: 'events', label: 'Events & Field Days', icon: CalendarDays, count: data.events.length },
            { id: 'learning', label: 'Learning Library', icon: BookOpen, count: data.guides.length },
            { id: 'groups', label: 'Farmer Groups', icon: Users, count: data.groups.length },
          ] as const
        ).map((tab) => {
          const Icon = tab.icon;
          const isActive = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={isActive}
              onClick={() => setActiveTab(tab.id)}
              className={`inline-flex min-h-10 flex-1 items-center justify-center gap-2 rounded-lg px-3.5 py-2 text-xs font-bold transition-all sm:flex-initial ${
                isActive
                  ? 'bg-[#34D399] text-[#07150F] shadow-sm'
                  : 'text-[#9AA9A0] hover:bg-white/[0.04] hover:text-[#F0F5F2]'
              }`}
            >
              <Icon className="size-4 shrink-0" />
              <span className="whitespace-nowrap">{tab.label}</span>
              <span
                className={`rounded-full px-1.5 py-0.5 text-[10px] font-extrabold ${
                  isActive ? 'bg-[#07150F]/15 text-[#07150F]' : 'bg-[#0B1511] text-[#829189]'
                }`}
              >
                {tab.count}
              </span>
            </button>
          );
        })}
      </div>

      {/* ===================================================================== */}
      {/* TAB 1: FORUM & Q&A                                                    */}
      {/* ===================================================================== */}
      {activeTab === 'forum' && (
        <div className="grid gap-5 xl:grid-cols-[1fr_310px]">
          <div className="min-w-0 space-y-5">
            {/* Ask the Community Banner */}
            <section className="rounded-xl border border-[#34D399]/30 bg-gradient-to-br from-[#0F2C21] via-[#111D18] to-[#0D1A15] p-5 shadow-lg shadow-black/20">
              <div>
                <span className="inline-flex items-center gap-1.5 rounded-full border border-[#34D399]/30 bg-[#34D399]/10 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-[0.14em] text-[#6EE7B7]">
                  <Sparkles className="size-3" /> Peer &amp; Vet Q&amp;A
                </span>
                <h2 className="mt-2 text-lg font-bold text-[#F0F5F2]">Ask the Community</h2>
                <p className="mt-1 text-sm text-[#B6C7BD]">
                  Get expert advice from fellow farmers and licensed veterinary professionals.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setAskModalOpen(true)}
                className="mt-4 flex min-h-11 w-full items-center justify-center gap-2 rounded-lg bg-[#16A34A] px-4 text-sm font-bold text-white shadow-md shadow-[#16A34A]/20 transition-colors hover:bg-[#22C55E]"
              >
                <Plus className="size-4" />
                Post a Question
              </button>
            </section>

            {/* Discussions Header & Topic Filter */}
            <div className="space-y-3">
              <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
                <div className="flex items-center gap-2.5">
                  <h2 className="text-base font-bold text-[#F0F5F2]">Discussions</h2>
                  <span className="rounded-full border border-[#24372D] bg-[#111D18] px-2.5 py-0.5 text-[11px] font-semibold text-[#9AA9A0]">
                    {filteredPosts.length} {filteredPosts.length === 1 ? 'topic' : 'topics'}
                  </span>
                </div>

                <div className="flex w-full flex-col gap-2 sm:w-auto sm:flex-row sm:items-center">
                  <div className="relative w-full sm:w-56">
                    <Search className="pointer-events-none absolute left-3 top-1/2 size-3.5 -translate-y-1/2 text-[#718178]" />
                    <input
                      type="search"
                      value={forumSearch}
                      onChange={(e) => setForumSearch(e.target.value)}
                      placeholder="Search discussions..."
                      className="h-9 w-full rounded-lg border border-[#2A4033] bg-[#0B1511] pl-8 pr-3 text-xs text-[#E7EFEA] placeholder:text-[#6B7B72] outline-none transition focus:border-[#34D399]"
                    />
                  </div>

                  <div className="relative w-full sm:w-auto">
                    <Filter className="pointer-events-none absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-[#6EE7B7]" />
                    <select
                      aria-label="Filter discussions by topic"
                      value={selectedTopic}
                      onChange={(e) =>
                        setSelectedTopic(e.target.value as 'All Topics' | ForumTopic)
                      }
                      className="h-9 w-full rounded-lg border border-[#2A4033] bg-[#0B1511] pl-8 pr-7 text-xs font-bold text-[#F0F5F2] outline-none transition focus:border-[#34D399] sm:w-auto"
                    >
                      <option value="All Topics">All Topics</option>
                      {FORUM_TOPICS.map((topic) => (
                        <option key={topic} value={topic}>
                          {topic}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
              </div>

              {/* Sort Pills */}
              <div className="flex flex-wrap gap-1.5">
                {(
                  [
                    { id: 'recent', label: 'Latest' },
                    { id: 'upvotes', label: 'Most upvoted' },
                    { id: 'discussed', label: 'Most answered' },
                    { id: 'vet-verified', label: 'Vet verified' },
                    { id: 'saved', label: 'Saved' },
                  ] as const
                ).map((sort) => (
                  <button
                    key={sort.id}
                    type="button"
                    onClick={() => setForumSort(sort.id)}
                    className={`rounded-full border px-3 py-1 text-[11px] font-semibold transition-colors ${
                      forumSort === sort.id
                        ? 'border-[#34D399]/50 bg-[#34D399]/15 text-[#6EE7B7]'
                        : 'border-[#24372D] bg-[#111D18] text-[#829189] hover:border-[#2A4033] hover:text-[#E7EFEA]'
                    }`}
                  >
                    {sort.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Loading Skeleton / Feed / Empty State */}
            {isLoading ? (
              <div className="space-y-3">
                {[1, 2].map((key) => (
                  <div
                    key={key}
                    className="animate-pulse rounded-xl border border-[#24372D] bg-[#111D18] p-5"
                  >
                    <div className="h-4 w-40 rounded bg-[#1F3429]" />
                    <div className="mt-3 h-5 w-3/4 rounded bg-[#1F3429]" />
                    <div className="mt-2 h-3 w-full rounded bg-[#182920]" />
                  </div>
                ))}
              </div>
            ) : data.posts.length === 0 ? (
              <div className="rounded-xl border border-dashed border-[#2A4033] bg-[#111D18] p-10 text-center">
                <div className="mx-auto flex size-12 items-center justify-center rounded-full border border-[#24372D] bg-[#0B1511]">
                  <MessageSquareText className="size-5 text-[#34D399]" />
                </div>
                <p className="mt-3 text-sm font-bold text-[#F0F5F2]">No community discussions yet</p>
                <p className="mx-auto mt-1.5 max-w-md text-xs leading-relaxed text-[#829189]">
                  Start the first real thread — ask about herd health, feeding ratios, dairy hygiene, or breeding practices.
                </p>
                <button
                  type="button"
                  onClick={() => setAskModalOpen(true)}
                  className="mt-4 inline-flex min-h-10 items-center gap-2 rounded-lg bg-[#34D399] px-4 text-xs font-bold text-[#07150F] hover:bg-[#6EE7B7]"
                >
                  <Plus className="size-4" />
                  Post the first question
                </button>
              </div>
            ) : filteredPosts.length === 0 ? (
              <div className="rounded-xl border border-dashed border-[#2A4033] bg-[#111D18] p-10 text-center">
                <MessageSquareText className="mx-auto size-8 text-[#596A60]" />
                <p className="mt-3 text-sm font-bold text-[#E7EFEA]">No matching discussions</p>
                <p className="mt-1 text-xs text-[#829189]">
                  Try clearing your search or topic filters.
                </p>
                <button
                  type="button"
                  onClick={() => {
                    setForumSearch('');
                    setSelectedTopic('All Topics');
                    setForumSort('recent');
                  }}
                  className="mt-4 inline-flex items-center gap-1.5 rounded-lg border border-[#2A4033] bg-[#0B1511] px-3.5 py-2 text-xs font-semibold text-[#6EE7B7] hover:border-[#34D399]/50"
                >
                  Reset filters
                </button>
              </div>
            ) : (
              <div className="space-y-3">
                {filteredPosts.map((post) => {
                  const isUpvoted = upvotedPostSet.has(post.id);
                  const isSaved = savedPostSet.has(post.id);
                  const isOwner = isOwnedByMe(post.authorId, post.authorEmail);
                  return (
                    <article
                      key={post.id}
                      className="rounded-xl border border-[#24372D] bg-[#111D18] p-4 transition-colors hover:border-[#34D399]/40 sm:p-5"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2.5">
                          <span className="flex size-8 shrink-0 items-center justify-center rounded-full border border-[#34D399]/30 bg-[#0B1511] text-[11px] font-bold text-[#6EE7B7]">
                            {getInitials(post.author)}
                          </span>
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-1.5 text-xs">
                              <span className="font-bold text-[#E7EFEA]">{post.author}</span>
                              <span className="text-[#596A60]">•</span>
                              <span className="text-[#829189]">
                                {formatPostedDate(post.createdAtIso)}
                              </span>
                            </div>
                            <p className="text-[11px] text-[#718178]">
                              {post.authorRole} · {post.county}
                            </p>
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center gap-1.5">
                          <span
                            className={`rounded-full border px-2.5 py-0.5 text-[10px] font-bold ${TOPIC_BADGE[post.topic]}`}
                          >
                            {post.topic}
                          </span>
                          {post.hasVetReply && (
                            <span className="inline-flex items-center gap-1 rounded-full border border-[#34D399]/40 bg-[#34D399]/15 px-2.5 py-0.5 text-[10px] font-bold text-[#6EE7B7]">
                              <ShieldCheck className="size-3" />
                              Vet reply
                            </span>
                          )}
                        </div>
                      </div>

                      <button
                        type="button"
                        onClick={() => setActivePostId(post.id)}
                        className="group mt-3 block w-full text-left"
                      >
                        <h3 className="text-base font-bold leading-snug text-[#F0F5F2] transition-colors group-hover:text-[#6EE7B7]">
                          {post.title}
                        </h3>
                        <p className="mt-1.5 line-clamp-2 text-sm leading-relaxed text-[#9AA9A0]">
                          {post.body}
                        </p>
                      </button>

                      <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-[#1D2E25] pt-3">
                        <div className="flex flex-wrap items-center gap-2">
                          <button
                            type="button"
                            onClick={() => setActivePostId(post.id)}
                            className="inline-flex items-center gap-1.5 rounded-lg border border-[#24372D] bg-[#0B1511] px-2.5 py-1.5 text-xs font-semibold text-[#C4D0C9] transition-colors hover:border-[#34D399]/40 hover:text-white"
                          >
                            <MessageCircle className="size-3.5 text-[#34D399]" />
                            {post.replies.length}{' '}
                            {post.replies.length === 1 ? 'answer' : 'answers'}
                          </button>

                          <button
                            type="button"
                            onClick={() => void handleTogglePostUpvote(post.id)}
                            className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-semibold transition-colors ${
                              isUpvoted
                                ? 'border-[#34D399]/50 bg-[#34D399]/15 text-[#6EE7B7]'
                                : 'border-[#24372D] bg-[#0B1511] text-[#9AA9A0] hover:border-[#34D399]/35 hover:text-[#E7EFEA]'
                            }`}
                          >
                            <ThumbsUp className="size-3.5" />
                            {post.upvotes} {post.upvotes === 1 ? 'upvote' : 'upvotes'}
                          </button>

                          <button
                            type="button"
                            onClick={() => handleTogglePostBookmark(post.id)}
                            aria-label={isSaved ? 'Remove bookmark' : 'Save discussion'}
                            className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-xs font-semibold transition-colors ${
                              isSaved
                                ? 'border-[#FBBF24]/50 bg-[#FBBF24]/15 text-[#FCD34D]'
                                : 'border-[#24372D] bg-[#0B1511] text-[#9AA9A0] hover:text-[#E7EFEA]'
                            }`}
                          >
                            <Bookmark className="size-3.5" />
                            {isSaved ? 'Saved' : 'Save'}
                          </button>

                          {isOwner ? (
                            <button
                              type="button"
                              onClick={() => void handleDeletePost(post.id)}
                              aria-label="Delete discussion"
                              className="inline-flex items-center gap-1 rounded-lg border border-[#24372D] bg-[#0B1511] px-2.5 py-1.5 text-xs font-semibold text-[#9AA9A0] hover:border-[#F97362]/50 hover:text-[#FCA5A5]"
                            >
                              <Trash2 className="size-3.5" />
                              Delete
                            </button>
                          ) : (
                            <>
                              <button
                                type="button"
                                onClick={() =>
                                  setReportTarget({
                                    targetType: 'forum_post',
                                    targetId: post.id,
                                    reportedUserIdentifier: post.authorEmail || post.authorId || post.author,
                                    authorName: post.author,
                                    preview: post.title,
                                  })
                                }
                                aria-label="Report discussion"
                                className="inline-flex items-center gap-1 rounded-lg border border-[#24372D] bg-[#0B1511] px-2.5 py-1.5 text-xs font-semibold text-[#9AA9A0] hover:border-[#FBBF24]/50 hover:text-[#FCD34D]"
                              >
                                <Flag className="size-3.5" />
                                Report
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  void handleBlockAuthor(
                                    post.authorEmail || post.authorId || post.author,
                                    post.author,
                                  )
                                }
                                aria-label={`Block ${post.author}`}
                                className="inline-flex items-center gap-1 rounded-lg border border-[#24372D] bg-[#0B1511] px-2.5 py-1.5 text-xs font-semibold text-[#9AA9A0] hover:border-[#F97362]/50 hover:text-[#FCA5A5]"
                              >
                                <Ban className="size-3.5" />
                                Block
                              </button>
                            </>
                          )}
                        </div>

                        <button
                          type="button"
                          onClick={() => setActivePostId(post.id)}
                          className="inline-flex items-center gap-1 text-xs font-bold text-[#34D399] transition-colors hover:text-[#6EE7B7]"
                        >
                          Read &amp; answer
                          <ArrowRight className="size-3.5" />
                        </button>
                      </div>
                    </article>
                  );
                })}
              </div>
            )}
          </div>

          {/* Right Rail Sidebar */}
          <aside className="space-y-4">
            <section className="rounded-xl border border-[#F97362]/30 bg-gradient-to-b from-[#2A1513] to-[#111D18] p-4">
              <div className="flex items-center gap-2 text-xs font-bold text-[#FCA5A5]">
                <AlertTriangle className="size-4 shrink-0" />
                Urgent animal health case?
              </div>
              <p className="mt-2 text-xs leading-relaxed text-[#C4D0C9]">
                Do not wait for forum replies if an animal has high fever, severe bloat, calving difficulty, or sudden collapse.
              </p>
              <button
                type="button"
                onClick={onOpenVet}
                className="mt-3 inline-flex min-h-9 w-full items-center justify-center gap-2 rounded-lg border border-[#34D399]/40 bg-[#34D399]/15 px-3 text-xs font-bold text-[#6EE7B7] transition-colors hover:bg-[#34D399]/25"
              >
                <Stethoscope className="size-3.5" />
                Book or call a verified vet
              </button>
            </section>

            <section className="rounded-xl border border-[#24372D] bg-[#111D18] p-4">
              <div className="mb-3 flex items-center gap-2">
                <Flame className="size-4 text-[#FBBF24]" />
                <h3 className="text-sm font-bold text-[#E7EFEA]">Browse topics</h3>
              </div>
              <div className="space-y-1.5">
                {FORUM_TOPICS.map((topic) => {
                  const isSelected = selectedTopic === topic;
                  return (
                    <button
                      key={topic}
                      type="button"
                      onClick={() => setSelectedTopic(isSelected ? 'All Topics' : topic)}
                      className={`flex w-full items-center justify-between rounded-lg border px-3 py-2 text-xs font-semibold transition-colors ${
                        isSelected
                          ? 'border-[#34D399]/50 bg-[#34D399]/15 text-[#6EE7B7]'
                          : 'border-[#1E3027] bg-[#0B1511] text-[#C4D0C9] hover:border-[#2A4033] hover:text-white'
                      }`}
                    >
                      <span>{topic}</span>
                      <span className="rounded-full bg-[#111D18] px-2 py-0.5 text-[10px] font-bold text-[#829189]">
                        {topicCounts.get(topic) ?? 0}
                      </span>
                    </button>
                  );
                })}
              </div>
            </section>

            <section className="rounded-xl border border-[#24372D] bg-[#111D18] p-4">
              <div className="mb-2 flex items-center gap-2">
                <CircleHelp className="size-4 text-[#34D399]" />
                <h3 className="text-sm font-bold text-[#E7EFEA]">Community guidelines</h3>
              </div>
              <p className="text-xs leading-relaxed text-[#9AA9A0]">
                Protect personal information, share respectful field-proven advice, note drug withdrawal windows, and contact a licensed vet for emergencies.
              </p>
              <button
                type="button"
                onClick={() => setGuidelinesOpen(true)}
                className="mt-3 inline-flex items-center gap-1 text-xs font-bold text-[#34D399] hover:text-[#6EE7B7]"
              >
                Review guidelines
                <ArrowRight className="size-3.5" />
              </button>
            </section>
          </aside>
        </div>
      )}

      {/* ===================================================================== */}
      {/* TAB 2: EVENTS & FIELD DAYS                                            */}
      {/* ===================================================================== */}
      {activeTab === 'events' && (
        <div className="space-y-5">
          {/* Never Miss an Opportunity Banner */}
          <section className="rounded-xl border border-[#60A5FA]/35 bg-gradient-to-r from-[#0F2438] via-[#111D18] to-[#111D18] p-5 shadow-lg shadow-black/20">
            <div className="flex flex-col justify-between gap-4 md:flex-row md:items-center">
              <div className="flex items-start gap-3.5">
                <span className="flex size-11 shrink-0 items-center justify-center rounded-xl border border-[#60A5FA]/35 bg-[#60A5FA]/15 text-[#93C5FD]">
                  {prefs.eventAlerts.enabled ? (
                    <BellRing className="size-5" />
                  ) : (
                    <Bell className="size-5" />
                  )}
                </span>
                <div>
                  <h2 className="text-base font-bold text-[#F0F5F2] sm:text-lg">
                    Never miss an opportunity
                  </h2>
                  <p className="mt-1 text-sm text-[#B8CAD9]">
                    Get notified about upcoming agricultural trade fairs, mobile vet camps, workshops, and livestock auctions.
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => setCreateEventModalOpen(true)}
                  className="inline-flex min-h-10 items-center justify-center gap-2 rounded-lg border border-[#60A5FA]/40 bg-[#0B1511] px-4 text-xs font-bold text-[#93C5FD] transition-colors hover:border-[#60A5FA]"
                >
                  <CalendarPlus className="size-4" />
                  Post event
                </button>
                <button
                  type="button"
                  onClick={handleToggleEventAlerts}
                  className={`inline-flex min-h-10 shrink-0 items-center justify-center gap-2 rounded-lg px-4 text-xs font-bold transition-colors ${
                    prefs.eventAlerts.enabled
                      ? 'border border-[#34D399]/50 bg-[#34D399]/15 text-[#6EE7B7] hover:bg-[#34D399]/25'
                      : 'bg-[#2563EB] text-white hover:bg-[#3B82F6]'
                  }`}
                >
                  {prefs.eventAlerts.enabled ? (
                    <>
                      <Check className="size-4" />
                      Event alerts active
                    </>
                  ) : (
                    <>
                      <Bell className="size-4" />
                      Get notified
                    </>
                  )}
                </button>
              </div>
            </div>

            <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-white/10 pt-3.5">
              <span className="text-[11px] font-semibold text-[#8EA6B8]">Notify me for:</span>
              {EVENT_CATEGORIES.map((category) => {
                const active = prefs.eventAlerts.categories.includes(category);
                return (
                  <button
                    key={category}
                    type="button"
                    onClick={() => handleToggleAlertCategory(category)}
                    className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-[11px] font-semibold transition-colors ${
                      active
                        ? 'border-[#60A5FA]/45 bg-[#60A5FA]/15 text-[#BFDBFE]'
                        : 'border-[#24372D] bg-[#0B1511] text-[#718178] hover:text-[#C4D0C9]'
                    }`}
                  >
                    {active && <Check className="size-3" />}
                    {category}
                  </button>
                );
              })}
            </div>
          </section>

          {/* Events Controls Bar */}
          <div className="flex flex-col justify-between gap-3 lg:flex-row lg:items-center">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="mr-1 text-base font-bold text-[#F0F5F2]">Upcoming Events</h2>
              {(['All Events', ...EVENT_CATEGORIES, 'My RSVPs'] as const).map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setSelectedEventCategory(cat)}
                  className={`rounded-full border px-3 py-1 text-[11px] font-semibold transition-colors ${
                    selectedEventCategory === cat
                      ? 'border-[#60A5FA]/50 bg-[#60A5FA]/15 text-[#93C5FD]'
                      : 'border-[#24372D] bg-[#111D18] text-[#829189] hover:text-[#E7EFEA]'
                  }`}
                >
                  {cat}
                  {cat === 'My RSVPs' && rsvpCount > 0 ? ` (${rsvpCount})` : ''}
                </button>
              ))}
            </div>

            <div className="relative w-full lg:w-64">
              <Search className="pointer-events-none absolute left-3 top-1/2 size-3.5 -translate-y-1/2 text-[#718178]" />
              <input
                type="search"
                value={eventSearch}
                onChange={(e) => setEventSearch(e.target.value)}
                placeholder="Search venue, county, event..."
                className="h-9 w-full rounded-lg border border-[#2A4033] bg-[#0B1511] pl-8 pr-3 text-xs text-[#E7EFEA] placeholder:text-[#6B7B72] outline-none transition focus:border-[#60A5FA]"
              />
            </div>
          </div>

          {/* Upcoming Events Cards / Empty State */}
          {isLoading ? (
            <div className="space-y-4">
              {[1, 2].map((key) => (
                <div
                  key={key}
                  className="animate-pulse rounded-xl border border-[#24372D] bg-[#111D18] p-5"
                >
                  <div className="h-5 w-1/2 rounded bg-[#1F3429]" />
                  <div className="mt-3 h-4 w-1/3 rounded bg-[#182920]" />
                  <div className="mt-4 grid gap-2 sm:grid-cols-2">
                    <div className="h-10 rounded-lg bg-[#182920]" />
                    <div className="h-10 rounded-lg bg-[#182920]" />
                  </div>
                </div>
              ))}
            </div>
          ) : data.events.length === 0 ? (
            <div className="rounded-xl border border-dashed border-[#2A4033] bg-[#111D18] p-10 text-center">
              <div className="mx-auto flex size-12 items-center justify-center rounded-full border border-[#24372D] bg-[#0B1511]">
                <CalendarDays className="size-5 text-[#60A5FA]" />
              </div>
              <p className="mt-3 text-sm font-bold text-[#F0F5F2]">No upcoming events posted yet</p>
              <p className="mx-auto mt-1.5 max-w-md text-xs leading-relaxed text-[#829189]">
                Real county agri-fairs, mobile vet vaccination camps, silage workshops, and livestock auctions you post will appear here for RSVP.
              </p>
              <button
                type="button"
                onClick={() => setCreateEventModalOpen(true)}
                className="mt-4 inline-flex min-h-10 items-center gap-2 rounded-lg bg-[#2563EB] px-4 text-xs font-bold text-white hover:bg-[#3B82F6]"
              >
                <CalendarPlus className="size-4" />
                Post an event
              </button>
            </div>
          ) : filteredEvents.length === 0 ? (
            <div className="rounded-xl border border-dashed border-[#2A4033] bg-[#111D18] p-10 text-center">
              <CalendarDays className="mx-auto size-8 text-[#596A60]" />
              <p className="mt-3 text-sm font-bold text-[#E7EFEA]">No events match this filter</p>
              <p className="mt-1 text-xs text-[#829189]">
                Try viewing all upcoming events or clearing your search.
              </p>
            </div>
          ) : (
            <div className="space-y-4">
              {filteredEvents.map((evt) => {
                const isRsvped = rsvpedEventSet.has(evt.id);
                const isOwner = isOwnedByMe(evt.createdBy, evt.createdByEmail);
                const spotsLeft =
                  evt.isOpenCapacity || evt.spotsTotal === null
                    ? null
                    : Math.max(0, evt.spotsTotal - evt.spotsUsed);
                const dateLabel = formatEventDateRange(evt.eventDate, evt.endDate);
                const timeLabel = formatEventTimeWindow(evt.startTime, evt.endTime);

                return (
                  <article
                    key={evt.id}
                    className="rounded-xl border border-[#24372D] bg-[#111D18] p-5 transition-colors hover:border-[#60A5FA]/45"
                  >
                    <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-start">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <h3 className="text-base font-bold text-[#F0F5F2] sm:text-lg">
                            {evt.title}
                          </h3>
                          {isRsvped && (
                            <span className="inline-flex items-center gap-1 rounded-full border border-[#34D399]/40 bg-[#34D399]/15 px-2.5 py-0.5 text-[10px] font-bold text-[#6EE7B7]">
                              <CheckCircle2 className="size-3" />
                              Going
                            </span>
                          )}
                        </div>

                        <p className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-[#C4D0C9]">
                          <span className="inline-flex items-center gap-1.5 font-semibold text-[#E7EFEA]">
                            <MapPin className="size-3.5 text-[#60A5FA]" />
                            {evt.venue}
                            {evt.county ? `, ${evt.county}` : ''}
                          </span>
                          <span className="text-[#596A60]">·</span>
                          <span className="text-[#9AA9A0]">{evt.organizer}</span>
                        </p>

                        <div className="mt-3 flex flex-wrap items-center gap-2.5 text-xs text-[#9AA9A0]">
                          <span className="inline-flex items-center gap-1.5 rounded-md border border-[#24372D] bg-[#0B1511] px-2.5 py-1 font-medium text-[#E7EFEA]">
                            <CalendarDays className="size-3.5 text-[#60A5FA]" />
                            {dateLabel}
                          </span>
                          <span className="inline-flex items-center gap-1.5 rounded-md border border-[#24372D] bg-[#0B1511] px-2.5 py-1">
                            <Clock className="size-3.5 text-[#34D399]" />
                            {timeLabel}
                          </span>
                          <span className="inline-flex items-center gap-1.5 rounded-md border border-[#24372D] bg-[#0B1511] px-2.5 py-1">
                            <Users className="size-3.5 text-[#FCD34D]" />
                            {spotsLeft === null ? 'Open' : `${spotsLeft} left`}
                          </span>
                          <span className="inline-flex items-center gap-1.5 rounded-md border border-[#24372D] bg-[#0B1511] px-2.5 py-1">
                            <Ticket className="size-3.5 text-[#67E8F9]" />
                            {evt.entryFeeLabel}
                          </span>
                        </div>
                      </div>

                      <div className="flex shrink-0 items-center gap-2 self-start">
                        <span
                          className={`rounded-full border px-3 py-1 text-xs font-bold ${EVENT_CATEGORY_BADGE[evt.category]}`}
                        >
                          {evt.category}
                        </span>
                        {isOwner ? (
                          <button
                            type="button"
                            onClick={() => void handleDeleteEvent(evt.id)}
                            aria-label="Delete event"
                            className="flex size-8 items-center justify-center rounded-lg border border-[#24372D] bg-[#0B1511] text-[#9AA9A0] hover:border-[#F97362]/50 hover:text-[#FCA5A5]"
                          >
                            <Trash2 className="size-3.5" />
                          </button>
                        ) : (
                          <>
                            <button
                              type="button"
                              onClick={() =>
                                setReportTarget({
                                  targetType: 'community_event',
                                  targetId: evt.id,
                                  reportedUserIdentifier: evt.createdByEmail || evt.createdBy || evt.organizer,
                                  authorName: evt.organizer,
                                  preview: evt.title,
                                })
                              }
                              aria-label="Report event"
                              title="Report event"
                              className="flex size-8 items-center justify-center rounded-lg border border-[#24372D] bg-[#0B1511] text-[#9AA9A0] hover:border-[#FBBF24]/50 hover:text-[#FCD34D]"
                            >
                              <Flag className="size-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                void handleBlockAuthor(
                                  evt.createdByEmail || evt.createdBy || evt.organizer,
                                  evt.organizer,
                                )
                              }
                              aria-label={`Block ${evt.organizer}`}
                              title={`Block ${evt.organizer}`}
                              className="flex size-8 items-center justify-center rounded-lg border border-[#24372D] bg-[#0B1511] text-[#9AA9A0] hover:border-[#F97362]/50 hover:text-[#FCA5A5]"
                            >
                              <Ban className="size-3.5" />
                            </button>
                          </>
                        )}
                      </div>
                    </div>

                    {evt.summary && (
                      <p className="mt-3 text-sm leading-relaxed text-[#9AA9A0]">{evt.summary}</p>
                    )}

                    {evt.highlights.length > 0 && (
                      <div className="mt-3 flex flex-wrap gap-1.5">
                        {evt.highlights.map((item) => (
                          <span
                            key={item}
                            className="rounded-md border border-[#1E3027] bg-[#0B1511] px-2.5 py-1 text-[11px] font-medium text-[#B6C7BD]"
                          >
                            {item}
                          </span>
                        ))}
                      </div>
                    )}

                    <div className="mt-4 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                      <button
                        type="button"
                        onClick={() => setActiveEventId(evt.id)}
                        className="flex min-h-10 w-full items-center justify-center gap-2 rounded-lg border border-[#2A4033] bg-[#0B1511] px-4 text-xs font-bold text-[#F0F5F2] transition-colors hover:border-[#60A5FA]/50 hover:bg-[#13221C]"
                      >
                        Learn More
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleToggleEventRsvp(evt.id)}
                        className={`flex min-h-10 w-full items-center justify-center gap-2 rounded-lg px-4 text-xs font-bold transition-colors ${
                          isRsvped
                            ? 'border border-[#34D399]/50 bg-[#34D399]/15 text-[#6EE7B7] hover:bg-[#34D399]/25'
                            : 'bg-[#2563EB] text-white shadow-sm shadow-[#2563EB]/25 hover:bg-[#3B82F6]'
                        }`}
                      >
                        {isRsvped ? (
                          <>
                            <Check className="size-4" />
                            RSVP Confirmed
                          </>
                        ) : (
                          'RSVP'
                        )}
                      </button>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* ===================================================================== */}
      {/* TAB 3: LEARNING LIBRARY                                               */}
      {/* ===================================================================== */}
      {activeTab === 'learning' && (
        <div className="space-y-5">
          <section className="rounded-xl border border-[#FBBF24]/25 bg-gradient-to-r from-[#241D0E] via-[#111D18] to-[#111D18] p-5">
            <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
              <div>
                <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-[#FCD34D]">
                  PRACTICAL FIELD PLAYBOOKS
                </p>
                <h2 className="mt-1 text-lg font-bold text-[#F0F5F2]">
                  Livestock Learning Library
                </h2>
                <p className="mt-1 text-xs text-[#C4D0C9]">
                  Publish and track practical farm checklists, vaccination schedules, and feeding playbooks.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  onClick={() => setCreateGuideModalOpen(true)}
                  className="inline-flex min-h-10 items-center gap-2 rounded-lg bg-[#FBBF24] px-4 text-xs font-bold text-[#1A1305] transition-colors hover:bg-[#FCD34D]"
                >
                  <Plus className="size-4" />
                  Add guide
                </button>
                <div className="shrink-0 rounded-lg border border-[#24372D] bg-[#0B1511] px-4 py-2 text-right">
                  <p className="text-[10px] font-bold uppercase tracking-[0.14em] text-[#829189]">
                    Progress
                  </p>
                  <p className="text-base font-black text-[#FCD34D]">{learningProgressPct}%</p>
                  <p className="text-[10px] text-[#9AA9A0]">
                    {completedGuidesCount} of {data.guides.length} done
                  </p>
                </div>
              </div>
            </div>
            <div className="mt-4 h-2 w-full overflow-hidden rounded-full bg-[#0B1511]">
              <div
                className="h-full rounded-full bg-gradient-to-r from-[#34D399] to-[#FBBF24] transition-all duration-300"
                style={{ width: `${learningProgressPct}%` }}
              />
            </div>
          </section>

          <div className="flex flex-col justify-between gap-3 lg:flex-row lg:items-center">
            <div className="flex flex-wrap gap-1.5">
              {(['All Guides', ...LEARNING_CATEGORIES, 'Saved'] as const).map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setSelectedLearningCategory(cat)}
                  className={`rounded-full border px-3 py-1 text-[11px] font-semibold transition-colors ${
                    selectedLearningCategory === cat
                      ? 'border-[#FBBF24]/50 bg-[#FBBF24]/15 text-[#FCD34D]'
                      : 'border-[#24372D] bg-[#111D18] text-[#829189] hover:text-[#E7EFEA]'
                  }`}
                >
                  {cat}
                  {cat === 'Saved' && savedGuidesCount > 0 ? ` (${savedGuidesCount})` : ''}
                </button>
              ))}
            </div>

            <div className="relative w-full lg:w-64">
              <Search className="pointer-events-none absolute left-3 top-1/2 size-3.5 -translate-y-1/2 text-[#718178]" />
              <input
                type="search"
                value={learningSearch}
                onChange={(e) => setLearningSearch(e.target.value)}
                placeholder="Search playbooks, species..."
                className="h-9 w-full rounded-lg border border-[#2A4033] bg-[#0B1511] pl-8 pr-3 text-xs text-[#E7EFEA] placeholder:text-[#6B7B72] outline-none transition focus:border-[#FBBF24]"
              />
            </div>
          </div>

          {data.guides.length === 0 ? (
            <div className="rounded-xl border border-dashed border-[#2A4033] bg-[#111D18] p-10 text-center">
              <div className="mx-auto flex size-12 items-center justify-center rounded-full border border-[#24372D] bg-[#0B1511]">
                <BookOpen className="size-5 text-[#FCD34D]" />
              </div>
              <p className="mt-3 text-sm font-bold text-[#F0F5F2]">No learning guides published yet</p>
              <p className="mx-auto mt-1.5 max-w-md text-xs leading-relaxed text-[#829189]">
                Add your farm&apos;s milking hygiene checklists, deworming calendars, or dry-season ration guides here.
              </p>
              <button
                type="button"
                onClick={() => setCreateGuideModalOpen(true)}
                className="mt-4 inline-flex min-h-10 items-center gap-2 rounded-lg bg-[#FBBF24] px-4 text-xs font-bold text-[#1A1305] hover:bg-[#FCD34D]"
              >
                <Plus className="size-4" />
                Add the first guide
              </button>
            </div>
          ) : filteredGuides.length === 0 ? (
            <div className="rounded-xl border border-dashed border-[#2A4033] bg-[#111D18] p-10 text-center">
              <BookOpen className="mx-auto size-8 text-[#596A60]" />
              <p className="mt-3 text-sm font-bold text-[#E7EFEA]">No guides match this filter</p>
              <p className="mt-1 text-xs text-[#829189]">
                Clear your search or switch category to explore all playbooks.
              </p>
            </div>
          ) : (
            <div className="grid gap-4 md:grid-cols-2">
              {filteredGuides.map((guide) => {
                const isSaved = savedGuideSet.has(guide.id);
                const isCompleted = completedGuideSet.has(guide.id);
                const isOwner = isOwnedByMe(guide.createdBy, guide.createdByEmail);
                const checkedCount = (prefs.checkedGuideItems[guide.id] ?? []).length;

                return (
                  <article
                    key={guide.id}
                    className="flex flex-col justify-between rounded-xl border border-[#24372D] bg-[#111D18] p-5 transition-colors hover:border-[#FBBF24]/40"
                  >
                    <div>
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="rounded-full border border-[#FBBF24]/30 bg-[#FBBF24]/10 px-2.5 py-0.5 text-[10px] font-bold text-[#FCD34D]">
                            {guide.category}
                          </span>
                          <span className="rounded-full border border-[#24372D] bg-[#0B1511] px-2.5 py-0.5 text-[10px] font-semibold text-[#9AA9A0]">
                            {guide.format}
                          </span>
                        </div>
                        <div className="flex items-center gap-1.5">
                          {isCompleted && (
                            <span className="inline-flex items-center gap-1 rounded-full border border-[#34D399]/40 bg-[#34D399]/15 px-2 py-0.5 text-[10px] font-bold text-[#6EE7B7]">
                              <CheckCircle2 className="size-3" />
                              Done
                            </span>
                          )}
                          {isOwner ? (
                            <button
                              type="button"
                              onClick={() => void handleDeleteGuide(guide.id)}
                              aria-label="Delete guide"
                              className="flex size-7 items-center justify-center rounded-md border border-[#24372D] bg-[#0B1511] text-[#9AA9A0] hover:border-[#F97362]/50 hover:text-[#FCA5A5]"
                            >
                              <Trash2 className="size-3.5" />
                            </button>
                          ) : (
                            <>
                              <button
                                type="button"
                                onClick={() =>
                                  setReportTarget({
                                    targetType: 'community_guide',
                                    targetId: guide.id,
                                    reportedUserIdentifier: guide.createdByEmail || guide.createdBy || guide.id,
                                    authorName: 'Guide author',
                                    preview: guide.title,
                                  })
                                }
                                aria-label="Report guide"
                                title="Report guide"
                                className="flex size-7 items-center justify-center rounded-md border border-[#24372D] bg-[#0B1511] text-[#9AA9A0] hover:border-[#FBBF24]/50 hover:text-[#FCD34D]"
                              >
                                <Flag className="size-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  void handleBlockAuthor(
                                    guide.createdByEmail || guide.createdBy || guide.id,
                                    'Guide author',
                                  )
                                }
                                aria-label="Block guide author"
                                title="Block guide author"
                                className="flex size-7 items-center justify-center rounded-md border border-[#24372D] bg-[#0B1511] text-[#9AA9A0] hover:border-[#F97362]/50 hover:text-[#FCA5A5]"
                              >
                                <Ban className="size-3.5" />
                              </button>
                            </>
                          )}
                        </div>
                      </div>

                      <h3 className="mt-3 text-base font-bold leading-snug text-[#F0F5F2]">
                        {guide.title}
                      </h3>
                      <p className="mt-2 text-xs leading-relaxed text-[#9AA9A0]">{guide.summary}</p>

                      <div className="mt-3 flex flex-wrap items-center gap-3 text-[11px] text-[#829189]">
                        <span className="inline-flex items-center gap-1">
                          <Clock className="size-3 text-[#34D399]" />
                          {guide.readMinutes} min read
                        </span>
                        <span>·</span>
                        <span>{guide.difficulty}</span>
                        <span>·</span>
                        <span>{guide.species}</span>
                        {guide.checklist.length > 0 && checkedCount > 0 && (
                          <>
                            <span>·</span>
                            <span className="font-semibold text-[#6EE7B7]">
                              {checkedCount}/{guide.checklist.length} steps ticked
                            </span>
                          </>
                        )}
                      </div>
                    </div>

                    <div className="mt-4 flex items-center justify-between gap-2 border-t border-[#1D2E25] pt-3.5">
                      <button
                        type="button"
                        onClick={() => handleToggleGuideBookmark(guide.id)}
                        className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors ${
                          isSaved
                            ? 'border-[#FBBF24]/50 bg-[#FBBF24]/15 text-[#FCD34D]'
                            : 'border-[#24372D] bg-[#0B1511] text-[#9AA9A0] hover:text-white'
                        }`}
                      >
                        <Bookmark className="size-3.5" />
                        {isSaved ? 'Saved' : 'Save'}
                      </button>

                      <button
                        type="button"
                        onClick={() => setActiveGuideId(guide.id)}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-[#34D399] px-3.5 py-1.5 text-xs font-bold text-[#07150F] transition-colors hover:bg-[#6EE7B7]"
                      >
                        Open playbook
                        <ArrowRight className="size-3.5" />
                      </button>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* ===================================================================== */}
      {/* TAB 4: FARMER GROUPS                                                  */}
      {/* ===================================================================== */}
      {activeTab === 'groups' && (
        <div className="space-y-5">
          <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
            <div>
              <h2 className="text-base font-bold text-[#F0F5F2]">
                Local Farmer Circles &amp; Co-ops
              </h2>
              <p className="mt-1 text-xs text-[#9AA9A0]">
                Create or join regional groups to coordinate bulk mineral purchases, share machinery, and exchange county updates.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <div className="relative flex-1 sm:w-56 sm:flex-initial">
                <Search className="pointer-events-none absolute left-3 top-1/2 size-3.5 -translate-y-1/2 text-[#718178]" />
                <input
                  type="search"
                  value={groupSearch}
                  onChange={(e) => setGroupSearch(e.target.value)}
                  placeholder="Search county or focus..."
                  className="h-9 w-full rounded-lg border border-[#2A4033] bg-[#0B1511] pl-8 pr-3 text-xs text-[#E7EFEA] placeholder:text-[#6B7B72] outline-none transition focus:border-[#22D3EE]"
                />
              </div>
              <button
                type="button"
                onClick={() => setCreateGroupModalOpen(true)}
                className="inline-flex min-h-9 items-center gap-1.5 rounded-lg bg-[#34D399] px-3.5 text-xs font-bold text-[#07150F] hover:bg-[#6EE7B7]"
              >
                <Plus className="size-4" />
                Create group
              </button>
            </div>
          </div>

          {data.groups.length === 0 ? (
            <div className="rounded-xl border border-dashed border-[#2A4033] bg-[#111D18] p-10 text-center">
              <div className="mx-auto flex size-12 items-center justify-center rounded-full border border-[#24372D] bg-[#0B1511]">
                <Users className="size-5 text-[#67E8F9]" />
              </div>
              <p className="mt-3 text-sm font-bold text-[#F0F5F2]">No farmer groups created yet</p>
              <p className="mx-auto mt-1.5 max-w-md text-xs leading-relaxed text-[#829189]">
                Start a county dairy circle, goat breeders association, or silage sharing cooperative for fellow farmers to join.
              </p>
              <button
                type="button"
                onClick={() => setCreateGroupModalOpen(true)}
                className="mt-4 inline-flex min-h-10 items-center gap-2 rounded-lg bg-[#34D399] px-4 text-xs font-bold text-[#07150F] hover:bg-[#6EE7B7]"
              >
                <Plus className="size-4" />
                Create the first group
              </button>
            </div>
          ) : filteredGroups.length === 0 ? (
            <div className="rounded-xl border border-dashed border-[#2A4033] bg-[#111D18] p-10 text-center">
              <Users className="mx-auto size-8 text-[#596A60]" />
              <p className="mt-3 text-sm font-bold text-[#E7EFEA]">No matching groups</p>
              <p className="mt-1 text-xs text-[#829189]">Try adjusting your search keywords.</p>
            </div>
          ) : (
            <div className="grid gap-4 md:grid-cols-2">
              {filteredGroups.map((group) => {
                const isJoined = joinedGroupSet.has(group.id);
                const isOwner = isOwnedByMe(group.createdBy, group.createdByEmail);
                return (
                  <article
                    key={group.id}
                    className="flex flex-col justify-between rounded-xl border border-[#24372D] bg-[#111D18] p-5 transition-colors hover:border-[#22D3EE]/40"
                  >
                    <div>
                      <div className="flex items-start justify-between gap-3">
                        <div>
                          <span className="inline-flex items-center gap-1 rounded-full border border-[#22D3EE]/30 bg-[#22D3EE]/10 px-2.5 py-0.5 text-[10px] font-bold text-[#67E8F9]">
                            <MapPin className="size-3" />
                            {group.county}
                          </span>
                          <h3 className="mt-2.5 text-base font-bold text-[#F0F5F2]">{group.name}</h3>
                          <p className="mt-0.5 text-xs font-semibold text-[#34D399]">{group.focus}</p>
                        </div>
                        {isOwner ? (
                          <button
                            type="button"
                            onClick={() => void handleDeleteGroup(group.id)}
                            aria-label="Delete group"
                            className="flex size-8 items-center justify-center rounded-lg border border-[#24372D] bg-[#0B1511] text-[#9AA9A0] hover:border-[#F97362]/50 hover:text-[#FCA5A5]"
                          >
                            <Trash2 className="size-3.5" />
                          </button>
                        ) : (
                          <div className="flex shrink-0 items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() =>
                                setReportTarget({
                                  targetType: 'community_group',
                                  targetId: group.id,
                                  reportedUserIdentifier: group.createdByEmail || group.createdBy || group.mentorName,
                                  authorName: group.mentorName,
                                  preview: group.name,
                                })
                              }
                              aria-label="Report group"
                              title="Report group"
                              className="flex size-8 items-center justify-center rounded-lg border border-[#24372D] bg-[#0B1511] text-[#9AA9A0] hover:border-[#FBBF24]/50 hover:text-[#FCD34D]"
                            >
                              <Flag className="size-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                void handleBlockAuthor(
                                  group.createdByEmail || group.createdBy || group.mentorName,
                                  group.mentorName,
                                )
                              }
                              aria-label={`Block ${group.mentorName}`}
                              title={`Block ${group.mentorName}`}
                              className="flex size-8 items-center justify-center rounded-lg border border-[#24372D] bg-[#0B1511] text-[#9AA9A0] hover:border-[#F97362]/50 hover:text-[#FCA5A5]"
                            >
                              <Ban className="size-3.5" />
                            </button>
                          </div>
                        )}
                      </div>

                      {group.description && (
                        <p className="mt-2.5 text-xs leading-relaxed text-[#9AA9A0]">
                          {group.description}
                        </p>
                      )}

                      <div className="mt-3 flex flex-wrap items-center gap-3 text-[11px] text-[#829189]">
                        <span className="inline-flex items-center gap-1 text-[#E7EFEA]">
                          <Users className="size-3.5 text-[#67E8F9]" />
                          {group.membersCount} {group.membersCount === 1 ? 'member' : 'members'}
                        </span>
                        <span>·</span>
                        <span className="inline-flex items-center gap-1">
                          <Award className="size-3.5 text-[#FCD34D]" />
                          Lead: {group.mentorName}
                        </span>
                      </div>
                    </div>

                    <div className="mt-4 flex items-center justify-between gap-2 border-t border-[#1D2E25] pt-3.5">
                      <button
                        type="button"
                        onClick={() => {
                          setActiveTab('forum');
                          onNotify('Switched to forum discussions.');
                        }}
                        className="text-xs font-semibold text-[#9AA9A0] hover:text-[#6EE7B7]"
                      >
                        Open forum →
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleToggleJoinGroup(group.id)}
                        className={`inline-flex min-h-9 items-center gap-1.5 rounded-lg px-4 text-xs font-bold transition-colors ${
                          isJoined
                            ? 'border border-[#34D399]/50 bg-[#34D399]/15 text-[#6EE7B7] hover:bg-[#34D399]/25'
                            : 'bg-[#34D399] text-[#07150F] hover:bg-[#6EE7B7]'
                        }`}
                      >
                        {isJoined ? (
                          <>
                            <Check className="size-3.5" />
                            Joined
                          </>
                        ) : (
                          'Join group'
                        )}
                      </button>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* ===================================================================== */}
      {/* MODAL 1: POST A QUESTION                                              */}
      {/* ===================================================================== */}
      {askModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-black/75 p-4 backdrop-blur-sm"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) setAskModalOpen(false);
          }}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="ask-community-title"
            className="my-auto max-h-[90dvh] w-full max-w-lg overflow-y-auto rounded-xl border border-[#2A4033] bg-[#111D18] p-4 shadow-2xl sm:p-6"
          >
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-[#34D399]">
                  COMMUNITY FORUM
                </p>
                <h2 id="ask-community-title" className="mt-1 text-lg font-bold text-[#F0F5F2]">
                  Post a Question
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setAskModalOpen(false)}
                aria-label="Close post question dialog"
                className="flex size-8 shrink-0 items-center justify-center rounded-lg border border-[#24372D] text-[#9AA9A0] hover:text-white"
              >
                <X className="size-4" />
              </button>
            </div>

            <form onSubmit={(e) => void handleCreateQuestion(e)} className="mt-4 space-y-4">
              <label className="block text-xs font-semibold text-[#C4D0C9]">
                Question title
                <input
                  type="text"
                  required
                  value={questionTitle}
                  onChange={(e) => setQuestionTitle(e.target.value)}
                  placeholder="Enter your question..."
                  className="mt-1.5 h-11 w-full rounded-lg border border-[#2A4033] bg-[#0B1511] px-3 text-sm text-[#F0F5F2] placeholder:text-[#6B7B72] outline-none focus:border-[#34D399]"
                />
              </label>

              <div className="grid gap-3 sm:grid-cols-2">
                <label className="block text-xs font-semibold text-[#C4D0C9]">
                  Topic category
                  <select
                    value={questionTopic}
                    onChange={(e) => setQuestionTopic(e.target.value as ForumTopic)}
                    className="mt-1.5 h-11 w-full rounded-lg border border-[#2A4033] bg-[#0B1511] px-3 text-sm text-[#F0F5F2] outline-none focus:border-[#34D399]"
                  >
                    {FORUM_TOPICS.map((topic) => (
                      <option key={topic} value={topic}>
                        {topic}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="block text-xs font-semibold text-[#C4D0C9]">
                  Livestock species
                  <input
                    type="text"
                    value={questionSpecies}
                    onChange={(e) => setQuestionSpecies(e.target.value)}
                    placeholder="Dairy Cattle, Goats, Sheep..."
                    className="mt-1.5 h-11 w-full rounded-lg border border-[#2A4033] bg-[#0B1511] px-3 text-sm text-[#F0F5F2] placeholder:text-[#6B7B72] outline-none focus:border-[#34D399]"
                  />
                </label>
              </div>

              <label className="block text-xs font-semibold text-[#C4D0C9]">
                Details &amp; context
                <textarea
                  rows={4}
                  required
                  value={questionBody}
                  onChange={(e) => setQuestionBody(e.target.value)}
                  placeholder="Describe herd details, symptoms, feeds, or what you have tried..."
                  className="mt-1.5 w-full rounded-lg border border-[#2A4033] bg-[#0B1511] p-3 text-sm text-[#F0F5F2] placeholder:text-[#6B7B72] outline-none focus:border-[#34D399]"
                />
              </label>

              <div className="flex items-center justify-end gap-2.5 border-t border-[#1D2E25] pt-4">
                <button
                  type="button"
                  onClick={() => setAskModalOpen(false)}
                  className="min-h-10 rounded-lg border border-[#2A4033] px-4 text-xs font-semibold text-[#9AA9A0] hover:text-white"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="inline-flex min-h-10 items-center gap-2 rounded-lg bg-[#34D399] px-5 text-xs font-bold text-[#07150F] hover:bg-[#6EE7B7] disabled:opacity-60"
                >
                  <Send className="size-3.5" />
                  {isSubmitting ? 'Publishing...' : 'Publish question'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ===================================================================== */}
      {/* MODAL 2: THREAD DETAIL & ANSWERS                                      */}
      {/* ===================================================================== */}
      {activePost && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-black/75 p-4 backdrop-blur-sm"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) setActivePostId(null);
          }}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="thread-modal-title"
            className="flex max-h-[90dvh] w-full max-w-2xl flex-col overflow-hidden rounded-xl border border-[#2A4033] bg-[#111D18] shadow-2xl"
          >
            <div className="flex items-start justify-between gap-3 border-b border-[#24372D] p-5">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <span
                    className={`rounded-full border px-2.5 py-0.5 text-[10px] font-bold ${TOPIC_BADGE[activePost.topic]}`}
                  >
                    {activePost.topic}
                  </span>
                  <span className="rounded-full border border-[#24372D] bg-[#0B1511] px-2.5 py-0.5 text-[10px] font-semibold text-[#9AA9A0]">
                    {activePost.speciesTag}
                  </span>
                </div>
                <h2
                  id="thread-modal-title"
                  className="mt-2 text-lg font-bold leading-snug text-[#F0F5F2]"
                >
                  {activePost.title}
                </h2>
                <p className="mt-1 text-xs text-[#829189]">
                  Asked by <strong className="text-[#E7EFEA]">{activePost.author}</strong> ·{' '}
                  {activePost.county} · {formatPostedDate(activePost.createdAtIso)}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setActivePostId(null)}
                aria-label="Close discussion"
                className="flex size-8 shrink-0 items-center justify-center rounded-lg border border-[#24372D] text-[#9AA9A0] hover:text-white"
              >
                <X className="size-4" />
              </button>
            </div>

            <div className="flex-1 space-y-5 overflow-y-auto p-5">
              <div className="rounded-lg border border-[#24372D] bg-[#0B1511] p-4">
                <p className="text-sm leading-relaxed text-[#E7EFEA]">{activePost.body}</p>
                <div className="mt-3 flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => void handleTogglePostUpvote(activePost.id)}
                    className={`inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1 text-xs font-semibold ${
                      upvotedPostSet.has(activePost.id)
                        ? 'border-[#34D399]/50 bg-[#34D399]/15 text-[#6EE7B7]'
                        : 'border-[#24372D] bg-[#111D18] text-[#9AA9A0]'
                    }`}
                  >
                    <ThumbsUp className="size-3.5" />
                    {activePost.upvotes} {activePost.upvotes === 1 ? 'upvote' : 'upvotes'}
                  </button>
                  <button
                    type="button"
                    onClick={() => handleTogglePostBookmark(activePost.id)}
                    className={`inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1 text-xs font-semibold ${
                      savedPostSet.has(activePost.id)
                        ? 'border-[#FBBF24]/50 bg-[#FBBF24]/15 text-[#FCD34D]'
                        : 'border-[#24372D] bg-[#111D18] text-[#9AA9A0]'
                    }`}
                  >
                    <Bookmark className="size-3.5" />
                    {savedPostSet.has(activePost.id) ? 'Saved' : 'Save'}
                  </button>
                </div>
              </div>

              <div className="space-y-3">
                <h3 className="text-xs font-bold uppercase tracking-[0.14em] text-[#829189]">
                  {activePost.replies.length}{' '}
                  {activePost.replies.length === 1 ? 'Answer' : 'Answers'}
                </h3>

                {activePost.replies.filter(
                  (reply) =>
                    isOwnedByMe(reply.authorId, reply.authorEmail) ||
                    !isAuthorBlocked(reply.authorId, reply.authorEmail, reply.author),
                ).length === 0 ? (
                  <p className="rounded-lg border border-dashed border-[#24372D] p-4 text-center text-xs text-[#829189]">
                    No answers yet — write the first reply below.
                  </p>
                ) : (
                  activePost.replies
                    .filter(
                      (reply) =>
                        isOwnedByMe(reply.authorId, reply.authorEmail) ||
                        !isAuthorBlocked(reply.authorId, reply.authorEmail, reply.author),
                    )
                    .map((reply) => (
                    <div
                      key={reply.id}
                      className={`rounded-lg border p-4 ${
                        reply.isVerifiedVet
                          ? 'border-[#34D399]/35 bg-[#0F241C]'
                          : 'border-[#24372D] bg-[#0B1511]'
                      }`}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <span className="flex size-7 items-center justify-center rounded-full bg-[#111D18] text-[10px] font-bold text-[#6EE7B7]">
                            {getInitials(reply.author)}
                          </span>
                          <div>
                            <div className="flex flex-wrap items-center gap-1.5 text-xs">
                              <span className="font-bold text-[#F0F5F2]">{reply.author}</span>
                              {reply.isVerifiedVet && (
                                <span className="inline-flex items-center gap-1 rounded-full bg-[#34D399]/20 px-2 py-0.5 text-[10px] font-bold text-[#6EE7B7]">
                                  <ShieldCheck className="size-3" />
                                  Verified Vet
                                </span>
                              )}
                            </div>
                            <p className="text-[10px] text-[#829189]">
                              {reply.authorRole} · {reply.county} ·{' '}
                              {formatPostedDate(reply.createdAtIso)}
                            </p>
                          </div>
                        </div>

                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => void handleToggleReplyUpvote(activePost.id, reply.id)}
                            className={`inline-flex items-center gap-1 rounded-md border px-2 py-1 text-[11px] font-semibold ${
                              upvotedReplySet.has(reply.id)
                                ? 'border-[#34D399]/50 bg-[#34D399]/15 text-[#6EE7B7]'
                                : 'border-[#24372D] bg-[#111D18] text-[#9AA9A0] hover:text-white'
                            }`}
                          >
                            <ThumbsUp className="size-3" />
                            {reply.upvotes}
                          </button>
                          {isOwnedByMe(reply.authorId, reply.authorEmail) ? (
                            <button
                              type="button"
                              onClick={() => void handleDeleteReply(activePost.id, reply.id)}
                              aria-label="Delete answer"
                              className="flex size-7 items-center justify-center rounded-md border border-[#24372D] bg-[#111D18] text-[#9AA9A0] hover:text-[#FCA5A5]"
                            >
                              <Trash2 className="size-3" />
                            </button>
                          ) : (
                            <>
                              <button
                                type="button"
                                onClick={() =>
                                  setReportTarget({
                                    targetType: 'forum_reply',
                                    targetId: reply.id,
                                    reportedUserIdentifier: reply.authorEmail || reply.authorId || reply.author,
                                    authorName: reply.author,
                                    preview: reply.body.slice(0, 120),
                                  })
                                }
                                aria-label="Report answer"
                                title="Report answer"
                                className="flex size-7 items-center justify-center rounded-md border border-[#24372D] bg-[#111D18] text-[#9AA9A0] hover:border-[#FBBF24]/50 hover:text-[#FCD34D]"
                              >
                                <Flag className="size-3" />
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  void handleBlockAuthor(
                                    reply.authorEmail || reply.authorId || reply.author,
                                    reply.author,
                                  )
                                }
                                aria-label={`Block ${reply.author}`}
                                title={`Block ${reply.author}`}
                                className="flex size-7 items-center justify-center rounded-md border border-[#24372D] bg-[#111D18] text-[#9AA9A0] hover:border-[#F97362]/50 hover:text-[#FCA5A5]"
                              >
                                <Ban className="size-3" />
                              </button>
                            </>
                          )}
                        </div>
                      </div>
                      <p className="mt-2.5 text-sm leading-relaxed text-[#D5E1DA]">{reply.body}</p>
                    </div>
                  ))
                )}
              </div>
            </div>

            <form
              onSubmit={(e) => void handleSubmitReply(e)}
              className="border-t border-[#24372D] bg-[#0B1511] p-4"
            >
              <label className="sr-only" htmlFor="community-reply-input">
                Write an answer
              </label>
              <div className="flex gap-2">
                <input
                  id="community-reply-input"
                  type="text"
                  value={replyDraft}
                  onChange={(e) => setReplyDraft(e.target.value)}
                  placeholder="Share practical advice or what worked on your farm..."
                  className="h-10 min-w-0 flex-1 rounded-lg border border-[#2A4033] bg-[#111D18] px-3 text-sm text-[#F0F5F2] placeholder:text-[#6B7B72] outline-none focus:border-[#34D399]"
                />
                <button
                  type="submit"
                  disabled={!replyDraft.trim() || isSubmitting}
                  className="inline-flex h-10 shrink-0 items-center gap-1.5 rounded-lg bg-[#34D399] px-4 text-xs font-bold text-[#07150F] transition-colors hover:bg-[#6EE7B7] disabled:cursor-not-allowed disabled:opacity-50"
                >
                  <Send className="size-3.5" />
                  {isSubmitting ? 'Posting...' : 'Reply'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ===================================================================== */}
      {/* MODAL 3: EVENT DETAILS ("LEARN MORE")                                 */}
      {/* ===================================================================== */}
      {activeEvent && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-black/75 p-4 backdrop-blur-sm"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) setActiveEventId(null);
          }}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="event-detail-title"
            className="flex max-h-[90dvh] w-full max-w-2xl flex-col overflow-hidden rounded-xl border border-[#2A4033] bg-[#111D18] shadow-2xl"
          >
            <div className="flex items-start justify-between gap-3 border-b border-[#24372D] p-5">
              <div>
                <span
                  className={`inline-block rounded-full border px-2.5 py-0.5 text-[10px] font-bold ${EVENT_CATEGORY_BADGE[activeEvent.category]}`}
                >
                  {activeEvent.category}
                </span>
                <h2 id="event-detail-title" className="mt-2 text-lg font-bold text-[#F0F5F2]">
                  {activeEvent.title}
                </h2>
                <p className="mt-1 text-xs text-[#9AA9A0]">
                  Hosted by <strong className="text-[#E7EFEA]">{activeEvent.organizer}</strong>
                </p>
              </div>
              <button
                type="button"
                onClick={() => setActiveEventId(null)}
                aria-label="Close event details"
                className="flex size-8 shrink-0 items-center justify-center rounded-lg border border-[#24372D] text-[#9AA9A0] hover:text-white"
              >
                <X className="size-4" />
              </button>
            </div>

            <div className="flex-1 space-y-5 overflow-y-auto p-5">
              <div className="grid gap-3 rounded-lg border border-[#24372D] bg-[#0B1511] p-4 sm:grid-cols-2">
                <div className="flex items-start gap-2.5 text-xs">
                  <CalendarDays className="mt-0.5 size-4 shrink-0 text-[#60A5FA]" />
                  <div>
                    <p className="font-bold text-[#F0F5F2]">
                      {formatEventDateRange(activeEvent.eventDate, activeEvent.endDate)}
                    </p>
                    <p className="text-[#829189]">
                      {formatEventTimeWindow(activeEvent.startTime, activeEvent.endTime)}
                    </p>
                  </div>
                </div>
                <div className="flex items-start gap-2.5 text-xs">
                  <MapPin className="mt-0.5 size-4 shrink-0 text-[#34D399]" />
                  <div>
                    <p className="font-bold text-[#F0F5F2]">{activeEvent.venue}</p>
                    <p className="text-[#829189]">{activeEvent.county}</p>
                  </div>
                </div>
                <div className="flex items-start gap-2.5 text-xs">
                  <Users className="mt-0.5 size-4 shrink-0 text-[#FCD34D]" />
                  <div>
                    <p className="font-bold text-[#F0F5F2]">
                      {activeEvent.isOpenCapacity || activeEvent.spotsTotal === null
                        ? 'Open capacity'
                        : `${Math.max(0, activeEvent.spotsTotal - activeEvent.spotsUsed)} spots remaining`}
                    </p>
                    <p className="text-[#829189]">
                      {activeEvent.spotsTotal
                        ? `${activeEvent.spotsUsed} / ${activeEvent.spotsTotal} registered`
                        : `${activeEvent.spotsUsed} ${activeEvent.spotsUsed === 1 ? 'RSVP' : 'RSVPs'} recorded`}
                    </p>
                  </div>
                </div>
                <div className="flex items-start gap-2.5 text-xs">
                  <Ticket className="mt-0.5 size-4 shrink-0 text-[#67E8F9]" />
                  <div>
                    <p className="font-bold text-[#F0F5F2]">{activeEvent.entryFeeLabel}</p>
                    <p className="text-[#829189]">Entry details</p>
                  </div>
                </div>
              </div>

              {activeEvent.summary && (
                <div>
                  <h3 className="text-xs font-bold uppercase tracking-[0.14em] text-[#829189]">
                    About this event
                  </h3>
                  <p className="mt-2 text-sm leading-relaxed text-[#C4D0C9]">
                    {activeEvent.summary}
                  </p>
                </div>
              )}

              {activeEvent.agenda.length > 0 && (
                <div>
                  <h3 className="text-xs font-bold uppercase tracking-[0.14em] text-[#829189]">
                    Program agenda
                  </h3>
                  <div className="mt-2 space-y-2">
                    {activeEvent.agenda.map((slot) => (
                      <div
                        key={`${slot.time}-${slot.item}`}
                        className="flex items-start gap-3 rounded-lg border border-[#1E3027] bg-[#0B1511] px-3.5 py-2.5 text-xs"
                      >
                        <span className="shrink-0 font-mono font-bold text-[#60A5FA]">
                          {slot.time}
                        </span>
                        <span className="text-[#E7EFEA]">{slot.item}</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {activeEvent.whatToBring.length > 0 && (
                <div>
                  <h3 className="text-xs font-bold uppercase tracking-[0.14em] text-[#829189]">
                    What to bring
                  </h3>
                  <ul className="mt-2 space-y-1.5">
                    {activeEvent.whatToBring.map((item) => (
                      <li key={item} className="flex items-start gap-2 text-xs text-[#C4D0C9]">
                        <Check className="mt-0.5 size-3.5 shrink-0 text-[#34D399]" />
                        <span>{item}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2.5 border-t border-[#24372D] bg-[#0B1511] p-4">
              <button
                type="button"
                onClick={() => {
                  downloadEventIcs(activeEvent);
                  onNotify(`Calendar invite (.ics) downloaded for "${activeEvent.title}".`);
                }}
                className="inline-flex min-h-10 items-center gap-2 rounded-lg border border-[#2A4033] bg-[#111D18] px-4 text-xs font-bold text-[#E7EFEA] hover:border-[#60A5FA]/50"
              >
                <CalendarPlus className="size-4 text-[#60A5FA]" />
                Add to calendar (.ics)
              </button>

              <button
                type="button"
                onClick={() => void handleToggleEventRsvp(activeEvent.id)}
                className={`inline-flex min-h-10 items-center gap-2 rounded-lg px-5 text-xs font-bold transition-colors ${
                  rsvpedEventSet.has(activeEvent.id)
                    ? 'border border-[#34D399]/50 bg-[#34D399]/15 text-[#6EE7B7] hover:bg-[#34D399]/25'
                    : 'bg-[#2563EB] text-white hover:bg-[#3B82F6]'
                }`}
              >
                {rsvpedEventSet.has(activeEvent.id) ? (
                  <>
                    <Check className="size-4" />
                    RSVP Confirmed
                  </>
                ) : (
                  'Confirm RSVP'
                )}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ===================================================================== */}
      {/* MODAL 4: POST / HOST EVENT                                            */}
      {/* ===================================================================== */}
      {createEventModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-black/75 p-4 backdrop-blur-sm"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) setCreateEventModalOpen(false);
          }}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="post-event-title"
            className="flex max-h-[90dvh] w-full max-w-xl flex-col overflow-hidden rounded-xl border border-[#2A4033] bg-[#111D18] shadow-2xl"
          >
            <div className="flex items-start justify-between gap-3 border-b border-[#24372D] p-5">
              <div>
                <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-[#60A5FA]">
                  COMMUNITY EVENTS
                </p>
                <h2 id="post-event-title" className="mt-1 text-lg font-bold text-[#F0F5F2]">
                  Post an Agricultural Event
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setCreateEventModalOpen(false)}
                aria-label="Close post event dialog"
                className="flex size-8 items-center justify-center rounded-lg border border-[#24372D] text-[#9AA9A0] hover:text-white"
              >
                <X className="size-4" />
              </button>
            </div>

            <form
              onSubmit={(e) => void handleCreateEvent(e)}
              className="flex-1 space-y-3.5 overflow-y-auto p-5"
            >
              <label className="block text-xs font-semibold text-[#C4D0C9]">
                Event title *
                <input
                  type="text"
                  required
                  value={eventTitle}
                  onChange={(e) => setEventTitle(e.target.value)}
                  placeholder="Enter official event name"
                  className="mt-1.5 h-11 w-full rounded-lg border border-[#2A4033] bg-[#0B1511] px-3 text-sm text-[#F0F5F2] placeholder:text-[#6B7B72] outline-none focus:border-[#60A5FA]"
                />
              </label>

              <div className="grid gap-3 sm:grid-cols-2">
                <label className="block text-xs font-semibold text-[#C4D0C9]">
                  Category *
                  <select
                    value={eventCategory}
                    onChange={(e) => setEventCategory(e.target.value as CommunityEventCategory)}
                    className="mt-1.5 h-11 w-full rounded-lg border border-[#2A4033] bg-[#0B1511] px-3 text-sm text-[#F0F5F2] outline-none focus:border-[#60A5FA]"
                  >
                    {EVENT_CATEGORIES.map((cat) => (
                      <option key={cat} value={cat}>
                        {cat}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="block text-xs font-semibold text-[#C4D0C9]">
                  Organizer
                  <input
                    type="text"
                    value={eventOrganizer}
                    onChange={(e) => setEventOrganizer(e.target.value)}
                    placeholder="Host organization or co-op"
                    className="mt-1.5 h-11 w-full rounded-lg border border-[#2A4033] bg-[#0B1511] px-3 text-sm text-[#F0F5F2] placeholder:text-[#6B7B72] outline-none focus:border-[#60A5FA]"
                  />
                </label>
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <label className="block text-xs font-semibold text-[#C4D0C9]">
                  Venue *
                  <input
                    type="text"
                    required
                    value={eventVenue}
                    onChange={(e) => setEventVenue(e.target.value)}
                    placeholder="Showground, hall, or training center"
                    className="mt-1.5 h-11 w-full rounded-lg border border-[#2A4033] bg-[#0B1511] px-3 text-sm text-[#F0F5F2] placeholder:text-[#6B7B72] outline-none focus:border-[#60A5FA]"
                  />
                </label>

                <label className="block text-xs font-semibold text-[#C4D0C9]">
                  County / Location
                  <input
                    type="text"
                    value={eventCounty}
                    onChange={(e) => setEventCounty(e.target.value)}
                    placeholder="County or town"
                    className="mt-1.5 h-11 w-full rounded-lg border border-[#2A4033] bg-[#0B1511] px-3 text-sm text-[#F0F5F2] placeholder:text-[#6B7B72] outline-none focus:border-[#60A5FA]"
                  />
                </label>
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <label className="block text-xs font-semibold text-[#C4D0C9]">
                  Start date *
                  <input
                    type="date"
                    required
                    value={eventDate}
                    onChange={(e) => setEventDate(e.target.value)}
                    className="mt-1.5 h-11 w-full rounded-lg border border-[#2A4033] bg-[#0B1511] px-3 text-sm text-[#F0F5F2] outline-none focus:border-[#60A5FA]"
                  />
                </label>

                <label className="block text-xs font-semibold text-[#C4D0C9]">
                  End date (optional)
                  <input
                    type="date"
                    value={eventEndDate}
                    min={eventDate || undefined}
                    onChange={(e) => setEventEndDate(e.target.value)}
                    className="mt-1.5 h-11 w-full rounded-lg border border-[#2A4033] bg-[#0B1511] px-3 text-sm text-[#F0F5F2] outline-none focus:border-[#60A5FA]"
                  />
                </label>
              </div>

              <div className="grid gap-3 sm:grid-cols-3">
                <label className="block text-xs font-semibold text-[#C4D0C9]">
                  Start time
                  <input
                    type="time"
                    value={eventStartTime}
                    onChange={(e) => setEventStartTime(e.target.value)}
                    className="mt-1.5 h-11 w-full rounded-lg border border-[#2A4033] bg-[#0B1511] px-3 text-xs text-[#F0F5F2] outline-none focus:border-[#60A5FA]"
                  />
                </label>

                <label className="block text-xs font-semibold text-[#C4D0C9]">
                  End time
                  <input
                    type="time"
                    value={eventEndTime}
                    onChange={(e) => setEventEndTime(e.target.value)}
                    className="mt-1.5 h-11 w-full rounded-lg border border-[#2A4033] bg-[#0B1511] px-3 text-xs text-[#F0F5F2] outline-none focus:border-[#60A5FA]"
                  />
                </label>

                <label className="block text-xs font-semibold text-[#C4D0C9]">
                  Entry fee
                  <input
                    type="text"
                    value={eventEntryFee}
                    onChange={(e) => setEventEntryFee(e.target.value)}
                    placeholder="Free Entry / KSh 500"
                    className="mt-1.5 h-11 w-full rounded-lg border border-[#2A4033] bg-[#0B1511] px-3 text-xs text-[#F0F5F2] outline-none focus:border-[#60A5FA]"
                  />
                </label>
              </div>

              <div className="rounded-lg border border-[#24372D] bg-[#0B1511] p-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-[#C4D0C9]">Attendance capacity</span>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => setEventIsOpenCapacity(true)}
                      className={`rounded-md px-2.5 py-1 text-[11px] font-bold ${
                        eventIsOpenCapacity
                          ? 'bg-[#60A5FA]/20 text-[#93C5FD]'
                          : 'text-[#829189] hover:text-white'
                      }`}
                    >
                      Open
                    </button>
                    <button
                      type="button"
                      onClick={() => setEventIsOpenCapacity(false)}
                      className={`rounded-md px-2.5 py-1 text-[11px] font-bold ${
                        !eventIsOpenCapacity
                          ? 'bg-[#60A5FA]/20 text-[#93C5FD]'
                          : 'text-[#829189] hover:text-white'
                      }`}
                    >
                      Limited seats
                    </button>
                  </div>
                </div>
                {!eventIsOpenCapacity && (
                  <label className="mt-2.5 block text-[11px] font-semibold text-[#9AA9A0]">
                    Total seats available
                    <input
                      type="number"
                      min={1}
                      value={eventCapacityInput}
                      onChange={(e) => setEventCapacityInput(e.target.value)}
                      className="mt-1 h-9 w-full rounded-md border border-[#2A4033] bg-[#111D18] px-3 text-xs text-[#F0F5F2] outline-none focus:border-[#60A5FA]"
                    />
                  </label>
                )}
              </div>

              <label className="block text-xs font-semibold text-[#C4D0C9]">
                Event overview
                <textarea
                  rows={3}
                  value={eventSummary}
                  onChange={(e) => setEventSummary(e.target.value)}
                  placeholder="Describe what attendees will learn or access..."
                  className="mt-1.5 w-full rounded-lg border border-[#2A4033] bg-[#0B1511] p-3 text-sm text-[#F0F5F2] placeholder:text-[#6B7B72] outline-none focus:border-[#60A5FA]"
                />
              </label>

              <label className="block text-xs font-semibold text-[#C4D0C9]">
                Highlights (comma separated, optional)
                <input
                  type="text"
                  value={eventHighlightsInput}
                  onChange={(e) => setEventHighlightsInput(e.target.value)}
                  placeholder="e.g. Vaccination Desk, Feed Demos, Breeder Showcase"
                  className="mt-1.5 h-10 w-full rounded-lg border border-[#2A4033] bg-[#0B1511] px-3 text-xs text-[#F0F5F2] placeholder:text-[#6B7B72] outline-none focus:border-[#60A5FA]"
                />
              </label>

              <div className="grid gap-3 sm:grid-cols-2">
                <label className="block text-xs font-semibold text-[#C4D0C9]">
                  Agenda (one item per line, optional)
                  <textarea
                    rows={3}
                    value={eventAgendaInput}
                    onChange={(e) => setEventAgendaInput(e.target.value)}
                    placeholder={'09:00 AM - Registration\n11:00 AM - Field Demo'}
                    className="mt-1.5 w-full rounded-lg border border-[#2A4033] bg-[#0B1511] p-2.5 text-xs text-[#F0F5F2] placeholder:text-[#6B7B72] outline-none focus:border-[#60A5FA]"
                  />
                </label>

                <label className="block text-xs font-semibold text-[#C4D0C9]">
                  What to bring (one per line, optional)
                  <textarea
                    rows={3}
                    value={eventBringInput}
                    onChange={(e) => setEventBringInput(e.target.value)}
                    placeholder={'Herd notebook\nRecent health records'}
                    className="mt-1.5 w-full rounded-lg border border-[#2A4033] bg-[#0B1511] p-2.5 text-xs text-[#F0F5F2] placeholder:text-[#6B7B72] outline-none focus:border-[#60A5FA]"
                  />
                </label>
              </div>

              <div className="flex items-center justify-end gap-2.5 border-t border-[#1D2E25] pt-4">
                <button
                  type="button"
                  onClick={() => setCreateEventModalOpen(false)}
                  className="min-h-10 rounded-lg border border-[#2A4033] px-4 text-xs font-semibold text-[#9AA9A0] hover:text-white"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="inline-flex min-h-10 items-center gap-2 rounded-lg bg-[#2563EB] px-5 text-xs font-bold text-white hover:bg-[#3B82F6] disabled:opacity-60"
                >
                  <CalendarPlus className="size-3.5" />
                  {isSubmitting ? 'Publishing...' : 'Publish event'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ===================================================================== */}
      {/* MODAL 5: ADD LEARNING GUIDE                                           */}
      {/* ===================================================================== */}
      {createGuideModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-black/75 p-4 backdrop-blur-sm"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) setCreateGuideModalOpen(false);
          }}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="add-guide-title"
            className="flex max-h-[90dvh] w-full max-w-xl flex-col overflow-hidden rounded-xl border border-[#2A4033] bg-[#111D18] shadow-2xl"
          >
            <div className="flex items-start justify-between gap-3 border-b border-[#24372D] p-5">
              <div>
                <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-[#FCD34D]">
                  LEARNING LIBRARY
                </p>
                <h2 id="add-guide-title" className="mt-1 text-lg font-bold text-[#F0F5F2]">
                  Add Learning Guide / Playbook
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setCreateGuideModalOpen(false)}
                aria-label="Close add guide dialog"
                className="flex size-8 items-center justify-center rounded-lg border border-[#24372D] text-[#9AA9A0] hover:text-white"
              >
                <X className="size-4" />
              </button>
            </div>

            <form
              onSubmit={(e) => void handleCreateGuide(e)}
              className="flex-1 space-y-3.5 overflow-y-auto p-5"
            >
              <label className="block text-xs font-semibold text-[#C4D0C9]">
                Guide title *
                <input
                  type="text"
                  required
                  value={guideTitle}
                  onChange={(e) => setGuideTitle(e.target.value)}
                  placeholder="Enter guide or checklist title"
                  className="mt-1.5 h-11 w-full rounded-lg border border-[#2A4033] bg-[#0B1511] px-3 text-sm text-[#F0F5F2] placeholder:text-[#6B7B72] outline-none focus:border-[#FBBF24]"
                />
              </label>

              <div className="grid gap-3 sm:grid-cols-3">
                <label className="block text-xs font-semibold text-[#C4D0C9]">
                  Category
                  <select
                    value={guideCategory}
                    onChange={(e) => setGuideCategory(e.target.value as LearningCategory)}
                    className="mt-1.5 h-10 w-full rounded-lg border border-[#2A4033] bg-[#0B1511] px-2.5 text-xs text-[#F0F5F2] outline-none focus:border-[#FBBF24]"
                  >
                    {LEARNING_CATEGORIES.map((cat) => (
                      <option key={cat} value={cat}>
                        {cat}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="block text-xs font-semibold text-[#C4D0C9]">
                  Format
                  <select
                    value={guideFormat}
                    onChange={(e) =>
                      setGuideFormat(
                        e.target.value as 'Playbook' | 'Checklist' | 'Seasonal Guide',
                      )
                    }
                    className="mt-1.5 h-10 w-full rounded-lg border border-[#2A4033] bg-[#0B1511] px-2.5 text-xs text-[#F0F5F2] outline-none focus:border-[#FBBF24]"
                  >
                    <option value="Playbook">Playbook</option>
                    <option value="Checklist">Checklist</option>
                    <option value="Seasonal Guide">Seasonal Guide</option>
                  </select>
                </label>

                <label className="block text-xs font-semibold text-[#C4D0C9]">
                  Level
                  <select
                    value={guideDifficulty}
                    onChange={(e) =>
                      setGuideDifficulty(
                        e.target.value as 'Beginner' | 'Intermediate' | 'Field Guide',
                      )
                    }
                    className="mt-1.5 h-10 w-full rounded-lg border border-[#2A4033] bg-[#0B1511] px-2.5 text-xs text-[#F0F5F2] outline-none focus:border-[#FBBF24]"
                  >
                    <option value="Beginner">Beginner</option>
                    <option value="Intermediate">Intermediate</option>
                    <option value="Field Guide">Field Guide</option>
                  </select>
                </label>
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <label className="block text-xs font-semibold text-[#C4D0C9]">
                  Target species
                  <input
                    type="text"
                    value={guideSpecies}
                    onChange={(e) => setGuideSpecies(e.target.value)}
                    placeholder="Dairy Cattle, Goats, All Livestock..."
                    className="mt-1.5 h-10 w-full rounded-lg border border-[#2A4033] bg-[#0B1511] px-3 text-xs text-[#F0F5F2] outline-none focus:border-[#FBBF24]"
                  />
                </label>

                <label className="block text-xs font-semibold text-[#C4D0C9]">
                  Read time (minutes)
                  <input
                    type="number"
                    min={1}
                    max={60}
                    value={guideReadMinutes}
                    onChange={(e) => setGuideReadMinutes(e.target.value)}
                    className="mt-1.5 h-10 w-full rounded-lg border border-[#2A4033] bg-[#0B1511] px-3 text-xs text-[#F0F5F2] outline-none focus:border-[#FBBF24]"
                  />
                </label>
              </div>

              <label className="block text-xs font-semibold text-[#C4D0C9]">
                Summary *
                <textarea
                  rows={3}
                  required
                  value={guideSummary}
                  onChange={(e) => setGuideSummary(e.target.value)}
                  placeholder="Brief overview of what this guide covers..."
                  className="mt-1.5 w-full rounded-lg border border-[#2A4033] bg-[#0B1511] p-3 text-sm text-[#F0F5F2] placeholder:text-[#6B7B72] outline-none focus:border-[#FBBF24]"
                />
              </label>

              <div className="grid gap-3 sm:grid-cols-2">
                <label className="block text-xs font-semibold text-[#C4D0C9]">
                  Key takeaways (one per line)
                  <textarea
                    rows={3}
                    value={guideTakeawaysInput}
                    onChange={(e) => setGuideTakeawaysInput(e.target.value)}
                    placeholder="Enter key takeaways..."
                    className="mt-1.5 w-full rounded-lg border border-[#2A4033] bg-[#0B1511] p-2.5 text-xs text-[#F0F5F2] placeholder:text-[#6B7B72] outline-none focus:border-[#FBBF24]"
                  />
                </label>

                <label className="block text-xs font-semibold text-[#C4D0C9]">
                  Farm checklist steps (one per line)
                  <textarea
                    rows={3}
                    value={guideChecklistInput}
                    onChange={(e) => setGuideChecklistInput(e.target.value)}
                    placeholder="Enter actionable steps..."
                    className="mt-1.5 w-full rounded-lg border border-[#2A4033] bg-[#0B1511] p-2.5 text-xs text-[#F0F5F2] placeholder:text-[#6B7B72] outline-none focus:border-[#FBBF24]"
                  />
                </label>
              </div>

              <label className="block text-xs font-semibold text-[#C4D0C9]">
                Veterinary / safety note (optional)
                <input
                  type="text"
                  value={guideSafetyNote}
                  onChange={(e) => setGuideSafetyNote(e.target.value)}
                  placeholder="Withdrawal reminder or when to call a vet..."
                  className="mt-1.5 h-10 w-full rounded-lg border border-[#2A4033] bg-[#0B1511] px-3 text-xs text-[#F0F5F2] placeholder:text-[#6B7B72] outline-none focus:border-[#FBBF24]"
                />
              </label>

              <div className="flex items-center justify-end gap-2.5 border-t border-[#1D2E25] pt-4">
                <button
                  type="button"
                  onClick={() => setCreateGuideModalOpen(false)}
                  className="min-h-10 rounded-lg border border-[#2A4033] px-4 text-xs font-semibold text-[#9AA9A0] hover:text-white"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="inline-flex min-h-10 items-center gap-2 rounded-lg bg-[#FBBF24] px-5 text-xs font-bold text-[#1A1305] hover:bg-[#FCD34D] disabled:opacity-60"
                >
                  <Plus className="size-3.5" />
                  {isSubmitting ? 'Publishing...' : 'Publish guide'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ===================================================================== */}
      {/* MODAL 6: LEARNING GUIDE READER                                        */}
      {/* ===================================================================== */}
      {activeGuide && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-black/75 p-4 backdrop-blur-sm"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) setActiveGuideId(null);
          }}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="guide-reader-title"
            className="flex max-h-[90dvh] w-full max-w-2xl flex-col overflow-hidden rounded-xl border border-[#2A4033] bg-[#111D18] shadow-2xl"
          >
            <div className="flex items-start justify-between gap-3 border-b border-[#24372D] p-5">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <span className="rounded-full border border-[#FBBF24]/35 bg-[#FBBF24]/15 px-2.5 py-0.5 text-[10px] font-bold text-[#FCD34D]">
                    {activeGuide.category}
                  </span>
                  <span className="text-[11px] text-[#829189]">
                    {activeGuide.format} · {activeGuide.readMinutes} min read · {activeGuide.species}
                  </span>
                </div>
                <h2 id="guide-reader-title" className="mt-2 text-lg font-bold text-[#F0F5F2]">
                  {activeGuide.title}
                </h2>
                <p className="mt-1 text-xs text-[#829189]">
                  By <strong className="text-[#E7EFEA]">{activeGuide.author}</strong> ·{' '}
                  {formatPostedDate(activeGuide.createdAtIso)}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setActiveGuideId(null)}
                aria-label="Close playbook"
                className="flex size-8 shrink-0 items-center justify-center rounded-lg border border-[#24372D] text-[#9AA9A0] hover:text-white"
              >
                <X className="size-4" />
              </button>
            </div>

            <div className="flex-1 space-y-5 overflow-y-auto p-5">
              <p className="text-sm leading-relaxed text-[#C4D0C9]">{activeGuide.summary}</p>

              {activeGuide.keyTakeaways.length > 0 && (
                <div>
                  <h3 className="text-xs font-bold uppercase tracking-[0.14em] text-[#829189]">
                    Key field takeaways
                  </h3>
                  <ul className="mt-2.5 space-y-2">
                    {activeGuide.keyTakeaways.map((point) => (
                      <li
                        key={point}
                        className="flex items-start gap-2.5 rounded-lg border border-[#1E3027] bg-[#0B1511] px-3.5 py-2.5 text-xs leading-relaxed text-[#E7EFEA]"
                      >
                        <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-[#34D399]" />
                        <span>{point}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              {activeGuide.checklist.length > 0 && (
                <div>
                  <h3 className="text-xs font-bold uppercase tracking-[0.14em] text-[#829189]">
                    Interactive farm checklist
                  </h3>
                  <div className="mt-2.5 space-y-2">
                    {activeGuide.checklist.map((step) => {
                      const checked = (prefs.checkedGuideItems[activeGuide.id] ?? []).includes(step);
                      return (
                        <button
                          key={step}
                          type="button"
                          onClick={() => handleToggleChecklistItem(activeGuide.id, step)}
                          className={`flex w-full items-start gap-2.5 rounded-lg border px-3.5 py-2.5 text-left text-xs transition-colors ${
                            checked
                              ? 'border-[#34D399]/40 bg-[#34D399]/10 text-[#6EE7B7]'
                              : 'border-[#24372D] bg-[#0B1511] text-[#C4D0C9] hover:border-[#34D399]/30'
                          }`}
                        >
                          <span
                            className={`mt-0.5 flex size-4 shrink-0 items-center justify-center rounded border ${
                              checked
                                ? 'border-[#34D399] bg-[#34D399] text-[#07150F]'
                                : 'border-[#3B5446]'
                            }`}
                          >
                            {checked && <Check className="size-3" />}
                          </span>
                          <span className={checked ? 'line-through opacity-80' : ''}>{step}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {activeGuide.safetyNote && (
                <div className="rounded-lg border border-[#FBBF24]/30 bg-[#FBBF24]/10 p-3.5">
                  <p className="flex items-center gap-1.5 text-xs font-bold text-[#FCD34D]">
                    <AlertTriangle className="size-4" />
                    Veterinary safety note
                  </p>
                  <p className="mt-1 text-xs leading-relaxed text-[#E7EFEA]">
                    {activeGuide.safetyNote}
                  </p>
                </div>
              )}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2.5 border-t border-[#24372D] bg-[#0B1511] p-4">
              <button
                type="button"
                onClick={() => handleToggleGuideBookmark(activeGuide.id)}
                className={`inline-flex min-h-10 items-center gap-2 rounded-lg border px-4 text-xs font-bold ${
                  savedGuideSet.has(activeGuide.id)
                    ? 'border-[#FBBF24]/50 bg-[#FBBF24]/15 text-[#FCD34D]'
                    : 'border-[#2A4033] bg-[#111D18] text-[#E7EFEA]'
                }`}
              >
                <Bookmark className="size-4" />
                {savedGuideSet.has(activeGuide.id) ? 'Saved' : 'Save playbook'}
              </button>

              <button
                type="button"
                onClick={() => handleToggleGuideComplete(activeGuide.id)}
                className={`inline-flex min-h-10 items-center gap-2 rounded-lg px-5 text-xs font-bold ${
                  completedGuideSet.has(activeGuide.id)
                    ? 'border border-[#34D399]/50 bg-[#34D399]/15 text-[#6EE7B7]'
                    : 'bg-[#34D399] text-[#07150F] hover:bg-[#6EE7B7]'
                }`}
              >
                <CheckCircle2 className="size-4" />
                {completedGuideSet.has(activeGuide.id) ? 'Completed ✓' : 'Mark as completed'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ===================================================================== */}
      {/* MODAL 7: CREATE FARMER GROUP                                          */}
      {/* ===================================================================== */}
      {createGroupModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-black/75 p-4 backdrop-blur-sm"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) setCreateGroupModalOpen(false);
          }}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="create-group-title"
            className="my-auto max-h-[90dvh] w-full max-w-lg overflow-y-auto rounded-xl border border-[#2A4033] bg-[#111D18] p-4 shadow-2xl sm:p-6"
          >
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-[#67E8F9]">
                  FARMER GROUPS
                </p>
                <h2 id="create-group-title" className="mt-1 text-lg font-bold text-[#F0F5F2]">
                  Create a Farmer Group
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setCreateGroupModalOpen(false)}
                aria-label="Close create group dialog"
                className="flex size-8 shrink-0 items-center justify-center rounded-lg border border-[#24372D] text-[#9AA9A0] hover:text-white"
              >
                <X className="size-4" />
              </button>
            </div>

            <form onSubmit={(e) => void handleCreateGroup(e)} className="mt-4 space-y-3.5">
              <label className="block text-xs font-semibold text-[#C4D0C9]">
                Group name *
                <input
                  type="text"
                  required
                  value={groupName}
                  onChange={(e) => setGroupName(e.target.value)}
                  placeholder="Enter group or cooperative name"
                  className="mt-1.5 h-11 w-full rounded-lg border border-[#2A4033] bg-[#0B1511] px-3 text-sm text-[#F0F5F2] placeholder:text-[#6B7B72] outline-none focus:border-[#22D3EE]"
                />
              </label>

              <div className="grid gap-3 sm:grid-cols-2">
                <label className="block text-xs font-semibold text-[#C4D0C9]">
                  County / Region
                  <input
                    type="text"
                    value={groupCounty}
                    onChange={(e) => setGroupCounty(e.target.value)}
                    placeholder="County or region"
                    className="mt-1.5 h-11 w-full rounded-lg border border-[#2A4033] bg-[#0B1511] px-3 text-sm text-[#F0F5F2] outline-none focus:border-[#22D3EE]"
                  />
                </label>

                <label className="block text-xs font-semibold text-[#C4D0C9]">
                  Focus area *
                  <input
                    type="text"
                    required
                    value={groupFocus}
                    onChange={(e) => setGroupFocus(e.target.value)}
                    placeholder="e.g. Dairy Yield, Goat Breeding"
                    className="mt-1.5 h-11 w-full rounded-lg border border-[#2A4033] bg-[#0B1511] px-3 text-sm text-[#F0F5F2] placeholder:text-[#6B7B72] outline-none focus:border-[#22D3EE]"
                  />
                </label>
              </div>

              <label className="block text-xs font-semibold text-[#C4D0C9]">
                Group lead / Coordinator
                <input
                  type="text"
                  value={groupMentor}
                  onChange={(e) => setGroupMentor(e.target.value)}
                  placeholder="Coordinator name"
                  className="mt-1.5 h-11 w-full rounded-lg border border-[#2A4033] bg-[#0B1511] px-3 text-sm text-[#F0F5F2] outline-none focus:border-[#22D3EE]"
                />
              </label>

              <label className="block text-xs font-semibold text-[#C4D0C9]">
                Description
                <textarea
                  rows={3}
                  value={groupDescription}
                  onChange={(e) => setGroupDescription(e.target.value)}
                  placeholder="What does this group collaborate on?"
                  className="mt-1.5 w-full rounded-lg border border-[#2A4033] bg-[#0B1511] p-3 text-sm text-[#F0F5F2] placeholder:text-[#6B7B72] outline-none focus:border-[#22D3EE]"
                />
              </label>

              <div className="flex items-center justify-end gap-2.5 border-t border-[#1D2E25] pt-4">
                <button
                  type="button"
                  onClick={() => setCreateGroupModalOpen(false)}
                  className="min-h-10 rounded-lg border border-[#2A4033] px-4 text-xs font-semibold text-[#9AA9A0] hover:text-white"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="inline-flex min-h-10 items-center gap-2 rounded-lg bg-[#34D399] px-5 text-xs font-bold text-[#07150F] hover:bg-[#6EE7B7] disabled:opacity-60"
                >
                  <Plus className="size-3.5" />
                  {isSubmitting ? 'Creating...' : 'Create group'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ===================================================================== */}
      {/* MODAL 8: COMMUNITY GUIDELINES                                         */}
      {/* ===================================================================== */}
      {guidelinesOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-black/75 p-4 backdrop-blur-sm"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) setGuidelinesOpen(false);
          }}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="guidelines-modal-title"
            className="my-auto max-h-[90dvh] w-full max-w-md overflow-y-auto rounded-xl border border-[#2A4033] bg-[#111D18] p-4 shadow-2xl sm:p-6"
          >
            <div className="flex items-start justify-between gap-3">
              <h2 id="guidelines-modal-title" className="min-w-0 text-lg font-bold text-[#F0F5F2]">
                OleraiRanchly Community Guidelines
              </h2>
              <button
                type="button"
                onClick={() => setGuidelinesOpen(false)}
                aria-label="Close guidelines"
                className="flex size-8 shrink-0 items-center justify-center rounded-lg border border-[#24372D] text-[#9AA9A0] hover:text-white"
              >
                <X className="size-4" />
              </button>
            </div>
            <ul className="mt-4 space-y-2.5 text-xs leading-relaxed text-[#C4D0C9]">
              <li className="flex items-start gap-2">
                <Check className="mt-0.5 size-4 shrink-0 text-[#34D399]" />
                <span>
                  <strong className="text-[#F0F5F2]">Respect &amp; practical sharing:</strong> Share real farm observations and clearly label personal experience vs. veterinary prescriptions.
                </span>
              </li>
              <li className="flex items-start gap-2">
                <Check className="mt-0.5 size-4 shrink-0 text-[#34D399]" />
                <span>
                  <strong className="text-[#F0F5F2]">Drug &amp; withdrawal safety:</strong> Never recommend antibiotics without mentioning proper dosage confirmation and milk/meat withdrawal windows.
                </span>
              </li>
              <li className="flex items-start gap-2">
                <Check className="mt-0.5 size-4 shrink-0 text-[#34D399]" />
                <span>
                  <strong className="text-[#F0F5F2]">Emergency escalation:</strong> For acute distress, dystocia, or suspected notifiable diseases, contact a licensed veterinarian immediately.
                </span>
              </li>
              <li className="flex items-start gap-2">
                <Check className="mt-0.5 size-4 shrink-0 text-[#34D399]" />
                <span>
                  <strong className="text-[#F0F5F2]">Protect privacy:</strong> Avoid sharing sensitive personal IDs, private payment details, or unverified third-party phone numbers publicly.
                </span>
              </li>
            </ul>
            <button
              type="button"
              onClick={() => setGuidelinesOpen(false)}
              className="mt-5 flex min-h-10 w-full items-center justify-center rounded-lg bg-[#34D399] text-xs font-bold text-[#07150F] hover:bg-[#6EE7B7]"
            >
              Got it
            </button>
          </div>
        </div>
      )}

      {reportTarget && (
        <div
          className="fixed inset-0 z-[60] flex items-center justify-center overflow-y-auto bg-black/75 p-4 backdrop-blur-sm"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget && !reportSubmitting) setReportTarget(null);
          }}
        >
          <form
            role="dialog"
            aria-modal="true"
            aria-labelledby="ugc-report-modal-title"
            onSubmit={(e) => void handleSubmitReport(e)}
            className="my-auto max-h-[90dvh] w-full max-w-md space-y-4 overflow-y-auto rounded-xl border border-[#FBBF24]/35 bg-[#111D18] p-4 shadow-2xl sm:p-6"
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 id="ugc-report-modal-title" className="text-base font-bold text-[#F0F5F2]">
                  Report content
                </h2>
                <p className="mt-0.5 text-xs text-[#829189]">
                  By {reportTarget.authorName} · &ldquo;{reportTarget.preview}&rdquo;
                </p>
              </div>
              <button
                type="button"
                onClick={() => setReportTarget(null)}
                aria-label="Close report dialog"
                className="flex size-8 shrink-0 items-center justify-center rounded-lg border border-[#24372D] text-[#9AA9A0] hover:text-white"
              >
                <X className="size-4" />
              </button>
            </div>

            <label className="block text-xs font-semibold text-[#C4D0C9]">
              Reason for report
              <select
                value={reportReason}
                onChange={(e) => setReportReason(e.target.value)}
                className="mt-1.5 h-10 w-full rounded-lg border border-[#2A4033] bg-[#0B1511] px-3 text-xs text-[#F0F5F2] outline-none focus:border-[#34D399]"
              >
                {UGC_REPORT_REASONS.map((reason) => (
                  <option key={reason} value={reason}>
                    {reason}
                  </option>
                ))}
              </select>
            </label>

            <label className="block text-xs font-semibold text-[#C4D0C9]">
              Additional details (optional)
              <textarea
                rows={3}
                value={reportDetails}
                onChange={(e) => setReportDetails(e.target.value)}
                placeholder="Share any helpful context for moderators..."
                className="mt-1.5 w-full rounded-lg border border-[#2A4033] bg-[#0B1511] p-3 text-xs text-[#F0F5F2] placeholder:text-[#596A60] outline-none focus:border-[#34D399]"
              />
            </label>

            <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
              <button
                type="button"
                disabled={reportSubmitting}
                onClick={() => {
                  const target = reportTarget;
                  setReportTarget(null);
                  void handleBlockAuthor(target.reportedUserIdentifier, target.authorName);
                }}
                className="inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-[#F97362]/40 px-3 text-xs font-semibold text-[#FCA5A5] hover:bg-[#F97362]/10"
              >
                <Ban className="size-3.5" />
                Block user too
              </button>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={reportSubmitting}
                  onClick={() => setReportTarget(null)}
                  className="min-h-9 rounded-lg border border-[#24372D] px-3 text-xs font-semibold text-[#9AA9A0] hover:text-white"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={reportSubmitting}
                  className="min-h-9 rounded-lg bg-[#FBBF24] px-4 text-xs font-bold text-[#07150F] hover:bg-[#FCD34D] disabled:opacity-60"
                >
                  {reportSubmitting ? 'Submitting…' : 'Submit report'}
                </button>
              </div>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
