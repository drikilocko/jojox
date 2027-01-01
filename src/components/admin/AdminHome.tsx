import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, RefreshControl, ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Feather } from '@expo/vector-icons';
import type { AdminAccount, AdminApi, AdminPost, AdminStory } from '../../lib/adminSocial';
import { errorText } from '../../lib/adminSocial';
import { useSocial } from '../../context/SocialContext';
import { useVip } from '../../context/VipContext';
import { demoParam } from '../../lib/demo';
import { stableUrl } from '../../lib/stableUrl';
import { FeedScreen } from '../../screens/social/FeedScreen';
import { ReelsScreen } from '../../screens/social/ReelsScreen';
import { NavItem, NavShell } from '../nav/NavShell';
import { AdminDashboard } from '../AdminDashboard';
import { EditProfileSheet } from './EditProfileSheet';
import { MembersTab } from './MembersTab';
import { MessagesTab } from './MessagesTab';
import { NewPostSheet } from './NewPostSheet';
import { NewStorySheet } from './NewStorySheet';
import { StoriesStrip } from './StoriesStrip';
import { PostGrid } from './PostGrid';
import { PostSheet } from './PostSheet';
import { ProfileHeader } from './ProfileHeader';
import { SettingsPanel } from './SettingsPanel';
import { Button, Lang, Sheet, colors, styles as ui, translator } from './ui';

type Tab = 'feed' | 'reels' | 'profile' | 'messages' | 'members' | 'stats' | 'settings';
const TABS: Tab[] = ['feed', 'reels', 'profile', 'messages', 'members', 'stats', 'settings'];

// ?demo=fr&tab=profile (or reels, messages, members, stats, settings).
const initialTab = (): Tab => {
    const value = demoParam('tab') as Tab | null;
    return value && TABS.includes(value) ? value : 'feed';
};

interface Props {
    api: AdminApi;
    language: Lang;
    setLanguage: (language: Lang) => void;
    onSignOut: () => void;
    signingOut?: boolean;
}

const UNREAD_POLL_MS = 15000;
const CONTENT_POLL_MS = 20000;

const pageHidden = () => typeof document !== 'undefined' && document.hidden;

