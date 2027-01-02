// Local mock mode for screenshots: http://localhost:8081/?demo=fr (or ?demo=en).
// No network at all: a fake account, feed and comments kept in memory.
// Extra URL parameters (optional):
//   guest=1                      signed-out landing
//   plan=none|standard|premium   subscription of the fake account (default standard)
//   blocked=1                    blocked account
//   tab=feed|reels|jojo|me       first tab
//   screen=signin|signup|forgot|inbox|username|reset|payment
//   sheet=comments               opens the comments of the first post
import { Image, Platform } from 'react-native';
import type { Account, Feed, FeedStory, FeedVideo, VideoComment } from './social';
import { GATE_BG_IMAGE, PAYMENT_BG_IMAGE, VIDEO_BG_IMAGE } from '../data/media';

const query = (): URLSearchParams | null =>
    Platform.OS === 'web' && typeof window !== 'undefined' ? new URLSearchParams(window.location.search) : null;

export const isDemoMode = (): boolean => query()?.has('demo') ?? false;

export const demoParam = (name: string): string | null => (isDemoMode() ? query()?.get(name) ?? null : null);

export const demoLanguage = (): 'fr' | 'en' | null => {
    const value = demoParam('demo');
    return value === 'fr' || value === 'en' ? value : isDemoMode() ? 'fr' : null;
};

/** Turns a bundled image into a URL usable by <Image> and <video poster>. */
export const assetUri = (asset: unknown): string | null => {
    if (typeof asset === 'string') return asset;
    if (typeof asset === 'object' && asset !== null && 'uri' in asset && typeof (asset as { uri: unknown }).uri === 'string') {
        return (asset as { uri: string }).uri;
    }
    if (typeof asset === 'number' && Platform.OS === 'web') {
        // Expo aliases this module to the asset registry the bundled images are registered in.
        try {
            const registry = require('react-native-web/dist/modules/AssetRegistry') as {
                getAssetByID: (id: number) => { httpServerLocation: string; name: string; type: string; scales: number[] } | undefined;
            };
            const entry = registry.getAssetByID(asset);
            if (entry) {
                const scale = entry.scales?.[0] ?? 1;
                return `${entry.httpServerLocation}/${entry.name}${scale !== 1 ? `@${scale}x` : ''}.${entry.type}`;
            }
        } catch {
            // fall through
        }
    }
    if (typeof asset === 'number') {
        const resolver = (Image as unknown as { resolveAssetSource?: (source: number) => { uri?: string } | null }).resolveAssetSource;
        return resolver?.(asset)?.uri ?? null;
    }
    return null;
};

const hoursAgo = (hours: number) => new Date(Date.now() - hours * 3600 * 1000).toISOString();

const COVERS = [GATE_BG_IMAGE, VIDEO_BG_IMAGE, PAYMENT_BG_IMAGE];
const cover = (index: number) => assetUri(COVERS[index % COVERS.length]);

const demoPlan = (): Account['plan'] => {
    const value = demoParam('plan');
    return value === 'none' || value === 'premium' ? value : 'standard';
};

let account: Account | null = null;
const getAccount = (): Account => {
    // On /admin the demo visitor is Jojo, and stays so when "viewing as a member".
    if (!account && typeof window !== 'undefined' && window.location.pathname.startsWith('/admin')) {
        account = {
            id: 'demo-admin',
            email: 'jojo@gmail.com',
            username: 'jojo',
            bio: '',
            avatarUrl: null,
            role: 'admin',
            isAdmin: true,
            isBlocked: false,
            plan: 'premium',
            expiresAt: null,
        };
    }
    if (!account) {
        const planValue = demoPlan();
        account = {
            id: 'demo-user',
            email: 'amina@example.com',
            username: demoParam('screen') === 'username' ? null : 'amina.k',
            bio: 'Fan de la première heure ✨',
            avatarUrl: null,
            role: 'user',
            isAdmin: false,
            isBlocked: demoParam('blocked') === '1',
            plan: planValue,
            expiresAt: planValue === 'none' ? null : new Date(Date.now() + 12 * 86400000).toISOString(),
        };
    }
    return account;
};

/** Signed-out demo (landing or auth screens). */
let signedInOverride: boolean | null = null;
export const isDemoGuest = (): boolean =>
    signedInOverride !== null
        ? !signedInOverride
        : demoParam('guest') === '1' || ['signin', 'signup', 'forgot', 'inbox'].includes(demoParam('screen') ?? '');

