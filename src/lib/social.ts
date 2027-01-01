// Client API of the social app: account, feed, likes, saves, views and comments.
// Everything goes through the RPCs / edge function described in the shared contract.
// With `?demo` in the URL the calls are answered locally by src/lib/demo.ts (no network).
import { supabase, supabasePublishableKey, supabaseUrl, getErrorMessage } from './supabase';
import { demoApi, isDemoMode } from './demo';

export type MemberPlan = 'none' | 'standard' | 'premium';
export type Visibility = 'public' | 'members' | 'premium';

export interface Account {
    id: string;
    email: string;
    username: string | null;
    bio: string;
    avatarUrl: string | null;
    role: string;
    isAdmin: boolean;
    isBlocked: boolean;
    plan: MemberPlan;
    expiresAt: string | null;
}

export type MediaType = 'video' | 'photo';

/** A story of the last 24 h. `url` is null when the visitor may not see it. */
export interface FeedStory {
    id: string;
    mediaType: MediaType;
    url: string | null;
    createdAt: string;
    visibility: Visibility;
    locked: boolean;
    seen: boolean;
}

/** A post of the feed (video or photo). */
export interface FeedVideo {
    id: string;
    mediaType: MediaType;
    /** Photo posts only, when unlocked. */
    imageUrl: string | null;
    title: string;
    caption: string;
    visibility: Visibility;
    createdAt: string;
    pinned: boolean;
    archived: boolean;
    commentsEnabled: boolean;
    locked: boolean;
    videoUrl: string | null;
    coverUrl: string | null;
    likeCount: number;
    commentCount: number;
    viewCount: number | null;
    likedByMe: boolean;
    savedByMe: boolean;
}

export interface Creator {
    username: string;
    displayName: string;
    avatarUrl: string | null;
    bio: string | null;
}

export interface Feed {
    plan: MemberPlan;
    isAdmin: boolean;
    videos: FeedVideo[];
    stories: FeedStory[];
    /** Optional in the response; the app falls back to the built-in Jojo profile. */
    creator: Creator | null;
}

export interface CommentUser {
    id: string;
    username: string | null;
    avatarUrl: string | null;
    isAdmin: boolean;
}

export interface VideoComment {
    id: string;
    parentId: string | null;
    body: string;
    createdAt: string;
    user: CommentUser;
    mine: boolean;
    hidden?: boolean;
}

/** An error from an RPC, with the Postgres error code when there is one (e.g. 23505, 54000). */
export class SocialError extends Error {
    code: string | null;

