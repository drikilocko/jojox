import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Image, Pressable, StyleSheet, TouchableOpacity, View } from 'react-native';
import { Feather, MaterialCommunityIcons } from '@expo/vector-icons';
import { LocalizedText as Text, useLanguage } from '../../context/LanguageContext';
import { useSocial } from '../../context/SocialContext';
import { useVip } from '../../context/VipContext';
import { FeedVideo, formatCount, timeAgo } from '../../lib/social';
import { CreatorAvatar } from './Avatar';
import { HeartBurst, LockedOverlay, useTaps } from './PostMedia';
import { WebVideo } from './WebVideo';
import { C, isWeb } from './theme';

interface FeedPostProps {
    video: FeedVideo;
    onOpenCreator?: () => void;
}

const CAPTION_PREVIEW = 90;

/** Keeps track of whether the post is mostly on screen (web), to autoplay it muted. */
const useOnScreen = (ref: React.RefObject<View>, threshold = 0.6): boolean => {
    const [visible, setVisible] = useState(false);
    useEffect(() => {
        const node = ref.current as unknown as Element | null;
        if (!isWeb || !node || typeof IntersectionObserver === 'undefined') return;
        const observer = new IntersectionObserver(
            ([entry]) => setVisible(entry.isIntersecting && entry.intersectionRatio >= threshold),
            { threshold: [0, threshold, 1] },
        );
        observer.observe(node);
        return () => observer.disconnect();
    }, [ref, threshold]);
    return visible;
};

export const FeedPost: React.FC<FeedPostProps> = ({ video, onOpenCreator }) => {
    const { language } = useLanguage();
    const en = language === 'en';
    const { like, save, view, openComments, creator } = useSocial();
    const { openPayment } = useVip();
    const [expanded, setExpanded] = useState(false);
    const [burst, setBurst] = useState(0);
    const [paused, setPaused] = useState(false);
    const [muted, setMuted] = useState(true);
    const mediaRef = useRef<View>(null);
    const onScreen = useOnScreen(mediaRef);
    const photo = video.mediaType === 'photo';
    const playable = !video.locked && !!video.videoUrl;

    // Opening a photo counts as a view.
    useEffect(() => {
        if (photo && onScreen && !video.locked) view(video.id);
    }, [photo, onScreen, video.id, video.locked, view]);

    const handleDouble = useCallback(() => {
        if (video.locked) return;
        setBurst((value) => value + 1);
        like(video.id, true);
    }, [video.id, video.locked, like]);
    const handleSingle = useCallback(() => {
        if (playable) setPaused((value) => !value);
    }, [playable]);
    const onTap = useTaps(handleSingle, handleDouble);

    const caption = video.caption.trim();
    const longCaption = caption.length > CAPTION_PREVIEW || caption.includes('\n');
    const shownCaption = expanded || !longCaption ? caption : `${caption.slice(0, CAPTION_PREVIEW).trimEnd()}…`;

    return (
        <View style={styles.post}>
            <View style={styles.header}>
                <TouchableOpacity onPress={onOpenCreator} disabled={!onOpenCreator} style={styles.headerLeft} activeOpacity={0.8}>
                    <CreatorAvatar uri={creator.avatarUrl} size={34} ring="story" />
                    <View style={styles.headerText}>
                        <View style={styles.nameRow}>
                            <Text style={styles.username}>{creator.username}</Text>
                            <MaterialCommunityIcons name="star-four-points" size={12} color={C.gold} />
                            <Text style={styles.headerTime}> · {timeAgo(video.createdAt, language, true)}</Text>
                        </View>
                        {(video.pinned || video.visibility !== 'public') && (
                            <View style={styles.metaRow}>
                                {video.pinned && (
                                    <>
                                        <MaterialCommunityIcons name="pin-outline" size={12} color={C.muted} />
                                        <Text style={styles.metaText}>{en ? 'Pinned' : 'Épinglé'}</Text>
                                    </>
                                )}
                                {video.visibility !== 'public' && (
                                    <Text style={[styles.metaText, video.visibility === 'premium' && { color: C.gold }]}>
                                        {video.pinned ? ' · ' : ''}
                                        {video.visibility === 'premium' ? 'Premium' : en ? 'Members' : 'Membres'}
                                    </Text>
                                )}
                            </View>
                        )}
                    </View>
                </TouchableOpacity>
            </View>

            <View ref={mediaRef} style={styles.media}>
                {video.locked ? (
                    <LockedOverlay video={video} onUnlock={openPayment} kind={video.mediaType} />
                ) : (
                    <Pressable onPress={onTap} style={StyleSheet.absoluteFill} accessibilityLabel={video.title}>
                        {photo && video.imageUrl ? (
                            <Image source={{ uri: video.imageUrl }} style={StyleSheet.absoluteFill} resizeMode="cover" />
                        ) : playable ? (
                            <WebVideo
                                src={video.videoUrl}
                                poster={video.coverUrl}
                                playing={onScreen && !paused}
                                muted={muted}
                                onPlay={() => view(video.id)}
                            />
                        ) : video.coverUrl ? (
                            <Image source={{ uri: video.coverUrl }} style={StyleSheet.absoluteFill} resizeMode="cover" />
                        ) : (
                            <View style={[StyleSheet.absoluteFill, { backgroundColor: C.raised }]} />
                        )}
                        {!photo && (!playable || paused || !onScreen) && (
                            <View pointerEvents="none" style={[StyleSheet.absoluteFill, styles.center]}>
                                <View style={styles.playCircle}>
                                    <Feather name="play" size={26} color="#ffffff" style={{ marginLeft: 3 }} />
                                </View>
                            </View>
                        )}
                        <HeartBurst burst={burst} />
                    </Pressable>
                )}
                {playable && (
                    <TouchableOpacity
                        style={styles.muteButton}
                        onPress={() => setMuted((value) => !value)}
                        accessibilityLabel={muted ? (en ? 'Sound on' : 'Activer le son') : (en ? 'Mute' : 'Couper le son')}
                    >
                        <Feather name={muted ? 'volume-x' : 'volume-2'} size={14} color="#ffffff" />
                    </TouchableOpacity>
                )}
            </View>

            <View style={styles.actions}>
                <TouchableOpacity onPress={() => like(video.id)} style={styles.actionButton} disabled={video.locked} accessibilityLabel={en ? 'Like' : 'J’aime'}>
                    <MaterialCommunityIcons
                        name={video.likedByMe ? 'heart' : 'heart-outline'}
                        size={27}
                        color={video.likedByMe ? C.like : video.locked ? C.faint : C.text}
                    />
                </TouchableOpacity>
                <TouchableOpacity onPress={() => openComments(video.id)} style={styles.actionButton} disabled={video.locked} accessibilityLabel={en ? 'Comments' : 'Commentaires'}>
                    <MaterialCommunityIcons name="chat-outline" size={25} color={video.locked ? C.faint : C.text} />
                </TouchableOpacity>
                <View style={{ flex: 1 }} />
                <TouchableOpacity onPress={() => save(video.id)} style={styles.actionButton} disabled={video.locked} accessibilityLabel={en ? 'Save' : 'Enregistrer'}>
                    <MaterialCommunityIcons
                        name={video.savedByMe ? 'bookmark' : 'bookmark-outline'}
                        size={26}
                        color={video.savedByMe ? C.gold : video.locked ? C.faint : C.text}
                    />
                </TouchableOpacity>
            </View>

            <View style={styles.body}>
                <Text style={styles.likes}>
                    {formatCount(video.likeCount, language)} {en ? (video.likeCount === 1 ? 'like' : 'likes') : 'J’aime'}
                </Text>
                {!!caption && (
                    <Text style={styles.caption}>
                        <Text style={styles.captionUser}>{creator.username} </Text>
                        {shownCaption}
                        {longCaption && !expanded && (
                            <Text style={styles.more} onPress={() => setExpanded(true)}> {en ? 'more' : 'plus'}</Text>
                        )}
                    </Text>
                )}
                {!video.locked && (
                    video.commentsEnabled ? (
                        <TouchableOpacity onPress={() => openComments(video.id)}>
                            <Text style={styles.commentsLink}>
                                {video.commentCount > 0
                                    ? en
                                        ? `View ${video.commentCount === 1 ? '1 comment' : `all ${formatCount(video.commentCount, language)} comments`}`
                                        : `Voir ${video.commentCount === 1 ? 'le commentaire' : `les ${formatCount(video.commentCount, language)} commentaires`}`
                                    : en ? 'Add a comment…' : 'Ajouter un commentaire…'}
                            </Text>
                        </TouchableOpacity>
                    ) : (
                        <Text style={styles.commentsLink}>{en ? 'Comments are off' : 'Commentaires désactivés'}</Text>
                    )
                )}
                <Text style={styles.time}>{timeAgo(video.createdAt, language)}</Text>
            </View>
        </View>
    );
};

