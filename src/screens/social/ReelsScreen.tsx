import React, { useCallback, useState } from 'react';
import {
    Image,
    NativeScrollEvent,
    NativeSyntheticEvent,
    Pressable,
    ScrollView,
    StyleSheet,
    TouchableOpacity,
    View,
} from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { Feather, MaterialCommunityIcons } from '@expo/vector-icons';
import { LocalizedText as Text, useLanguage } from '../../context/LanguageContext';
import { useSocial } from '../../context/SocialContext';
import { useVip } from '../../context/VipContext';
import { FeedVideo, formatCount, timeAgo } from '../../lib/social';
import { CreatorAvatar } from '../../components/social/Avatar';
import { HeartBurst, LockedOverlay, useTaps } from '../../components/social/PostMedia';
import { WebVideo } from '../../components/social/WebVideo';
import { C } from '../../components/social/theme';
import { fx, Skeleton } from '../../components/social/motion';
import { TYPE } from '../../components/social/type';

interface ReelProps {
    video: FeedVideo;
    height: number;
    active: boolean;
    muted: boolean;
    onToggleMute: () => void;
    onOpenCreator?: () => void;
}

const Reel: React.FC<ReelProps> = ({ video, height, active, muted, onToggleMute, onOpenCreator }) => {
    const { language } = useLanguage();
    const en = language === 'en';
    const { like, save, view, openComments, creator } = useSocial();
    const { openPayment, setTab } = useVip();
    const [paused, setPaused] = useState(false);
    const [burst, setBurst] = useState(0);
    const [expanded, setExpanded] = useState(false);
    const playable = !video.locked && !!video.videoUrl;

    const onTap = useTaps(
        useCallback(() => { if (playable) setPaused((value) => !value); }, [playable]),
        useCallback(() => {
            if (video.locked) return;
            setBurst((value) => value + 1);
            like(video.id, true);
        }, [video.id, video.locked, like]),
    );

    return (
        <View style={[styles.reel, { height }]}>
            <View style={styles.frame}>
                {video.locked ? (
                    <LockedOverlay video={video} onUnlock={openPayment} />
                ) : (
                    <Pressable style={StyleSheet.absoluteFill} onPress={onTap} accessibilityLabel={video.title}>
                        {playable ? (
                            <WebVideo
                                src={video.videoUrl}
                                poster={video.coverUrl}
                                playing={active && !paused}
                                muted={muted}
                                onPlay={() => view(video.id)}
                            />
                        ) : video.coverUrl ? (
                            <Image source={{ uri: video.coverUrl }} style={StyleSheet.absoluteFill} resizeMode="cover" />
                        ) : null}
                        {(paused || !playable) && (
                            <View pointerEvents="none" style={[StyleSheet.absoluteFill, styles.center]}>
                                <View style={styles.playCircle}>
                                    <Feather name="play" size={30} color="#ffffff" style={{ marginLeft: 4 }} />
                                </View>
                            </View>
                        )}
                        <HeartBurst burst={burst} size={110} />
                    </Pressable>
                )}

                <LinearGradient
                    pointerEvents="none"
                    colors={['transparent', 'rgba(0, 0, 0, 0.65)']}
                    style={styles.bottomShade}
                />

                {!video.locked && (
                    <View style={styles.side}>
                        <TouchableOpacity {...fx('press')} style={styles.sideButton} onPress={() => like(video.id)} accessibilityLabel={en ? 'Like' : 'J’aime'}>
                            <MaterialCommunityIcons
                                name={video.likedByMe ? 'heart' : 'heart-outline'}
                                size={32}
                                color={video.likedByMe ? C.like : '#ffffff'}
                            />
                            <Text style={styles.sideCount}>{formatCount(video.likeCount, language)}</Text>
                        </TouchableOpacity>
                        <TouchableOpacity {...fx('press')} style={styles.sideButton} onPress={() => openComments(video.id)} accessibilityLabel={en ? 'Comments' : 'Commentaires'}>
                            <MaterialCommunityIcons name="chat-outline" size={30} color="#ffffff" />
                            <Text style={styles.sideCount}>{formatCount(video.commentCount, language)}</Text>
                        </TouchableOpacity>
                        <TouchableOpacity {...fx('press')} style={styles.sideButton} onPress={() => save(video.id)} accessibilityLabel={en ? 'Save' : 'Enregistrer'}>
                            <MaterialCommunityIcons
                                name={video.savedByMe ? 'bookmark' : 'bookmark-outline'}
                                size={30}
                                color={video.savedByMe ? C.mediaGold : '#ffffff'}
                            />
                        </TouchableOpacity>
                        {playable && (
                            <TouchableOpacity style={styles.sideButton} onPress={onToggleMute} accessibilityLabel={muted ? (en ? 'Sound on' : 'Activer le son') : (en ? 'Mute' : 'Couper le son')}>
                                <Feather name={muted ? 'volume-x' : 'volume-2'} size={24} color="#ffffff" />
                            </TouchableOpacity>
                        )}
                    </View>
                )}

                <View style={styles.info} pointerEvents="box-none">
                    <TouchableOpacity style={styles.author} onPress={onOpenCreator ?? (() => setTab('jojo'))} activeOpacity={0.8}>
                        <CreatorAvatar uri={creator.avatarUrl} size={32} />
                        <Text style={styles.authorName}>{creator.username}</Text>
                        <MaterialCommunityIcons name="check-decagram" size={14} color={C.mediaGold} />
                        <Text style={styles.authorTime}>· {timeAgo(video.createdAt, language, true)}</Text>
                        {video.visibility !== 'public' && (
                            <View style={[styles.chip, video.visibility === 'premium' && styles.chipPremium]}>
                                <Text style={styles.chipText}>
                                    {video.visibility === 'premium' ? 'Premium' : en ? 'Members' : 'Membres'}
                                </Text>
                            </View>
                        )}
                    </TouchableOpacity>
                    {!!video.caption && (
                        <Text style={styles.caption} numberOfLines={expanded ? undefined : 2} onPress={() => setExpanded((value) => !value)}>
                            {video.caption}
                        </Text>
                    )}
                </View>
            </View>
        </View>
    );
};