/** The page owner's space: live feed and reels, profile grid, publishing, members, messages, statistics, settings. */
export const AdminHome: React.FC<Props> = ({ api, language, setLanguage, onSignOut, signingOut }) => {
    const t = translator(language);
    const { navigateTo } = useVip();
    const { refresh: refreshSocial } = useSocial();
    const [tab, setTab] = useState<Tab>(initialTab);
    const [grid, setGrid] = useState<'posts' | 'archive'>('posts');
    const [createOpen, setCreateOpen] = useState(false);
    const [toast, setToast] = useState<string | null>(null);
    const [account, setAccount] = useState<AdminAccount | null>(null);
    const [posts, setPosts] = useState<AdminPost[] | null>(null);
    const [memberCount, setMemberCount] = useState(0);
    const [unread, setUnread] = useState(0);
    const [error, setError] = useState<string | null>(null);
    const [refreshing, setRefreshing] = useState(false);
    const [openPostId, setOpenPostId] = useState<string | null>(null);
    const [newPostOpen, setNewPostOpen] = useState(false);
    const [newStoryOpen, setNewStoryOpen] = useState(false);
    const [stories, setStories] = useState<AdminStory[]>([]);
    const [editOpen, setEditOpen] = useState(false);

    // The feed context changes identity with the session: keep the latest without restarting timers.
    const feedRefresh = useRef(refreshSocial);
    feedRefresh.current = refreshSocial;
    const refreshFeed = useCallback(() => { void feedRefresh.current(true); }, []);

    // A list that was requested before a local change must not undo it.
    const postsRequest = useRef(0);
    const loadPosts = useCallback(async () => {
        const request = ++postsRequest.current;
        const list = await api.listPosts();
        if (request !== postsRequest.current) return;
        setPosts(list.map((post) => ({
            ...post,
            videoUrl: stableUrl(post.videoUrl),
            imageUrl: stableUrl(post.imageUrl),
            coverUrl: stableUrl(post.coverUrl),
        })));
    }, [api]);

    const loadStories = useCallback(async () => {
        const list = await api.listStories();
        setStories(list.map((story) => ({ ...story, url: stableUrl(story.url) })));
    }, [api]);

    const loadAll = useCallback(async () => {
        setError(null);
        const results = await Promise.allSettled([
            api.getAccount().then(setAccount),
            loadPosts(),
            loadStories(),
            api.memberCount().then(setMemberCount),
            api.chatUnread().then(setUnread),
        ]);
        const failed = results.find((result): result is PromiseRejectedResult => result.status === 'rejected');
        if (failed) {
            setError(errorText(failed.reason));
            setPosts((current) => current ?? []);
        }
    }, [api, loadPosts, loadStories]);

    useEffect(() => { void loadAll(); }, [loadAll]);

    useEffect(() => {
        const timer = setInterval(() => {
            if (!pageHidden()) api.chatUnread().then(setUnread).catch(() => undefined);
        }, UNREAD_POLL_MS);
        return () => clearInterval(timer);
    }, [api]);

    // New likes, comments and views show up while the page stays open.
    useEffect(() => {
        const timer = setInterval(() => {
            if (pageHidden()) return;
            const ignore = () => undefined;
            loadPosts().catch(ignore);
            loadStories().catch(ignore);
            api.memberCount().then(setMemberCount).catch(ignore);
            refreshFeed();
        }, CONTENT_POLL_MS);
        return () => clearInterval(timer);
    }, [api, loadPosts, loadStories, refreshFeed]);

    // Opening the feed or the reels shows the latest state.
    useEffect(() => {
        if (tab === 'feed' || tab === 'reels') refreshFeed();
    }, [tab, refreshFeed]);

    useEffect(() => {
        if (!toast) return;
        const timer = setTimeout(() => setToast(null), 2800);
        return () => clearTimeout(timer);
    }, [toast]);

    const refresh = async () => {
        setRefreshing(true);
        await loadAll();
        refreshFeed();
        setRefreshing(false);
    };

    const visible = useMemo(() => (posts ?? []).filter((post) => !post.archived), [posts]);
    const archived = useMemo(() => (posts ?? []).filter((post) => post.archived), [posts]);
    const totalLikes = useMemo(() => visible.reduce((total, post) => total + post.likeCount, 0), [visible]);
    const openPost = posts?.find((post) => post.id === openPostId) ?? null;

    const updateLocal = (next: AdminPost) => {
        postsRequest.current += 1;
        refreshFeed();
        setPosts((list) => {
            const updated = (list ?? []).map((post) => post.id === next.id ? next : post);
            // Pinned first, then newest, as the feed orders them.
            return updated.sort((a, b) => Number(b.pinned) - Number(a.pinned) || b.createdAt.localeCompare(a.createdAt));
        });
    };

    const emptyPosts = (
        <TouchableOpacity style={styles.empty} onPress={() => setNewPostOpen(true)} activeOpacity={0.85}>
            <View style={styles.emptyIcon}><Feather name="camera" size={28} color={colors.gold} /></View>
            <Text style={styles.emptyTitle}>{t('Partage ta première publication', 'Share your first post')}</Text>
            <Text style={ui.muted}>{t('Tes publications apparaîtront sur ton profil.', 'Your posts will appear on your profile.')}</Text>
        </TouchableOpacity>
    );

    const entry = (key: Tab, icon: React.ComponentProps<typeof Feather>['name'], label: string, badge?: number): NavItem => ({
        key,
        label,
        badge,
        active: tab === key,
        icon: (active) => <Feather name={icon} size={23} color={active ? colors.gold : colors.text} />,
        onPress: () => setTab(key),
    });
    const home = entry('feed', 'home', t('Accueil', 'Home'));
    const reels = entry('reels', 'film', 'Reels');
    const profile = entry('profile', 'grid', t('Profil', 'Profile'));
    const messages = entry('messages', 'send', 'Messages', unread || undefined);
    const create: NavItem = {
        key: 'create',
        label: t('Créer', 'Create'),
        icon: () => <Feather name="plus-square" size={24} color={colors.gold} />,
        onPress: () => setCreateOpen(true),
    };
    const members = entry('members', 'users', t('Membres', 'Members'));
    const stats = entry('stats', 'bar-chart-2', t('Statistiques', 'Insights'));
    const settings = entry('settings', 'settings', t('Paramètres', 'Settings'));

    const brand = (labels: boolean) => (
        <View style={styles.brand}>
            <Text style={styles.brandText}>{labels ? 'Jojo' : 'J'}</Text>
            {labels && <View style={styles.adminTag}><Text style={styles.adminTagText}>ADMIN</Text></View>}
            {labels && api.demo && <View style={styles.demoTag}><Text style={[styles.adminTagText, { color: colors.onViolet }]}>{t('DÉMO', 'DEMO')}</Text></View>}
        </View>
    );

    const topBar = (
        <View style={styles.topBar}>
            <View style={styles.brand}>
                <Text style={styles.brandText}>Jojo</Text>
                <View style={styles.adminTag}><Text style={styles.adminTagText}>ADMIN</Text></View>
            </View>
            <View style={styles.topActions}>
                {[members, stats, settings].map((item) => (
                    <TouchableOpacity key={item.key} onPress={item.onPress} style={styles.iconButton} accessibilityLabel={item.label}>
                        {item.icon(!!item.active)}
                    </TouchableOpacity>
                ))}
            </View>
        </View>
    );

    const errorBlock = error && (
        <View style={{ gap: 8 }}>
            <Text accessibilityRole="alert" style={ui.error}>{error}</Text>
            <Button label={t('Réessayer', 'Retry')} icon="refresh-cw" onPress={() => { void refresh(); }} />
        </View>
    );

    const profileView = (
        <>
            <ProfileHeader
                account={account}
                posts={visible.length}
                members={memberCount}
                likes={totalLikes}
                language={language}
                t={t}
                onEditProfile={() => setEditOpen(true)}
                onNewPost={() => setNewPostOpen(true)}
                onNewStory={() => setNewStoryOpen(true)}
            />

            <StoriesStrip
                stories={stories}
                language={language}
                t={t}
                onNewStory={() => setNewStoryOpen(true)}
                onDelete={async (story) => {
                    try {
                        await api.deleteStory(story);
                        setStories((list) => list.filter((item) => item.id !== story.id));
                        refreshFeed();
                    } catch (deleteError: unknown) {
                        setError(errorText(deleteError));
                    }
                }}
            />

            <View style={styles.tabs}>
                {([
                    { key: 'posts', icon: 'grid', label: t('Publications', 'Posts') },
                    { key: 'archive', icon: 'archive', label: t('Archives', 'Archive') },
                ] as const).map((item) => (
                    <TouchableOpacity
                        key={item.key}
                        style={[styles.tab, grid === item.key && styles.tabActive]}
                        onPress={() => setGrid(item.key)}
                        accessibilityRole="tab"
                        accessibilityState={{ selected: grid === item.key }}
                    >
                        <Feather name={item.icon} size={17} color={grid === item.key ? colors.text : colors.muted} />
                        <Text style={[styles.tabText, grid === item.key && { color: colors.text }]} numberOfLines={1}>{item.label}</Text>
                        {item.key === 'archive' && archived.length > 0 && (
                            <View style={styles.tabBadge}><Text style={styles.tabBadgeText}>{archived.length}</Text></View>
                        )}
                    </TouchableOpacity>
                ))}
            </View>

            {grid === 'posts' && (posts === null
                ? <ActivityIndicator color={colors.gold} style={{ marginTop: 30 }} />
                : <PostGrid posts={visible} language={language} t={t} onOpen={(post) => setOpenPostId(post.id)} empty={emptyPosts} />)}

            {grid === 'archive' && (
                <View style={{ gap: 10 }}>
                    <Text style={ui.muted}>{t('Seul toi vois les publications archivées. Ouvre-en une pour la remettre sur ton profil.', 'Only you can see archived posts. Open one to put it back on your profile.')}</Text>
                    {posts === null ? <ActivityIndicator color={colors.gold} /> : (
                        <PostGrid
                            posts={archived}
                            language={language}
                            t={t}
                            onOpen={(post) => setOpenPostId(post.id)}
                            empty={<Text style={[ui.muted, { textAlign: 'center', paddingVertical: 30 }]}>{t('Aucune publication archivée.', 'No archived posts.')}</Text>}
                        />
                    )}
                </View>
            )}
        </>
    );

    return (
        <View style={styles.screen}>
            <NavShell
                look={{
                    bg: colors.bg,
                    barBg: tab === 'reels' ? colors.reelBar : colors.bg,
                    border: colors.border,
                    activeBg: colors.surface2,
                    text: colors.text,
                    soft: colors.soft,
                    dot: colors.gold,
                    badge: '#ef4444',
                }}
                brand={brand}
                railItems={[home, reels, profile, create, messages, members, stats, settings]}
                barItems={[home, reels, create, messages, profile]}
                topBar={topBar}
            >
                {tab === 'feed' ? <FeedScreen onOpenCreator={() => setTab('profile')} />
                    : tab === 'reels' ? <ReelsScreen onOpenCreator={() => setTab('profile')} />
                        : (
                            <ScrollView
                                key={tab}
                                contentContainerStyle={styles.content}
                                keyboardShouldPersistTaps="handled"
                                refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { void refresh(); }} tintColor={colors.gold} />}
                            >
                                {errorBlock}
                                {tab === 'profile' && profileView}
                                {tab === 'members' && <MembersTab api={api} language={language} t={t} />}
                                {tab === 'messages' && <MessagesTab api={api} language={language} t={t} onUnread={setUnread} />}
                                {tab === 'stats' && <AdminDashboard language={language} demo={api.demo} />}
                                {tab === 'settings' && (
                                    <SettingsPanel
                                        demo={api.demo}
                                        email={account?.email ?? null}
                                        language={language}
                                        setLanguage={setLanguage}
                                        t={t}
                                        onPasswordChanged={() => setToast(t('Mot de passe modifié', 'Password changed'))}
                                        onEditProfile={() => setEditOpen(true)}
                                        onSignOut={onSignOut}
                                        signingOut={signingOut}
                                    />
                                )}
                            </ScrollView>
                        )}
            </NavShell>

            {toast && (
                <View pointerEvents="none" style={styles.toastWrap}>
                    <View style={styles.toast}>
                        <Feather name="check-circle" size={16} color={colors.success} />
                        <Text style={styles.toastText}>{toast}</Text>
                    </View>
                </View>
            )}

            <Sheet visible={createOpen} onClose={() => setCreateOpen(false)} title={t('Créer', 'Create')} closeLabel={t('Fermer', 'Close')}>
                <Button label={t('Nouvelle publication', 'New post')} icon="plus-square" kind="primary" onPress={() => { setCreateOpen(false); setNewPostOpen(true); }} />
                <Button label={t('Nouvelle story', 'New story')} icon="clock" onPress={() => { setCreateOpen(false); setNewStoryOpen(true); }} />
            </Sheet>
            <PostSheet
                post={openPost}
                api={api}
                account={account}
                language={language}
                t={t}
                onClose={() => setOpenPostId(null)}
                onChanged={updateLocal}
                onDeleted={(id) => {
                    setOpenPostId(null);
                    postsRequest.current += 1;
                    setPosts((list) => (list ?? []).filter((post) => post.id !== id));
                    refreshFeed();
                }}
            />
            <NewPostSheet
                visible={newPostOpen}
                api={api}
                t={t}
                onClose={() => setNewPostOpen(false)}
                onPublished={() => {
                    setNewPostOpen(false);
                    setTab('profile');
                    setGrid('posts');
                    void loadPosts().catch((loadError: unknown) => setError(errorText(loadError)));
                    refreshFeed();
                }}
            />
            <NewStorySheet
                visible={newStoryOpen}
                api={api}
                t={t}
                onClose={() => setNewStoryOpen(false)}
                onPublished={() => {
                    setNewStoryOpen(false);
                    void loadStories().catch((loadError: unknown) => setError(errorText(loadError)));
                    refreshFeed();
                }}
            />
            <EditProfileSheet
                visible={editOpen}
                api={api}
                account={account}
                t={t}
                onClose={() => setEditOpen(false)}
                onSaved={(next) => {
                    setAccount(next);
                    refreshFeed();
                }}
            />
        </View>
    );
};

