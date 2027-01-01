import React from 'react';
import { Image, Pressable, StyleSheet, Text, View } from 'react-native';
import { Feather } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import type { AdminPost } from '../../lib/adminSocial';
import { Lang, Translate, audienceColor, audienceLabel, colors, compactNumber } from './ui';

interface Props {
    posts: AdminPost[];
    language: Lang;
    t: Translate;
    onOpen: (post: AdminPost) => void;
    empty: React.ReactNode;
}

/** Three-column grid with counts on every tile, like a profile page. */
export const PostGrid: React.FC<Props> = ({ posts, language, t, onOpen, empty }) => {
    if (posts.length === 0) return <>{empty}</>;
    return (
        <View style={styles.grid}>
            {posts.map((post) => (
                <Pressable
                    key={post.id}
                    onPress={() => onOpen(post)}
                    accessibilityRole="button"
                    accessibilityLabel={t(`Ouvrir ${post.title}`, `Open ${post.title}`)}
                    style={({ hovered, pressed }: { hovered?: boolean; pressed: boolean }) => [
                        styles.tile,
                        (hovered || pressed) && styles.tileHover,
                    ]}
                >
                    {post.coverUrl ? (
                        <Image source={{ uri: post.coverUrl }} style={StyleSheet.absoluteFill} resizeMode="cover" />
                    ) : (
                        <View style={[StyleSheet.absoluteFill, styles.fallback]}>
                            <Feather name={post.mediaType === 'photo' ? 'image' : 'film'} size={26} color={colors.violetSoft} />
                        </View>
                    )}
                    <LinearGradient colors={['rgba(0,0,0,0.45)', 'transparent', 'transparent', 'rgba(0,0,0,0.78)']} style={StyleSheet.absoluteFill} />

                    <View style={styles.topRow}>
                        <View style={[styles.dot, { backgroundColor: audienceColor(post.visibility) }]} />
                        <Text style={styles.audience} numberOfLines={1}>{audienceLabel(post.visibility, t)}</Text>
                        <View style={{ flex: 1 }} />
                        {post.pinned && <Feather name="bookmark" size={14} color={colors.goldSoft} accessibilityLabel={t('Épinglée', 'Pinned')} />}
                        {!post.commentsEnabled && <Feather name="message-square" size={13} color={colors.danger} accessibilityLabel={t('Commentaires désactivés', 'Comments off')} />}
                        <Feather name={post.mediaType === 'photo' ? 'image' : 'play'} size={13} color="#ffffff" />
                    </View>

                    {post.archived && (
                        <View style={styles.archived}>
                            <Feather name="archive" size={11} color="#1c1306" />
                            <Text style={styles.archivedText}>{t('ARCHIVÉE', 'ARCHIVED')}</Text>
                        </View>
                    )}

                    <View style={styles.stats}>
                        <Stat icon="heart" value={compactNumber(post.likeCount, language)} />
                        <Stat icon="message-circle" value={compactNumber(post.commentCount, language)} />
                        <Stat icon="eye" value={compactNumber(post.viewCount, language)} />
                    </View>
                </Pressable>
            ))}
        </View>
    );
};

const Stat: React.FC<{ icon: React.ComponentProps<typeof Feather>['name']; value: string }> = ({ icon, value }) => (
    <View style={styles.stat}>
        <Feather name={icon} size={12} color="#ffffff" />
        <Text style={styles.statText}>{value}</Text>
    </View>
);

const styles = StyleSheet.create({
    grid: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        gap: 3,
    },
    tile: {
        // Three per row with two 3 px gaps.
        width: 'calc((100% - 6px) / 3)' as unknown as number,
        flexGrow: 0,
        aspectRatio: 3 / 4,
        overflow: 'hidden',
        backgroundColor: colors.surface2,
    },
    tileHover: {
        opacity: 0.85,
    },
    fallback: {
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: '#17152a',
    },
    topRow: {
        position: 'absolute',
        top: 6,
        left: 7,
        right: 7,
        flexDirection: 'row',
        alignItems: 'center',
        gap: 5,
    },
    dot: {
        width: 7,
        height: 7,
        borderRadius: 4,
    },
    audience: {
        flexShrink: 1,
        color: '#ffffff',
        fontSize: 10,
        fontWeight: '800',
    },
    archived: {
        position: 'absolute',
        top: '42%',
        alignSelf: 'center',
        flexDirection: 'row',
        alignItems: 'center',
        gap: 4,
        paddingHorizontal: 7,
        paddingVertical: 3,
        borderRadius: 999,
        backgroundColor: colors.goldSoft,
    },
    archivedText: {
        color: '#1c1306',
        fontSize: 9,
        fontWeight: '900',
        letterSpacing: 0.5,
    },
    stats: {
        position: 'absolute',
        left: 6,
        right: 6,
        bottom: 6,
        flexDirection: 'row',
        flexWrap: 'wrap',
        columnGap: 8,
        rowGap: 2,
    },
    stat: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 3,
    },
    statText: {
        color: '#ffffff',
        fontSize: 11,
        fontWeight: '800',
    },
});