    constructor(message: string, code: string | null = null) {
        super(message);
        this.code = code;
    }
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
    typeof value === 'object' && value !== null && !Array.isArray(value);

const str = (value: unknown, fallback = ''): string => (typeof value === 'string' ? value : fallback);
const strOrNull = (value: unknown): string | null => (typeof value === 'string' && value ? value : null);
const num = (value: unknown): number => (typeof value === 'number' && Number.isFinite(value) ? value : 0);
const bool = (value: unknown, fallback = false): boolean => (typeof value === 'boolean' ? value : fallback);
const plan = (value: unknown): MemberPlan => (value === 'standard' || value === 'premium' ? value : 'none');

const toSocialError = (error: unknown): SocialError => {
    if (error instanceof SocialError) return error;
    const code = isRecord(error) && typeof error.code === 'string' ? error.code : null;
    return new SocialError(getErrorMessage(error), code);
};

async function rpc<T = unknown>(name: string, args?: Record<string, unknown>): Promise<T> {
    const { data, error } = await supabase.rpc(name, args ?? {});
    if (error) throw toSocialError(error);
    return data as T;
}

export const parseAccount = (value: unknown): Account => {
    if (!isRecord(value) || typeof value.id !== 'string') {
        throw new SocialError('Invalid account data.');
    }
    const role = str(value.role, 'user');
    return {
        id: value.id,
        email: str(value.email),
        username: strOrNull(value.username),
        bio: str(value.bio),
        avatarUrl: strOrNull(value.avatarUrl),
        role,
        isAdmin: role === 'admin',
        isBlocked: bool(value.isBlocked),
        plan: plan(value.plan),
        expiresAt: strOrNull(value.expiresAt),
    };
};

const parseVideo = (value: unknown): FeedVideo | null => {
    if (!isRecord(value) || typeof value.id !== 'string') return null;
    const visibility: Visibility = value.visibility === 'members' || value.visibility === 'premium' ? value.visibility : 'public';
    const locked = bool(value.locked);
    const mediaType: MediaType = value.mediaType === 'photo' ? 'photo' : 'video';
    return {
        id: value.id,
        mediaType,
        imageUrl: locked || mediaType !== 'photo' ? null : strOrNull(value.imageUrl),
        title: str(value.title),
        caption: str(value.caption, str(value.description)),
        visibility,
        createdAt: str(value.createdAt, new Date().toISOString()),
        pinned: bool(value.pinned),
        archived: bool(value.archived),
        commentsEnabled: bool(value.commentsEnabled, true),
        locked,
        videoUrl: locked || mediaType === 'photo' ? null : strOrNull(value.videoUrl) ?? strOrNull(value.url),
        coverUrl: strOrNull(value.coverUrl),
        likeCount: num(value.likeCount),
        commentCount: num(value.commentCount),
        viewCount: typeof value.viewCount === 'number' ? value.viewCount : null,
        likedByMe: bool(value.likedByMe),
        savedByMe: bool(value.savedByMe),
    };
};

const parseStory = (value: unknown): FeedStory | null => {
    if (!isRecord(value) || typeof value.id !== 'string') return null;
    const locked = bool(value.locked, true);
    return {
        id: value.id,
        mediaType: value.mediaType === 'video' ? 'video' : 'photo',
        url: locked ? null : strOrNull(value.url),
        createdAt: str(value.createdAt, new Date().toISOString()),
        visibility: value.visibility === 'members' || value.visibility === 'premium' ? value.visibility : 'public',
        locked,
        seen: bool(value.seen),
    };
};

const parseComment = (value: unknown): VideoComment | null => {
    if (!isRecord(value) || typeof value.id !== 'string') return null;
    const user = isRecord(value.user) ? value.user : {};
    return {
        id: value.id,
        parentId: strOrNull(value.parentId),
        body: str(value.body),
        createdAt: str(value.createdAt, new Date().toISOString()),
        user: {
            id: str(user.id),
            username: strOrNull(user.username),
            avatarUrl: strOrNull(user.avatarUrl),
            isAdmin: bool(user.isAdmin),
        },
        mine: bool(value.mine),
        hidden: typeof value.hidden === 'boolean' ? value.hidden : undefined,
    };
};

const parseIdList = (value: unknown): string[] =>
    Array.isArray(value)
        ? value.map((item) => (typeof item === 'string' ? item : isRecord(item) ? str(item.id, str(item.videoId)) : '')).filter(Boolean)
        : [];

// ---------------------------------------------------------------- account

export async function getMyAccount(): Promise<Account> {
    if (isDemoMode()) return demoApi.getMyAccount();
    return parseAccount(await rpc('get_my_account'));
}

export async function updateMyProfile(params: { username: string; bio: string; avatarUrl: string | null }): Promise<Account> {
    if (isDemoMode()) return demoApi.updateMyProfile(params);
    return parseAccount(await rpc('update_my_profile', {
        p_username: params.username,
        p_bio: params.bio,
        p_avatar_url: params.avatarUrl,
    }));
}

const AVATAR_TYPES: Record<string, string> = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' };
export const AVATAR_MAX_BYTES = 2 * 1024 * 1024;

/** Uploads a new avatar to avatars/<uid>/… and returns its public URL. */
export async function uploadAvatar(userId: string, file: Blob): Promise<string> {
    const extension = AVATAR_TYPES[file.type];
    if (!extension) throw new SocialError('unsupported-type', 'avatar-type');
    if (file.size > AVATAR_MAX_BYTES) throw new SocialError('too-large', 'avatar-size');
    if (isDemoMode()) return demoApi.uploadAvatar(file);

    const path = `${userId}/avatar-${Date.now()}.${extension}`;
    const { error } = await supabase.storage.from('avatars').upload(path, file, {
        contentType: file.type,
        cacheControl: '3600',
        upsert: true,
    });
    if (error) throw toSocialError(error);
    return supabase.storage.from('avatars').getPublicUrl(path).data.publicUrl;
}

// ---------------------------------------------------------------- feed

/** Loads the feed; with a token the server adds the member / premium posts and my likes and saves. */
export async function loadFeed(accessToken: string | null): Promise<Feed> {
    if (isDemoMode()) return demoApi.loadFeed();

    let response: Response;
    try {
        response = await fetch(`${supabaseUrl}/functions/v1/video-library`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                apikey: supabasePublishableKey,
                Authorization: `Bearer ${accessToken ?? supabasePublishableKey}`,
            },
            body: JSON.stringify({ action: 'feed' }),
        });
    } catch {
        throw new SocialError('network');
    }

    let body: unknown;
    try {
        body = await response.json();
    } catch {
        throw new SocialError(`HTTP ${response.status}`);
    }
    if (!response.ok) {
        throw new SocialError(isRecord(body) && typeof body.error === 'string' ? body.error : `HTTP ${response.status}`);
    }
    if (!isRecord(body) || !Array.isArray(body.videos)) throw new SocialError('Invalid feed.');

    const videos = body.videos.map(parseVideo).filter((video): video is FeedVideo => video !== null);
    // Pinned first, then newest (the server already sorts; this keeps optimistic edits stable).
    videos.sort((a, b) => Number(b.pinned) - Number(a.pinned) || Date.parse(b.createdAt) - Date.parse(a.createdAt));

    const creator = isRecord(body.creator)
        ? {
            username: str(body.creator.username, 'jojo'),
            displayName: str(body.creator.displayName, 'Jojo'),
            avatarUrl: strOrNull(body.creator.avatarUrl),
            bio: strOrNull(body.creator.bio),
        }
        : null;

    const stories = Array.isArray(body.stories)
        ? body.stories.map(parseStory).filter((story): story is FeedStory => story !== null)
        : [];

    return { plan: plan(body.plan), isAdmin: bool(body.isAdmin), videos, stories, creator };
}