const styles = StyleSheet.create({
    screen: {
        flex: 1,
        minHeight: '100%',
        backgroundColor: colors.bg,
    },
    topBar: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: 6,
        paddingHorizontal: 12,
        paddingVertical: 8,
        borderBottomWidth: 1,
        borderBottomColor: colors.border,
        backgroundColor: colors.topBar,
    },
    brand: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 8,
    },
    brandText: {
        color: colors.text,
        fontSize: 24,
        fontWeight: '900',
        fontStyle: 'italic',
        letterSpacing: -0.5,
    },
    adminTag: {
        paddingHorizontal: 6,
        paddingVertical: 2,
        borderRadius: 5,
        backgroundColor: colors.gold,
    },
    demoTag: {
        paddingHorizontal: 6,
        paddingVertical: 2,
        borderRadius: 5,
        backgroundColor: colors.violetSoft,
    },
    adminTagText: {
        color: colors.onGold,
        fontSize: 10,
        fontWeight: '900',
        letterSpacing: 0.6,
    },
    topActions: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 2,
    },
    iconButton: {
        width: 36,
        height: 40,
        alignItems: 'center',
        justifyContent: 'center',
        borderRadius: 18,
    },
    toastWrap: {
        position: 'absolute',
        left: 0,
        right: 0,
        bottom: 92,
        alignItems: 'center',
        zIndex: 3000,
    },
    toast: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 8,
        marginHorizontal: 16,
        paddingHorizontal: 16,
        paddingVertical: 11,
        borderRadius: 12,
        backgroundColor: colors.surface2,
        borderWidth: 1,
        borderColor: colors.border,
    },
    toastText: {
        color: colors.text,
        fontSize: 14,
        fontWeight: '700',
    },
    content: {
        width: '100%',
        maxWidth: 960,
        alignSelf: 'center',
        padding: 16,
        gap: 16,
        paddingBottom: 48,
    },
    tabs: {
        flexDirection: 'row',
        borderTopWidth: 1,
        borderTopColor: colors.border,
    },
    tab: {
        flex: 1,
        minWidth: 0,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 6,
        paddingVertical: 12,
        borderTopWidth: 2,
        borderTopColor: 'transparent',
        marginTop: -1,
    },
    tabActive: {
        borderTopColor: colors.gold,
    },
    tabText: {
        flexShrink: 1,
        color: colors.muted,
        fontSize: 12,
        fontWeight: '800',
        letterSpacing: 0.3,
        textTransform: 'uppercase',
    },
    tabBadge: {
        minWidth: 18,
        height: 18,
        paddingHorizontal: 5,
        borderRadius: 9,
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: '#334155',
    },
    tabBadgeText: {
        color: '#ffffff',
        fontSize: 10,
        fontWeight: '900',
    },
    empty: {
        alignItems: 'center',
        gap: 10,
        paddingVertical: 48,
        paddingHorizontal: 20,
    },
    emptyIcon: {
        width: 72,
        height: 72,
        borderRadius: 36,
        alignItems: 'center',
        justifyContent: 'center',
        borderWidth: 2,
        borderColor: colors.gold,
    },
    emptyTitle: {
        color: colors.text,
        fontSize: 20,
        fontWeight: '800',
        textAlign: 'center',
    },
});