const styles = StyleSheet.create({
    post: {
        width: '100%',
        paddingBottom: 14,
        marginBottom: 6,
        borderBottomWidth: StyleSheet.hairlineWidth,
        borderBottomColor: C.border,
    },
    header: {
        flexDirection: 'row',
        alignItems: 'center',
        paddingHorizontal: 12,
        paddingVertical: 10,
    },
    headerLeft: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 10,
        flex: 1,
    },
    headerText: {
        flex: 1,
    },
    nameRow: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 4,
    },
    username: {
        color: C.text,
        fontSize: 14,
        fontWeight: '700',
    },
    headerTime: {
        color: C.muted,
        fontSize: 13,
    },
    metaRow: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 3,
        marginTop: 1,
    },
    metaText: {
        color: C.muted,
        fontSize: 12,
        fontWeight: '500',
    },
    media: {
        width: '100%',
        aspectRatio: 4 / 5,
        backgroundColor: '#000',
        overflow: 'hidden',
    },
    center: {
        alignItems: 'center',
        justifyContent: 'center',
    },
    playCircle: {
        width: 60,
        height: 60,
        borderRadius: 30,
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: 'rgba(7, 9, 15, 0.45)',
        borderWidth: 1,
        borderColor: 'rgba(255, 255, 255, 0.35)',
    },
    muteButton: {
        position: 'absolute',
        right: 10,
        bottom: 10,
        width: 28,
        height: 28,
        borderRadius: 14,
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: 'rgba(7, 9, 15, 0.65)',
    },
    actions: {
        flexDirection: 'row',
        alignItems: 'center',
        paddingHorizontal: 6,
        paddingTop: 6,
    },
    actionButton: {
        padding: 6,
    },
    body: {
        paddingHorizontal: 12,
        gap: 4,
    },
    likes: {
        color: C.text,
        fontSize: 14,
        fontWeight: '700',
    },
    caption: {
        color: C.soft,
        fontSize: 14,
        lineHeight: 20,
    },
    captionUser: {
        color: C.text,
        fontWeight: '700',
    },
    more: {
        color: C.muted,
        fontWeight: '500',
    },
    commentsLink: {
        color: C.muted,
        fontSize: 14,
        marginTop: 2,
    },
    time: {
        color: C.faint,
        fontSize: 12,
        marginTop: 2,
    },
});