/** Demo sign-in / sign-out: the feed is rebuilt for the new state. */
export const setDemoSignedIn = (signedIn: boolean) => {
    signedInOverride = signedIn;
    videos = null;
    likedOrder = null;
    savedOrder = null;
};

const canSee = (visibility: FeedVideo['visibility']): boolean => {
    const planValue = isDemoGuest() ? 'none' : getAccount().plan;
    if (visibility === 'public') return true;
    if (visibility === 'members') return planValue !== 'none';
    return planValue === 'premium';
};

interface SeedPost {
    title: string;
    caption: string;
    visibility: FeedVideo['visibility'];
    hours: number;
    pinned?: boolean;
    likes: number;
    commentsEnabled?: boolean;
    photo?: boolean;
}

const SEED: SeedPost[] = [
    {
        title: 'Bienvenue',
        caption: 'Bienvenue dans mon univers privé 💜 Ici je poste mes vidéos exclusives chaque semaine. Abonnez-vous pour ne rien rater et dites-moi en commentaire ce que vous voulez voir ensuite !',
        visibility: 'public', hours: 50, pinned: true, likes: 1284,
    },
    { title: 'Backstage', caption: 'Dans les coulisses du dernier tournage 🎬', visibility: 'members', hours: 2, likes: 342 },
    { title: 'Premium', caption: 'Rien que pour mes Premium 👑', visibility: 'premium', hours: 7, likes: 911 },
    { title: 'Golden hour', caption: 'Golden hour à Lomé ☀️', visibility: 'public', hours: 26, likes: 2210 },
    { title: 'Session', caption: 'Nouvelle session photo, vous préférez laquelle ?', visibility: 'members', hours: 75, likes: 530, commentsEnabled: false },
    { title: 'Exclu', caption: 'Exclusivité Premium de la semaine 🔥', visibility: 'premium', hours: 140, likes: 1490 },
    { title: 'Merci', caption: 'Merci pour vos messages, je vous lis tous ❤️', visibility: 'public', hours: 300, likes: 860 },
    // Photo posts (listed last to keep the ids above; the feed sorts by date).
    { title: 'Portrait', caption: 'Nouvelle photo 📸', visibility: 'public', hours: 1, likes: 415, photo: true },
    { title: 'Shooting', caption: 'La photo réservée aux Premium ✨', visibility: 'premium', hours: 30, likes: 604, photo: true },
];

let videos: FeedVideo[] | null = null;
const getVideos = (): FeedVideo[] => {
    if (!videos) {
        videos = SEED.map((seed, index) => {
            const locked = !canSee(seed.visibility);
            return {
                id: `demo-${index + 1}`,
                mediaType: seed.photo ? 'photo' as const : 'video' as const,
                imageUrl: seed.photo && !locked ? cover(index) : null,
                title: locked ? 'Vidéo réservée' : seed.title,
                caption: locked ? '' : seed.caption,
                visibility: seed.visibility,
                createdAt: hoursAgo(seed.hours),
                pinned: !!seed.pinned,
                archived: false,
                commentsEnabled: seed.commentsEnabled ?? true,
                locked,
                videoUrl: null,
                coverUrl: cover(index),
                likeCount: seed.likes,
                commentCount: index === 0 ? 4 : (index * 7) % 23,
                viewCount: null,
                likedByMe: index === 3,
                savedByMe: index === 0 || index === 3,
            };
        });
        videos.sort((a, b) => Number(b.pinned) - Number(a.pinned) || Date.parse(b.createdAt) - Date.parse(a.createdAt));
    }
    return videos;
};

const STORY_SEED: { visibility: FeedVideo['visibility']; hours: number; seen?: boolean }[] = [
    { visibility: 'public', hours: 20, seen: true },
    { visibility: 'public', hours: 5 },
    { visibility: 'members', hours: 3 },
    { visibility: 'premium', hours: 1 },
];

const getStories = (): FeedStory[] => STORY_SEED.map((seed, index) => {
    const locked = !canSee(seed.visibility);
    return {
        id: `demo-story-${index + 1}`,
        mediaType: 'photo',
        url: locked ? null : cover(index + 1),
        createdAt: hoursAgo(seed.hours),
        visibility: seed.visibility,
        locked,
        seen: !!seed.seen && !isDemoGuest(),
    };
});