export async function toggleLike(videoId: string): Promise<{ liked: boolean; likeCount: number }> {
    if (isDemoMode()) return demoApi.toggleLike(videoId);
    const data = await rpc<unknown>('toggle_like', { p_video_id: videoId });
    if (!isRecord(data)) throw new SocialError('Invalid response.');
    return { liked: bool(data.liked), likeCount: num(data.likeCount) };
}

export async function toggleSave(videoId: string): Promise<{ saved: boolean }> {
    if (isDemoMode()) return demoApi.toggleSave(videoId);
    const data = await rpc<unknown>('toggle_save', { p_video_id: videoId });
    if (!isRecord(data)) throw new SocialError('Invalid response.');
    return { saved: bool(data.saved) };
}

export async function recordView(videoId: string): Promise<void> {
    if (isDemoMode()) return;
    await rpc('record_view', { p_video_id: videoId });
}

export async function recordStoryView(storyId: string): Promise<void> {
    if (isDemoMode()) return;
    await rpc('record_story_view', { p_story_id: storyId });
}

export async function mySavedVideoIds(): Promise<string[]> {
    if (isDemoMode()) return demoApi.savedIds();
    return parseIdList(await rpc('my_saved_videos'));
}

export async function myLikedVideoIds(): Promise<string[]> {
    if (isDemoMode()) return demoApi.likedIds();
    return parseIdList(await rpc('my_liked_videos'));
}

