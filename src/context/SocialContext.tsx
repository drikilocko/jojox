// Feed state shared by every tab, optimistic likes / saves, and the overlays
// (comments sheet, post viewer, stories, private messages) opened from anywhere.
import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { Animated, StyleSheet, View } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { supabase } from '../lib/supabase';
import {
    Creator,
    Feed,
    FeedStory,
    FeedVideo,
    loadFeed,
    myLikedVideoIds,
    mySavedVideoIds,
    recordStoryView,
    recordView,
    toggleLike,
    toggleSave,
} from '../lib/social';
import { stableUrl } from '../lib/stableUrl';
import { chatUnreadCount, CHAT_UNREAD_POLL_MS } from '../lib/chat';
import { demoParam, isDemoMode } from '../lib/demo';
import { LocalizedText as Text, useLanguage } from './LanguageContext';
import { useVip } from './VipContext';
import { CommentsSheet } from '../components/social/CommentsSheet';
import { PostViewer } from '../components/social/PostViewer';
import { StoryViewer } from '../components/social/StoryViewer';
import { ChatScreen } from '../screens/social/ChatScreen';
import { A, C } from '../components/social/theme';

const SEEN_STORIES_KEY = '@jojo/seen-stories-v1';
const STORY_LIFETIME_MS = 24 * 3600 * 1000;

export const DEFAULT_CREATOR: Creator = {
    username: 'jojo',
    displayName: 'Jojo',
    avatarUrl: null,
    bio: null,
};

interface SocialContextType {
    videos: FeedVideo[];
    plan: Feed['plan'];
    isAdmin: boolean;
    creator: Creator;
    loading: boolean;
    error: string | null;
    /** `silent` reloads in the background: no spinner, media keeps playing. */
    refresh: (silent?: boolean) => Promise<void>;
    like: (videoId: string, onlyLike?: boolean) => void;
    save: (videoId: string) => void;
    view: (videoId: string) => void;
    bumpCommentCount: (videoId: string, delta: number) => void;
    stories: FeedStory[];
    seenStories: Set<string>;
    markStorySeen: (storyId: string) => void;
    savedIds: string[] | null;
    likedIds: string[] | null;
    refreshMyLists: () => Promise<void>;
    openComments: (videoId: string) => void;
    openPost: (videoIds: string[], index: number) => void;
    openStory: (index: number) => void;
    openChat: () => void;
    unreadChat: number;
    refreshUnread: () => void;
    toast: (message: string) => void;
    /** True when the visitor may like / comment; otherwise asks to sign up or explains the block. */
    canInteract: () => boolean;
}

const SocialContext = createContext<SocialContextType | undefined>(undefined);

