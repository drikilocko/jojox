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
import { fx } from './motion';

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
                    <CreatorAvatar uri={creator.avatarUrl} size={36} ring="story" />
                    <View style={styles.headerText}>
                        <View style={styles.nameRow}>
                            <Text style={styles.username}>{creator.username}</Text>
                            <MaterialCommunityIcons name="check-decagram" size={14} color={C.gold} />
                        </View>
                        <View style={styles.metaRow}>
                            <Text style={styles.metaText}>{timeAgo(video.createdAt, language)}</Text>
                            {video.pinned && (
                                <>
                                    <Text style={styles.metaText}>·</Text>
                                    <MaterialCommunityIcons name="pin-outline" size={12} color={C.muted} />
                                    <Text style={styles.metaText}>{en ? 'Pinned' : 'Épinglé'}</Text>
                                </>
                            )}
                        </View>
                    </View>
                </TouchableOpacity>
                {video.visibility !== 'public' && (
                    <View style={[styles.badge, video.visibility === 'premium' && styles.badgePremium]}>
                        <Text style={[styles.badgeText, video.visibility === 'premium' && { color: C.gold }]}>
                            {video.visibility === 'premium' ? 'Premium' : en ? 'Members' : 'Membres'}
                        </Text>
                    </View>
                )}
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
                <TouchableOpacity {...fx('press')} onPress={() => like(video.id)} style={styles.actionButton} disabled={video.locked} accessibilityLabel={en ? 'Like' : 'J’aime'}>
                    <MaterialCommunityIcons
                        name={video.likedByMe ? 'heart' : 'heart-outline'}
                        size={26}
                        color={video.likedByMe ? C.like : video.locked ? C.faint : C.text}
                    />
                    <Text style={styles.count}>{formatCount(video.likeCount, language)}</Text>
                </TouchableOpacity>
                <TouchableOpacity {...fx('press')} onPress={() => openComments(video.id)} style={styles.actionButton} disabled={video.locked} accessibilityLabel={en ? 'Comments' : 'Commentaires'}>
                    <MaterialCommunityIcons name="chat-outline" size={24} color={video.locked ? C.faint : C.text} />
                    <Text style={styles.count}>{formatCount(video.commentCount, language)}</Text>
                </TouchableOpacity>
                <View style={{ flex: 1 }} />
                <TouchableOpacity {...fx('press')} onPress={() => save(video.id)} style={styles.actionButton} disabled={video.locked} accessibilityLabel={en ? 'Save' : 'Enregistrer'}>
                    <MaterialCommunityIcons
                        name={video.savedByMe ? 'bookmark' : 'bookmark-outline'}
                        size={25}
                        color={video.savedByMe ? C.gold : video.locked ? C.faint : C.text}
                    />
                </TouchableOpacity>
            </View>

            <View style={styles.body}>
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
            </View>
        </View>
    );
};

const styles = StyleSheet.create({
    post: {
        width: '100%',
        paddingBottom: 18,
        marginBottom: 4,
        borderBottomWidth: StyleSheet.hairlineWidth,
        borderBottomColor: C.border,
    },
    header: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 14, paddingVertical: 12 },
    headerLeft: { flexDirection: 'row', alignItems: 'center', gap: 11, flex: 1 },
    headerText: { flex: 1 },
    nameRow: { flexDirection: 'row', alignItems: 'center', gap: 5 },
    username: { color: C.text, fontSize: 14, fontWeight: '600', letterSpacing: 0.2 },
    metaRow: { flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: 1 },
    metaText: { color: C.muted, fontSize: 12 },
    badge: { paddingHorizontal: 10, paddingVertical: 3, borderRadius: 999, borderWidth: 1, borderColor: C.borderStrong },
    badgePremium: { borderColor: C.gold },
    badgeText: { color: C.soft, fontSize: 11, fontWeight: '600', letterSpacing: 0.5 },
    media: { aspectRatio: 4 / 5, marginHorizontal: 10, borderRadius: 18, backgroundColor: '#000', overflow: 'hidden' },
    center: { alignItems: 'center', justifyContent: 'center' },
    playCircle: {
        width: 60,
        height: 60,
        borderRadius: 30,
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: 'rgba(10, 9, 8, 0.45)',
        borderWidth: 1,
        borderColor: 'rgba(255, 255, 255, 0.4)',
    },
    muteButton: {
        position: 'absolute',
        right: 12,
        bottom: 12,
        width: 32,
        height: 32,
        borderRadius: 16,
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: 'rgba(10, 9, 8, 0.65)',
    },
    actions: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 10, paddingTop: 8 },
    actionButton: { flexDirection: 'row', alignItems: 'center', gap: 6, padding: 6, minHeight: 40 },
    count: { color: C.soft, fontSize: 13, fontWeight: '600' },
    body: { paddingHorizontal: 16, gap: 5 },
    caption: { color: C.soft, fontSize: 14, lineHeight: 22 },
    captionUser: { color: C.text, fontWeight: '600' },
    more: { color: C.muted, fontWeight: '500' },
    commentsLink: { color: C.muted, fontSize: 13, marginTop: 2 },
});