// ---------------------------------------------------------------- comments

export async function listComments(videoId: string): Promise<VideoComment[]> {
    if (isDemoMode()) return demoApi.listComments(videoId);
    const data = await rpc<unknown>('list_comments', { p_video_id: videoId });
    return Array.isArray(data)
        ? data.map(parseComment).filter((comment): comment is VideoComment => comment !== null)
        : [];
}

export async function addComment(videoId: string, body: string, parentId: string | null): Promise<VideoComment> {
    if (isDemoMode()) return demoApi.addComment(videoId, body, parentId);
    const data = await rpc<unknown>('add_comment', { p_video_id: videoId, p_body: body, p_parent_id: parentId });
    const comment = parseComment(data);
    if (!comment) throw new SocialError('Invalid response.');
    return comment;
}

export async function deleteComment(commentId: string): Promise<void> {
    if (isDemoMode()) return demoApi.deleteComment(commentId);
    await rpc('delete_comment', { p_id: commentId });
}

// ---------------------------------------------------------------- helpers

export const isSubscriptionActive = (account: Pick<Account, 'plan' | 'expiresAt'> | null): boolean =>
    !!account
    && account.plan !== 'none'
    && (account.expiresAt === null || Date.parse(account.expiresAt) > Date.now());

export const activePlan = (account: Pick<Account, 'plan' | 'expiresAt'> | null): MemberPlan =>
    account && isSubscriptionActive(account) ? account.plan : 'none';

export const daysLeft = (expiresAt: string | null): number | null => {
    if (!expiresAt) return null;
    const ms = Date.parse(expiresAt) - Date.now();
    return Number.isFinite(ms) ? Math.max(0, Math.ceil(ms / 86400000)) : null;
};

/** "il y a 2 h" / "2h ago". */
export const timeAgo = (iso: string, language: 'fr' | 'en', compact = false): string => {
    const seconds = Math.max(0, (Date.now() - Date.parse(iso)) / 1000);
    const en = language === 'en';
    if (!Number.isFinite(seconds)) return '';
    if (seconds < 60) return en ? 'just now' : 'à l’instant';
    const units: [number, string, string, string, string][] = [
        [60, 'min', 'min', 'm', 'min'],
        [3600, 'h', 'h', 'h', 'h'],
        [86400, 'd', 'j', 'd', 'j'],
        [604800, 'w', 'sem', 'w', 'sem'],
    ];
    let value = Math.floor(seconds / 60);
    let unit = units[0];
    for (const candidate of units) {
        if (seconds >= candidate[0]) {
            value = Math.floor(seconds / candidate[0]);
            unit = candidate;
        }
    }
    if (unit[0] === 604800 && value > 8) {
        return new Date(iso).toLocaleDateString(en ? 'en-US' : 'fr-FR', { day: 'numeric', month: 'short' });
    }
    if (compact) return `${value}${en ? unit[3] : ` ${unit[4]}`}`;
    return en ? `${value}${unit[1] === 'min' ? ' min' : unit[1]} ago` : `il y a ${value} ${unit[2]}`;
};

/** 1 234 / 12,3 k / 1.2M */
export const formatCount = (value: number, language: 'fr' | 'en'): string => {
    const locale = language === 'en' ? 'en-US' : 'fr-FR';
    if (value < 10000) return value.toLocaleString(locale);
    if (value < 1000000) return `${(value / 1000).toLocaleString(locale, { maximumFractionDigits: 1 })}${language === 'en' ? 'K' : ' k'}`;
    return `${(value / 1000000).toLocaleString(locale, { maximumFractionDigits: 1 })}${language === 'en' ? 'M' : ' M'}`;
};

/** Plan a locked post needs: premium posts need Premium, members posts need any plan. */
export const planNeededFor = (video: Pick<FeedVideo, 'visibility'>): 'standard' | 'premium' =>
    video.visibility === 'premium' ? 'premium' : 'standard';
