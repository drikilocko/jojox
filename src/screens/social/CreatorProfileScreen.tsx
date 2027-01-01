import React, { useState } from 'react';
import { ScrollView, StyleSheet, TouchableOpacity, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { Feather, MaterialCommunityIcons } from '@expo/vector-icons';
import { LocalizedText as Text, useLanguage } from '../../context/LanguageContext';
import { useSocial } from '../../context/SocialContext';
import { useVip } from '../../context/VipContext';
import { activePlan, formatCount } from '../../lib/social';
import { CreatorAvatar } from '../../components/social/Avatar';
import { PostGrid } from '../../components/social/PostGrid';
import { C, PROFILE_MAX_WIDTH } from '../../components/social/theme';
import { fx, GridSkeleton } from '../../components/social/motion';
import { TYPE } from '../../components/social/type';

export const CreatorProfileScreen: React.FC = () => {
    const { language } = useLanguage();
    const en = language === 'en';
    const { videos, creator, loading, openPost, openChat, openStory, stories, seenStories } = useSocial();
    const { account, openPayment, status } = useVip();
    const [filter, setFilter] = useState<'all' | 'premium'>('all');
    const plan = activePlan(account);
    const shown = filter === 'all' ? videos : videos.filter((video) => video.visibility === 'premium');
    const likes = videos.reduce((sum, video) => sum + video.likeCount, 0);
    const comments = videos.reduce((sum, video) => sum + video.commentCount, 0);
    const firstUnseen = stories.findIndex((story) => !seenStories.has(story.id));
    const bio = creator.bio || (en
        ? 'Exclusive creator ✨ New videos every week.\nSubscribe to see everything and message me privately.'
        : 'Créatrice de contenu exclusif ✨ Nouvelles vidéos chaque semaine.\nAbonnez-vous pour tout voir et m’écrire en privé.');

    const stats: [string, number][] = [
        [en ? 'posts' : 'publications', videos.length],
        [en ? 'likes' : 'J’aime', likes],
        [en ? 'comments' : 'commentaires', comments],
    ];

    return (
        <ScrollView style={styles.page} contentContainerStyle={styles.content}>
            <View style={styles.column}>
                <View style={styles.topBar}>
                    <Text style={styles.topUsername}>{creator.username}</Text>
                    <MaterialCommunityIcons name="check-decagram" size={16} color={C.gold} />
                </View>

                <View style={styles.headRow}>
                    <TouchableOpacity
                        onPress={() => openStory(Math.max(0, firstUnseen))}
                        disabled={stories.length === 0}
                        activeOpacity={0.85}
                        accessibilityLabel="Stories"
                    >
                        <CreatorAvatar
                            uri={creator.avatarUrl}
                            size={88}
                            ring={stories.length === 0 ? undefined : firstUnseen >= 0 ? 'story' : 'seen'}
                        />
                    </TouchableOpacity>
                    <View style={styles.stats}>
                        {stats.map(([label, value]) => (
                            <View key={label} style={styles.stat}>
                                <Text style={styles.statValue}>{formatCount(value, language)}</Text>
                                <Text style={styles.statLabel}>{label}</Text>
                            </View>
                        ))}
                    </View>
                </View>

                <View style={styles.bioBlock}>
                    <Text style={styles.displayName}>{creator.displayName}</Text>
                    <Text style={styles.category}>{en ? 'Digital creator' : 'Créatrice de contenu'}</Text>
                    <Text style={styles.bio}>{bio}</Text>
                </View>

                <View style={styles.buttons}>
                    {plan === 'none' ? (
                        <TouchableOpacity {...fx('press', 'sheen')} style={[styles.flex, styles.primaryWrap]} onPress={() => openPayment('standard')} activeOpacity={0.88}>
                            <LinearGradient colors={[C.accent, C.accentDeep]} style={styles.primary}>
                                <Text style={styles.primaryText}>{en ? 'Subscribe' : 'S’abonner'}</Text>
                            </LinearGradient>
                        </TouchableOpacity>
                    ) : (
                        <TouchableOpacity
                            style={[styles.flex, styles.secondary]}
                            {...fx('press')}
                            onPress={() => plan === 'standard' && openPayment('premium')}
                            activeOpacity={plan === 'standard' ? 0.8 : 1}
                        >
                            <Feather name="check" size={15} color={C.text} />
                            <Text style={styles.secondaryText}>
                                {plan === 'premium' ? (en ? 'Premium member' : 'Membre Premium') : (en ? 'Subscribed' : 'Abonné·e')}
                            </Text>
                        </TouchableOpacity>
                    )}
                    <TouchableOpacity {...fx('press')} style={[styles.flex, styles.secondary]} onPress={openChat} activeOpacity={0.8}>
                        <Feather name="message-circle" size={15} color={C.text} />
                        <Text style={styles.secondaryText}>{status === 'signed-in' ? 'Message' : (en ? 'Sign in' : 'Connexion')}</Text>
                    </TouchableOpacity>
                </View>

                <View style={styles.tabs}>
                    {(['all', 'premium'] as const).map((key) => (
                        <TouchableOpacity key={key} style={[styles.tab, filter === key && styles.tabActive]} onPress={() => setFilter(key)}>
                            {key === 'all'
                                ? <Feather name="grid" size={20} color={filter === key ? C.gold : C.faint} />
                                : <MaterialCommunityIcons name="crown-outline" size={22} color={filter === key ? C.gold : C.faint} />}
                        </TouchableOpacity>
                    ))}
                </View>

                {loading && videos.length === 0 ? (
                    <GridSkeleton />
                ) : (
                    <PostGrid
                        videos={shown}
                        onOpen={(index) => openPost(shown.map((video) => video.id), index)}
                        emptyText={filter === 'premium'
                            ? en ? 'No Premium posts yet.' : 'Aucune publication Premium pour le moment.'
                            : en ? 'No posts yet.' : 'Aucune publication pour le moment.'}
                    />
                )}
            </View>
        </ScrollView>
    );
};

const styles = StyleSheet.create({
    page: {
        flex: 1,
        backgroundColor: C.bg,
    },
    content: {
        paddingBottom: 30,
    },
    column: {
        width: '100%',
        maxWidth: PROFILE_MAX_WIDTH,
        alignSelf: 'center',
    },
    topBar: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
        paddingHorizontal: 16,
        paddingTop: 14,
        paddingBottom: 6,
    },
    topUsername: {
        ...TYPE.title,
        color: C.text,
    },
    headRow: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 18,
        paddingHorizontal: 16,
        paddingVertical: 10,
    },
    stats: {
        flex: 1,
        flexDirection: 'row',
        justifyContent: 'space-around',
    },
    stat: {
        alignItems: 'center',
    },
    statValue: {
        ...TYPE.title,
        color: C.text,
    },
    statLabel: {
        color: C.muted,
        fontSize: 12,
    },
    bioBlock: {
        paddingHorizontal: 16,
        gap: 2,
    },
    displayName: {
        ...TYPE.heading,
        color: C.strong,
    },
    category: {
        ...TYPE.eyebrow,
        color: C.gold,
        marginTop: 2,
    },
    bio: {
        color: C.soft,
        fontSize: 14,
        lineHeight: 22,
        marginTop: 8,
    },
    buttons: {
        flexDirection: 'row',
        gap: 8,
        paddingHorizontal: 16,
        paddingVertical: 14,
    },
    flex: {
        flex: 1,
    },
    primaryWrap: { borderRadius: 999 },
    primary: {
        alignItems: 'center',
        justifyContent: 'center',
        height: 42,
        borderRadius: 999,
    },
    primaryText: {
        color: C.onAccent,
        fontSize: 14,
        fontWeight: '700',
    },
    secondary: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 6,
        height: 42,
        borderRadius: 999,
        borderWidth: 1,
        borderColor: C.borderStrong,
    },
    secondaryText: {
        color: C.text,
        fontSize: 14,
        fontWeight: '600',
    },
    tabs: {
        flexDirection: 'row',
        borderTopWidth: StyleSheet.hairlineWidth,
        borderTopColor: C.border,
    },
    tab: {
        flex: 1,
        alignItems: 'center',
        paddingVertical: 11,
        borderBottomWidth: 1.5,
        borderBottomColor: 'transparent',
    },
    tabActive: {
        borderBottomColor: C.gold,
    },
});
