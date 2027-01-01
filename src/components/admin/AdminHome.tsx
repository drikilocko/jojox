import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, RefreshControl, ScrollView, StyleSheet, Text, TouchableOpacity, View, useWindowDimensions } from 'react-native';
import { Feather } from '@expo/vector-icons';
import type { AdminAccount, AdminApi, AdminPost, AdminStory } from '../../lib/adminSocial';
import { errorText } from '../../lib/adminSocial';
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
import { Button, Lang, colors, styles as ui, translator } from './ui';

type Tab = 'posts' | 'archive' | 'members' | 'messages' | 'stats';

interface Props {
    api: AdminApi;
    language: Lang;
    setLanguage: (language: Lang) => void;
    onSignOut: () => void;
    signingOut?: boolean;
}

const UNREAD_POLL_MS = 30000;

/** The page owner's space: profile, posts grid, archive, members, messages and statistics. */
export const AdminHome: React.FC<Props> = ({ api, language, setLanguage, onSignOut, signingOut }) => {
    const t = translator(language);
    const compactTabs = useWindowDimensions().width < 600;
    const [tab, setTab] = useState<Tab>('posts');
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

    const loadPosts = useCallback(async () => {
        setPosts(await api.listPosts());
    }, [api]);

    const loadStories = useCallback(async () => {
        setStories(await api.listStories());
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
        if (tab === 'messages') return;
        const timer = setInterval(() => { api.chatUnread().then(setUnread).catch(() => undefined); }, UNREAD_POLL_MS);
        return () => clearInterval(timer);
    }, [api, tab]);

    const refresh = async () => {
        setRefreshing(true);
        await loadAll();
        setRefreshing(false);
    };

    const visible = useMemo(() => (posts ?? []).filter((post) => !post.archived), [posts]);
    const archived = useMemo(() => (posts ?? []).filter((post) => post.archived), [posts]);
    const totalLikes = useMemo(() => visible.reduce((total, post) => total + post.likeCount, 0), [visible]);
    const openPost = posts?.find((post) => post.id === openPostId) ?? null;

    const updateLocal = (next: AdminPost) => {
        setPosts((list) => {
            const updated = (list ?? []).map((post) => post.id === next.id ? next : post);
            // Pinned first, then newest, as the feed orders them.
            return updated.sort((a, b) => Number(b.pinned) - Number(a.pinned) || b.createdAt.localeCompare(a.createdAt));
        });
    };

    const tabs: Array<{ key: Tab; icon: React.ComponentProps<typeof Feather>['name']; label: string; badge?: number }> = [
        { key: 'posts', icon: 'grid', label: t('Publications', 'Posts') },
        { key: 'archive', icon: 'archive', label: t('Archives', 'Archive'), badge: archived.length || undefined },
        { key: 'members', icon: 'users', label: t('Membres', 'Members') },
        { key: 'messages', icon: 'send', label: t('Messages', 'Messages'), badge: unread || undefined },
        { key: 'stats', icon: 'bar-chart-2', label: t('Statistiques', 'Insights') },
    ];

    const emptyPosts = (
        <TouchableOpacity style={styles.empty} onPress={() => setNewPostOpen(true)} activeOpacity={0.85}>
            <View style={styles.emptyIcon}><Feather name="camera" size={28} color={colors.gold} /></View>
            <Text style={styles.emptyTitle}>{t('Partage ta première publication', 'Share your first post')}</Text>
            <Text style={ui.muted}>{t('Tes publications apparaîtront sur ton profil.', 'Your posts will appear on your profile.')}</Text>
        </TouchableOpacity>
    );

    return (
        <View style={styles.screen}>
            <View style={styles.topBar}>
                <View style={styles.brand}>
                    <Text style={styles.brandText}>Jojo</Text>
                    <View style={styles.adminTag}><Text style={styles.adminTagText}>ADMIN</Text></View>
                    {api.demo && <View style={styles.demoTag}><Text style={styles.adminTagText}>{t('DÉMO', 'DEMO')}</Text></View>}
                </View>
                <View style={styles.topActions}>
                    <TouchableOpacity onPress={() => setNewPostOpen(true)} style={styles.iconButton} accessibilityLabel={t('Nouvelle publication', 'New post')}>
                        <Feather name="plus-square" size={22} color={colors.text} />
                    </TouchableOpacity>
                    <TouchableOpacity onPress={() => setTab('messages')} style={styles.iconButton} accessibilityLabel={t('Messages', 'Messages')}>
                        <Feather name="send" size={20} color={colors.text} />
                        {unread > 0 && <View style={styles.dotBadge}><Text style={styles.dotBadgeText}>{unread > 9 ? '9+' : unread}</Text></View>}
                    </TouchableOpacity>
                    <View style={styles.language}>
                        {(['fr', 'en'] as const).map((value) => (
                            <TouchableOpacity
                                key={value}
                                style={[styles.languageOption, language === value && styles.languageActive]}
                                onPress={() => setLanguage(value)}
                                accessibilityState={{ selected: language === value }}
                            >
                                <Text style={[styles.languageText, language === value && { color: '#1c1306' }]}>{value.toUpperCase()}</Text>
                            </TouchableOpacity>
                        ))}
                    </View>
                    <TouchableOpacity onPress={onSignOut} disabled={signingOut} style={styles.iconButton} accessibilityLabel={t('Déconnexion', 'Sign out')}>
                        {signingOut ? <ActivityIndicator color={colors.text} /> : <Feather name="log-out" size={19} color={colors.text} />}
                    </TouchableOpacity>
                </View>
            </View>

            <ScrollView
                contentContainerStyle={styles.content}
                refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { void refresh(); }} tintColor={colors.gold} />}
            >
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
                        } catch (deleteError: unknown) {
                            setError(errorText(deleteError));
                        }
                    }}
                />

                {error && (
                    <View style={{ gap: 8 }}>
                        <Text accessibilityRole="alert" style={ui.error}>{error}</Text>
                        <Button label={t('Réessayer', 'Retry')} icon="refresh-cw" onPress={() => { void refresh(); }} />
                    </View>
                )}

                <View style={styles.tabs}>
                    {tabs.map((item) => (
                        <TouchableOpacity
                            key={item.key}
                            style={[styles.tab, tab === item.key && styles.tabActive]}
                            onPress={() => setTab(item.key)}
                            accessibilityRole="tab"
                            accessibilityState={{ selected: tab === item.key }}
                            accessibilityLabel={item.label}
                        >
                            <Feather name={item.icon} size={17} color={tab === item.key ? colors.text : colors.muted} />
                            {!compactTabs && (
                                <Text style={[styles.tabText, tab === item.key && { color: colors.text }]} numberOfLines={1}>{item.label}</Text>
                            )}
                            {item.badge !== undefined && (
                                <View style={[styles.tabBadge, item.key !== 'messages' && styles.tabBadgeQuiet]}>
                                    <Text style={styles.tabBadgeText}>{item.badge}</Text>
                                </View>
                            )}
                        </TouchableOpacity>
                    ))}
                </View>

                {tab === 'posts' && (posts === null
                    ? <ActivityIndicator color={colors.gold} style={{ marginTop: 30 }} />
                    : <PostGrid posts={visible} language={language} t={t} onOpen={(post) => setOpenPostId(post.id)} empty={emptyPosts} />)}

                {tab === 'archive' && (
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

                {tab === 'members' && <MembersTab api={api} language={language} t={t} />}
                {tab === 'messages' && <MessagesTab api={api} language={language} t={t} onUnread={setUnread} />}
                {tab === 'stats' && <AdminDashboard language={language} demo={api.demo} />}
            </ScrollView>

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
                    setPosts((list) => (list ?? []).filter((post) => post.id !== id));
                }}
            />
            <NewPostSheet
                visible={newPostOpen}
                api={api}
                t={t}
                onClose={() => setNewPostOpen(false)}
                onPublished={() => {
                    setNewPostOpen(false);
                    setTab('posts');
                    void loadPosts().catch((loadError: unknown) => setError(errorText(loadError)));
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
                }}
            />
            <EditProfileSheet
                visible={editOpen}
                api={api}
                account={account}
                t={t}
                onClose={() => setEditOpen(false)}
                onSaved={setAccount}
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
        gap: 8,
        paddingHorizontal: 14,
        paddingVertical: 10,
        borderBottomWidth: 1,
        borderBottomColor: colors.border,
        backgroundColor: 'rgba(7, 9, 15, 0.96)',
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
        color: '#1c1306',
        fontSize: 10,
        fontWeight: '900',
        letterSpacing: 0.6,
    },
    topActions: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 4,
    },
    iconButton: {
        width: 40,
        height: 40,
        alignItems: 'center',
        justifyContent: 'center',
        borderRadius: 20,
    },
    dotBadge: {
        position: 'absolute',
        top: 3,
        right: 2,
        minWidth: 18,
        height: 18,
        paddingHorizontal: 4,
        borderRadius: 9,
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: colors.danger,
        borderWidth: 2,
        borderColor: colors.bg,
    },
    dotBadgeText: {
        color: '#ffffff',
        fontSize: 9,
        fontWeight: '900',
    },
    language: {
        flexDirection: 'row',
        padding: 2,
        borderRadius: 9,
        backgroundColor: colors.surface2,
    },
    languageOption: {
        minWidth: 32,
        height: 28,
        alignItems: 'center',
        justifyContent: 'center',
        borderRadius: 7,
    },
    languageActive: {
        backgroundColor: colors.gold,
    },
    languageText: {
        color: colors.muted,
        fontSize: 11,
        fontWeight: '800',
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
        backgroundColor: colors.danger,
    },
    tabBadgeQuiet: {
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