const jojo = { id: 'demo-admin', username: 'jojo', avatarUrl: null, isAdmin: true };
const fan = (id: string, username: string) => ({ id, username, avatarUrl: null, isAdmin: false });

let comments: Record<string, VideoComment[]> | null = null;
const getComments = (): Record<string, VideoComment[]> => {
    if (!comments) {
        comments = {
            'demo-1': [
                { id: 'c1', parentId: null, body: 'Trop hâte de voir la suite 😍', createdAt: hoursAgo(40), user: fan('u1', 'kofi.b'), mine: false },
                { id: 'c2', parentId: 'c1', body: 'Bientôt, promis 💜', createdAt: hoursAgo(39), user: jojo, mine: false },
                { id: 'c3', parentId: null, body: 'La meilleure page, sans discussion', createdAt: hoursAgo(12), user: fan('u2', 'sena_92'), mine: false },
                { id: 'c4', parentId: null, body: 'Je viens de prendre le Premium 🔥', createdAt: hoursAgo(1), user: fan('demo-user', 'amina.k'), mine: true },
            ],
        };
    }
    return comments;
};

let likedOrder: string[] | null = null;
let savedOrder: string[] | null = null;
const liked = () => (likedOrder ??= getVideos().filter((video) => video.likedByMe).map((video) => video.id));
const saved = () => (savedOrder ??= getVideos().filter((video) => video.savedByMe).map((video) => video.id));

const wait = <T,>(value: T, ms = 250) => new Promise<T>((resolve) => setTimeout(() => resolve(value), ms));

export const demoApi = {
    getMyAccount: () => wait({ ...getAccount() }, 150),
    updateMyProfile: (params: { username: string; bio: string; avatarUrl: string | null }) => {
        account = { ...getAccount(), username: params.username, bio: params.bio, avatarUrl: params.avatarUrl };
        return wait({ ...account });
    },
    uploadAvatar: (file: Blob) => wait(URL.createObjectURL(file)),
    activate: (planValue: 'standard' | 'premium', months = 1) => {
        const current = getAccount();
        const base = current.plan === planValue && current.expiresAt ? Date.parse(current.expiresAt) : Date.now();
        account = {
            ...current,
            plan: planValue,
            expiresAt: new Date(Math.max(base, Date.now()) + 30 * months * 86400000).toISOString(),
        };
        videos = null;
        return { plan: planValue, expiresAt: account.expiresAt as string };
    },
    loadFeed: (): Promise<Feed> => wait({
        plan: getAccount().plan,
        isAdmin: false,
        videos: getVideos().map((video) => ({ ...video })),
        stories: getStories(),
        creator: null,
    }, 350),
    toggleLike: (videoId: string) => {
        const video = getVideos().find((item) => item.id === videoId);
        if (!video) return Promise.reject(new Error('not found'));
        video.likedByMe = !video.likedByMe;
        video.likeCount += video.likedByMe ? 1 : -1;
        likedOrder = video.likedByMe ? [videoId, ...liked()] : liked().filter((id) => id !== videoId);
        return wait({ liked: video.likedByMe, likeCount: video.likeCount });
    },
    toggleSave: (videoId: string) => {
        const video = getVideos().find((item) => item.id === videoId);
        if (!video) return Promise.reject(new Error('not found'));
        video.savedByMe = !video.savedByMe;
        savedOrder = video.savedByMe ? [videoId, ...saved()] : saved().filter((id) => id !== videoId);
        return wait({ saved: video.savedByMe });
    },
    savedIds: () => wait([...saved()]),
    likedIds: () => wait([...liked()]),
    listComments: (videoId: string) => wait([...(getComments()[videoId] ?? [])]),
    addComment: (videoId: string, body: string, parentId: string | null) => {
        const me = getAccount();
        const comment: VideoComment = {
            id: `c-${Date.now()}`,
            parentId,
            body,
            createdAt: new Date().toISOString(),
            user: { id: me.id, username: me.username, avatarUrl: me.avatarUrl, isAdmin: false },
            mine: true,
        };
        const store = getComments();
        store[videoId] = [...(store[videoId] ?? []), comment];
        const video = getVideos().find((item) => item.id === videoId);
        if (video) video.commentCount += 1;
        return wait(comment);
    },
    deleteComment: (commentId: string) => {
        const store = getComments();
        for (const key of Object.keys(store)) {
            store[key] = store[key].filter((comment) => comment.id !== commentId && comment.parentId !== commentId);
        }
        return wait(undefined);
    },
};