export const ReelsScreen: React.FC<{ onOpenCreator?: () => void }> = ({ onOpenCreator }) => {
    const { language } = useLanguage();
    const { videos: posts, loading } = useSocial();
    // Reels play videos only; photos stay in the feed and on the profile.
    const videos = posts.filter((post) => post.mediaType === 'video');
    const [height, setHeight] = useState(0);
    const [active, setActive] = useState(0);
    const [muted, setMuted] = useState(true);

    const onScroll = (event: NativeSyntheticEvent<NativeScrollEvent>) => {
        if (!height) return;
        const index = Math.round(event.nativeEvent.contentOffset.y / height);
        if (index !== active) setActive(index);
    };

    return (
        <View style={styles.page} onLayout={(event) => setHeight(event.nativeEvent.layout.height)}>
            {loading && videos.length === 0 ? (
                <View style={styles.loading}>
                    <Skeleton width={160} height={14} />
                    <Skeleton width={240} height={12} />
                </View>
            ) : videos.length === 0 ? (
                <Text style={styles.empty}>{language === 'en' ? 'No reels yet.' : 'Aucun reel pour le moment.'}</Text>
            ) : height > 0 ? (
                <ScrollView
                    pagingEnabled
                    snapToInterval={height}
                    decelerationRate="fast"
                    showsVerticalScrollIndicator={false}
                    onScroll={onScroll}
                    scrollEventThrottle={32}
                    style={styles.scroller}
                >
                    {videos.map((video, index) => (
                        <Reel
                            key={video.id}
                            video={video}
                            height={height}
                            active={index === active}
                            muted={muted}
                            onToggleMute={() => setMuted((value) => !value)}
                            onOpenCreator={onOpenCreator}
                        />
                    ))}
                </ScrollView>
            ) : null}
            <LinearGradient pointerEvents="none" colors={['rgba(0, 0, 0, 0.5)', 'rgba(0, 0, 0, 0)']} style={styles.topShade} />
            <View pointerEvents="none" style={styles.titleWrap}>
                <Text style={styles.title}>Reels</Text>
            </View>
        </View>
    );
};

const styles = StyleSheet.create({
    page: {
        flex: 1,
        backgroundColor: '#000',
    },
    scroller: {
        flex: 1,
    },
    reel: {
        width: '100%',
        alignItems: 'center',
        backgroundColor: '#000',
    },
    frame: {
        flex: 1,
        width: '100%',
        maxWidth: 480,
        overflow: 'hidden',
        backgroundColor: '#000',
    },
    center: {
        alignItems: 'center',
        justifyContent: 'center',
    },
    playCircle: {
        width: 72,
        height: 72,
        borderRadius: 36,
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: 'rgba(0, 0, 0, 0.4)',
    },
    bottomShade: {
        position: 'absolute',
        left: 0,
        right: 0,
        bottom: 0,
        height: 220,
    },
    side: {
        position: 'absolute',
        right: 8,
        bottom: 96,
        alignItems: 'center',
        gap: 18,
    },
    sideButton: {
        alignItems: 'center',
        padding: 4,
    },
    sideCount: {
        color: '#ffffff',
        fontSize: 13,
        fontWeight: '700',
        marginTop: 2,
    },
    info: {
        position: 'absolute',
        left: 14,
        right: 72,
        bottom: 22,
        gap: 8,
    },
    author: {
        flexDirection: 'row',
        alignItems: 'center',
        flexWrap: 'wrap',
        gap: 6,
    },
    authorName: {
        color: '#ffffff',
        fontSize: 15,
        fontWeight: '800',
    },
    authorTime: {
        color: 'rgba(255, 255, 255, 0.75)',
        fontSize: 13,
    },
    chip: {
        paddingHorizontal: 8,
        paddingVertical: 2,
        borderRadius: 999,
        borderWidth: 1,
        borderColor: 'rgba(255, 255, 255, 0.4)',
        backgroundColor: 'rgba(0, 0, 0, 0.35)',
    },
    chipPremium: {
        borderColor: C.mediaGold,
    },
    chipText: {
        color: C.mediaGold,
        fontSize: 11,
        fontWeight: '600',
        letterSpacing: 0.5,
    },
    caption: {
        color: '#ffffff',
        fontSize: 14,
        lineHeight: 20,
    },
    topShade: { position: 'absolute', top: 0, left: 0, right: 0, height: 90 },
    titleWrap: {
        position: 'absolute',
        top: 12,
        left: 0,
        right: 0,
        alignItems: 'center',
    },
    title: {
        ...TYPE.title,
        color: '#ffffff',
        textShadowColor: 'rgba(0,0,0,0.5)',
        textShadowRadius: 6,
    },
    loading: { flex: 1, justifyContent: 'flex-end', gap: 10, padding: 20, paddingBottom: 40 },
    empty: {
        color: '#94a3b8',
        fontSize: 14,
        textAlign: 'center',
        marginTop: 80,
    },
});