export const SocialProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
    const { userId, account, status, openAuth } = useVip();
    const { language } = useLanguage();
    const en = language === 'en';
    const [feed, setFeed] = useState<Feed | null>(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);
    const [seenStories, setSeenStories] = useState<Set<string>>(new Set());
    const [savedIds, setSavedIds] = useState<string[] | null>(null);
    const [likedIds, setLikedIds] = useState<string[] | null>(null);
    const [commentsFor, setCommentsFor] = useState<string | null>(() =>
        (isDemoMode() && demoParam('sheet') === 'comments' ? 'demo-1' : null));
    const [postViewer, setPostViewer] = useState<{ ids: string[]; index: number } | null>(null);
    const [storyIndex, setStoryIndex] = useState<number | null>(null);
    const [chatOpen, setChatOpen] = useState(() => isDemoMode() && demoParam('screen') === 'chat');
    const [unreadChat, setUnreadChat] = useState(0);
    const [toastMessage, setToastMessage] = useState<string | null>(null);
    const toastOpacity = useRef(new Animated.Value(0)).current;
    const toastTimer = useRef<ReturnType<typeof setTimeout>>();
    const viewed = useRef(new Set<string>());
    const pending = useRef(new Set<string>());
    const feedRef = useRef<Feed | null>(null);
    feedRef.current = feed;

    const toast = useCallback((message: string) => {
        setToastMessage(message);
        clearTimeout(toastTimer.current);
        Animated.timing(toastOpacity, { toValue: 1, duration: 160, useNativeDriver: false }).start();
        toastTimer.current = setTimeout(() => {
            Animated.timing(toastOpacity, { toValue: 0, duration: 260, useNativeDriver: false }).start(() => setToastMessage(null));
        }, 2600);
    }, [toastOpacity]);

    const request = useRef(0);
    const refresh = useCallback(async (silent = false) => {
        if (status === 'loading') return;
        const current = ++request.current;
        if (!silent) {
            setLoading(true);
            setError(null);
        }
        try {
            let token: string | null = null;
            if (status === 'signed-in' && !isDemoMode()) {
                const { data } = await supabase.auth.getSession();
                token = data.session?.access_token ?? null;
            }
            const next = await loadFeed(token);
            // A slower, older request must not overwrite a newer one.
            if (current !== request.current) return;
            setError(null);
            setFeed({
                ...next,
                videos: next.videos.map((video) => ({
                    ...video,
                    videoUrl: stableUrl(video.videoUrl),
                    imageUrl: stableUrl(video.imageUrl),
                    coverUrl: stableUrl(video.coverUrl),
                })),
                stories: next.stories.map((story) => ({ ...story, url: stableUrl(story.url) })),
            });
        } catch (loadError: unknown) {
            console.error('Unable to load the feed.', loadError);
            if (!silent) setError(en ? 'Unable to load the posts.' : 'Impossible de charger les publications.');
        } finally {
            if (current === request.current) setLoading(false);
        }
    }, [status, en]);

    // Reload when the visitor signs in / out or the subscription changes (after a payment).
    useEffect(() => {
        void refresh();
    }, [status, userId, account?.plan, account?.expiresAt]); // eslint-disable-line react-hooks/exhaustive-deps

    useEffect(() => {
        AsyncStorage.getItem(SEEN_STORIES_KEY)
            .then((value) => {
                const ids: unknown = value ? JSON.parse(value) : [];
                if (Array.isArray(ids)) setSeenStories(new Set(ids.filter((id): id is string => typeof id === 'string')));
            })
            .catch(() => undefined);
    }, []);

    const refreshMyLists = useCallback(async () => {
        if (status !== 'signed-in') {
            setSavedIds(null);
            setLikedIds(null);
            return;
        }
        try {
            const [saved, liked] = await Promise.all([mySavedVideoIds(), myLikedVideoIds()]);
            setSavedIds(saved);
            setLikedIds(liked);
        } catch (listError: unknown) {
            console.error('Unable to load saved / liked posts.', listError);
            setSavedIds((current) => current ?? []);
            setLikedIds((current) => current ?? []);
        }
    }, [status]);

    useEffect(() => {
        setSavedIds(null);
        setLikedIds(null);
    }, [userId]);

    const refreshUnread = useCallback(() => {
        if (status !== 'signed-in') {
            setUnreadChat(0);
            return;
        }
        chatUnreadCount().then(setUnreadChat).catch(() => undefined);
    }, [status]);

    useEffect(() => {
        refreshUnread();
        if (status !== 'signed-in') return;
        const timer = setInterval(refreshUnread, CHAT_UNREAD_POLL_MS);
        return () => clearInterval(timer);
    }, [refreshUnread, status]);

    const patchVideo = useCallback((videoId: string, patch: Partial<FeedVideo> | ((video: FeedVideo) => Partial<FeedVideo>)) => {
        setFeed((current) => current && {
            ...current,
            videos: current.videos.map((video) =>
                video.id === videoId ? { ...video, ...(typeof patch === 'function' ? patch(video) : patch) } : video),
        });
    }, []);

    const canInteract = useCallback((): boolean => {
        if (status !== 'signed-in') {
            openAuth('signup');
            return false;
        }
        if (account?.isBlocked) {
            toast(en
                ? 'Your account is blocked: you can no longer like or comment.'
                : 'Votre compte est bloqué : vous ne pouvez plus aimer ni commenter.');
            return false;
        }
        return true;
    }, [status, account?.isBlocked, openAuth, toast, en]);

    const like = useCallback((videoId: string, onlyLike = false) => {
        const video = feedRef.current?.videos.find((item) => item.id === videoId);
        if (!video || video.locked || pending.current.has(`like:${videoId}`)) return;
        if (onlyLike && video.likedByMe) return;
        if (!canInteract()) return;

        const before = { likedByMe: video.likedByMe, likeCount: video.likeCount };
        patchVideo(videoId, { likedByMe: !before.likedByMe, likeCount: Math.max(0, before.likeCount + (before.likedByMe ? -1 : 1)) });
        pending.current.add(`like:${videoId}`);
        toggleLike(videoId)
            .then((result) => {
                patchVideo(videoId, { likedByMe: result.liked, likeCount: result.likeCount });
                setLikedIds((ids) => ids && (result.liked ? [videoId, ...ids.filter((id) => id !== videoId)] : ids.filter((id) => id !== videoId)));
            })
            .catch((likeError: unknown) => {
                console.error('Unable to like the post.', likeError);
                patchVideo(videoId, before);
                toast(en ? 'The like could not be saved.' : 'Le j’aime n’a pas pu être enregistré.');
            })
            .finally(() => pending.current.delete(`like:${videoId}`));
    }, [canInteract, patchVideo, toast, en]);

    const save = useCallback((videoId: string) => {
        const video = feedRef.current?.videos.find((item) => item.id === videoId);
        if (!video || pending.current.has(`save:${videoId}`)) return;
        if (status !== 'signed-in') {
            openAuth('signup');
            return;
        }
        if (video.locked) return;

        const before = video.savedByMe;
        patchVideo(videoId, { savedByMe: !before });
        pending.current.add(`save:${videoId}`);
        toggleSave(videoId)
            .then((result) => {
                patchVideo(videoId, { savedByMe: result.saved });
                setSavedIds((ids) => ids && (result.saved ? [videoId, ...ids.filter((id) => id !== videoId)] : ids.filter((id) => id !== videoId)));
                toast(result.saved
                    ? en ? 'Saved to your space' : 'Enregistré dans votre espace'
                    : en ? 'Removed from saved' : 'Retiré des enregistrements');
            })
            .catch((saveError: unknown) => {
                console.error('Unable to save the post.', saveError);
                patchVideo(videoId, { savedByMe: before });
                toast(en ? 'Could not save the post.' : 'Impossible d’enregistrer la publication.');
            })
            .finally(() => pending.current.delete(`save:${videoId}`));
    }, [status, openAuth, patchVideo, toast, en]);

    const view = useCallback((videoId: string) => {
        if (status !== 'signed-in' || viewed.current.has(videoId)) return;
        viewed.current.add(videoId);
        recordView(videoId).catch((viewError: unknown) => {
            viewed.current.delete(videoId);
            console.error('Unable to record the view.', viewError);
        });
    }, [status]);

    const bumpCommentCount = useCallback((videoId: string, delta: number) => {
        patchVideo(videoId, (video) => ({ commentCount: Math.max(0, video.commentCount + delta) }));
    }, [patchVideo]);

    const markStorySeen = useCallback((storyId: string) => {
        const story = feedRef.current?.stories.find((item) => item.id === storyId);
        if (status === 'signed-in' && story && !story.locked && !story.seen && !viewed.current.has(`story:${storyId}`)) {
            viewed.current.add(`story:${storyId}`);
            recordStoryView(storyId).catch((viewError: unknown) => {
                viewed.current.delete(`story:${storyId}`);
                console.error('Unable to record the story view.', viewError);
            });
        }
        setSeenStories((current) => {
            // A locked story has not been watched: its ring stays.
            if (current.has(storyId) || story?.locked) return current;
            const next = new Set(current);
            next.add(storyId);
            AsyncStorage.setItem(SEEN_STORIES_KEY, JSON.stringify([...next].slice(-200))).catch(() => undefined);
            return next;
        });
    }, [status]);

    // Archived posts only reach the admin: the feed shows what members see.
    const videos = useMemo(() => (feed?.videos ?? []).filter((video) => !video.archived), [feed]);
    // Jojo's stories of the last 24 h, oldest first.
    const stories = useMemo(
        () => (feed?.stories ?? []).filter((story) => Date.now() - Date.parse(story.createdAt) < STORY_LIFETIME_MS),
        [feed],
    );
    // Seen on this device, or recorded on the account.
    const allSeenStories = useMemo(
        () => new Set([...seenStories, ...stories.filter((story) => story.seen).map((story) => story.id)]),
        [seenStories, stories],
    );

    const value: SocialContextType = {
        videos,
        plan: feed?.plan ?? 'none',
        isAdmin: feed?.isAdmin ?? false,
        creator: feed?.creator ?? DEFAULT_CREATOR,
        loading,
        error,
        refresh,
        like,
        save,
        view,
        bumpCommentCount,
        stories,
        seenStories: allSeenStories,
        markStorySeen,
        savedIds,
        likedIds,
        refreshMyLists,
        openComments: setCommentsFor,
        openPost: (ids, index) => setPostViewer({ ids, index }),
        openStory: setStoryIndex,
        openChat: () => {
            if (status !== 'signed-in') {
                openAuth('signin');
                return;
            }
            setChatOpen(true);
        },
        unreadChat,
        refreshUnread,
        toast,
        canInteract,
    };

    return (
        <SocialContext.Provider value={value}>
            {children}
            {postViewer && (
                <PostViewer ids={postViewer.ids} initialIndex={postViewer.index} onClose={() => setPostViewer(null)} />
            )}
            {storyIndex !== null && (
                <StoryViewer startIndex={storyIndex} onClose={() => setStoryIndex(null)} />
            )}
            {chatOpen && (
                <ChatScreen onClose={() => { setChatOpen(false); refreshUnread(); }} />
            )}
            {commentsFor && <CommentsSheet videoId={commentsFor} onClose={() => setCommentsFor(null)} />}
            {toastMessage && (
                <View pointerEvents="none" style={styles.toastWrap}>
                    <Animated.View style={[styles.toast, { opacity: toastOpacity }]}>
                        <Text style={styles.toastText}>{toastMessage}</Text>
                    </Animated.View>
                </View>
            )}
        </SocialContext.Provider>
    );
};

export const useSocial = () => {
    const context = useContext(SocialContext);
    if (!context) throw new Error('useSocial must be used within a SocialProvider');
    return context;
};

const styles = StyleSheet.create({
    toastWrap: {
        position: 'absolute',
        left: 0,
        right: 0,
        bottom: 92,
        alignItems: 'center',
        zIndex: 3000,
    },
    toast: {
        maxWidth: 420,
        marginHorizontal: 16,
        paddingHorizontal: 16,
        paddingVertical: 11,
        borderRadius: 12,
        backgroundColor: A('deep', 96),
        borderWidth: 1,
        borderColor: A('lilac', 35),
    },
    toastText: {
        color: C.strong,
        fontSize: 14,
        fontWeight: '600',
        textAlign: 'center',
    },
});
