import React, { useEffect, useRef, useState } from 'react';
import { Animated, Easing, Image, Modal, Pressable, StyleSheet, TouchableOpacity, View } from 'react-native';
import { Feather } from '@expo/vector-icons';
import { LocalizedText as Text, useLanguage } from '../../context/LanguageContext';
import { useSocial } from '../../context/SocialContext';
import { useVip } from '../../context/VipContext';
import { timeAgo } from '../../lib/social';
import { CreatorAvatar } from './Avatar';
import { LockedOverlay } from './PostMedia';
import { WebVideo } from './WebVideo';
import { C } from './theme';

const IMAGE_STORY_MS = 5000;

export const StoryViewer: React.FC<{ startIndex: number; onClose: () => void }> = ({ startIndex, onClose }) => {
    const { stories, markStorySeen, creator, openChat } = useSocial();
    const { openPayment, status, account } = useVip();
    const { language } = useLanguage();
    const en = language === 'en';
    const [index, setIndex] = useState(Math.min(startIndex, Math.max(stories.length - 1, 0)));
    const progress = useRef(new Animated.Value(0)).current;
    const story = stories[index];
    const playable = !!story && story.mediaType === 'video' && !!story.url;

    const next = () => {
        if (index + 1 < stories.length) setIndex(index + 1);
        else onClose();
    };
    const previous = () => setIndex(Math.max(0, index - 1));

    useEffect(() => {
        if (!story) return;
        markStorySeen(story.id);
        progress.stopAnimation();
        progress.setValue(0);
        if (playable) return;
        const animation = Animated.timing(progress, {
            toValue: 1,
            duration: IMAGE_STORY_MS,
            easing: Easing.linear,
            useNativeDriver: false,
        });
        // Locked stories stay on screen until the visitor moves on.
        if (!story.locked) {
            animation.start(({ finished }) => {
                if (finished) next();
            });
        }
        return () => animation.stop();
    }, [index, story?.id]); // eslint-disable-line react-hooks/exhaustive-deps

    if (!story) return null;

    return (
        <Modal visible transparent animationType="fade" onRequestClose={onClose}>
            <View style={styles.backdrop}>
                <View style={styles.frame}>
                    <View style={styles.media}>
                        {story.locked ? (
                            <LockedOverlay
                                kind="story"
                                video={{ visibility: story.visibility, coverUrl: null }}
                                onUnlock={(plan) => {
                                    onClose();
                                    openPayment(plan);
                                }}
                            />
                        ) : playable ? (
                            <WebVideo
                                key={story.id}
                                src={story.url}
                                poster={null}
                                playing
                                muted={false}
                                loop={false}
                                fit="contain"
                                onEnded={next}
                                onProgress={(ratio) => progress.setValue(ratio)}
                            />
                        ) : story.url ? (
                            <Image source={{ uri: story.url }} style={StyleSheet.absoluteFill} resizeMode="contain" />
                        ) : null}

                        {/* Tap zones: left = previous, right = next. */}
                        {!story.locked && (
                            <View style={[StyleSheet.absoluteFill, styles.zones]}>
                                <Pressable style={styles.zoneLeft} onPress={previous} accessibilityLabel={en ? 'Previous' : 'Précédent'} />
                                <Pressable style={styles.zoneRight} onPress={next} accessibilityLabel={en ? 'Next' : 'Suivant'} />
                            </View>
                        )}
                    </View>

                    <View style={styles.top} pointerEvents="box-none">
                        <View style={styles.bars}>
                            {stories.map((item, barIndex) => (
                                <View key={item.id} style={styles.barTrack}>
                                    <Animated.View
                                        style={[
                                            styles.barFill,
                                            {
                                                width: barIndex < index
                                                    ? '100%'
                                                    : barIndex === index
                                                        ? progress.interpolate({ inputRange: [0, 1], outputRange: ['0%', '100%'] })
                                                        : '0%',
                                            },
                                        ]}
                                    />
                                </View>
                            ))}
                        </View>
                        <View style={styles.header}>
                            <CreatorAvatar uri={creator.avatarUrl} size={32} />
                            <Text style={styles.username}>{creator.username}</Text>
                            <Text style={styles.time}>{timeAgo(story.createdAt, language, true)}</Text>
                            <View style={{ flex: 1 }} />
                            {story.locked && index > 0 && (
                                <TouchableOpacity onPress={previous} style={styles.iconButton} accessibilityLabel={en ? 'Previous' : 'Précédent'}>
                                    <Feather name="chevron-left" size={24} color="#ffffff" />
                                </TouchableOpacity>
                            )}
                            {story.locked && (
                                <TouchableOpacity onPress={next} style={styles.iconButton} accessibilityLabel={en ? 'Next' : 'Suivant'}>
                                    <Feather name="chevron-right" size={24} color="#ffffff" />
                                </TouchableOpacity>
                            )}
                            <TouchableOpacity onPress={onClose} style={styles.iconButton} accessibilityLabel={en ? 'Close' : 'Fermer'}>
                                <Feather name="x" size={24} color="#ffffff" />
                            </TouchableOpacity>
                        </View>
                    </View>

                    {!story.locked && !account?.isAdmin && (
                        <View style={styles.bottom}>
                            <TouchableOpacity
                                style={styles.replyBox}
                                activeOpacity={0.8}
                                onPress={() => {
                                    onClose();
                                    openChat();
                                }}
                            >
                                <Text style={styles.replyText}>
                                    {status === 'signed-in'
                                        ? en ? `Send a message to ${creator.username}…` : `Envoyer un message à ${creator.username}…`
                                        : en ? 'Sign in to reply' : 'Connectez-vous pour répondre'}
                                </Text>
                            </TouchableOpacity>
                        </View>
                    )}
                </View>
            </View>
        </Modal>
    );
};

const styles = StyleSheet.create({
    backdrop: {
        flex: 1,
        backgroundColor: '#000',
        alignItems: 'center',
        justifyContent: 'center',
    },
    frame: {
        width: '100%',
        height: '100%',
        maxWidth: 480,
        maxHeight: 860,
        backgroundColor: '#000',
        overflow: 'hidden',
    },
    media: {
        ...StyleSheet.absoluteFillObject,
    },
    zones: {
        flexDirection: 'row',
    },
    zoneLeft: {
        flex: 1,
    },
    zoneRight: {
        flex: 2,
    },
    top: {
        position: 'absolute',
        top: 0,
        left: 0,
        right: 0,
        paddingTop: 10,
        paddingHorizontal: 10,
        backgroundColor: 'rgba(0, 0, 0, 0.18)',
    },
    bars: {
        flexDirection: 'row',
        gap: 3,
    },
    barTrack: {
        flex: 1,
        height: 2.5,
        borderRadius: 2,
        backgroundColor: 'rgba(255, 255, 255, 0.3)',
        overflow: 'hidden',
    },
    barFill: {
        height: '100%',
        backgroundColor: '#ffffff',
    },
    header: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 8,
        paddingVertical: 8,
    },
    username: {
        color: '#ffffff',
        fontSize: 14,
        fontWeight: '700',
    },
    time: {
        color: 'rgba(255, 255, 255, 0.7)',
        fontSize: 13,
    },
    iconButton: {
        padding: 6,
    },
    bottom: {
        position: 'absolute',
        left: 0,
        right: 0,
        bottom: 0,
        flexDirection: 'row',
        alignItems: 'center',
        gap: 8,
        padding: 12,
        paddingBottom: 18,
    },
    replyBox: {
        flex: 1,
        borderWidth: 1,
        borderColor: 'rgba(255, 255, 255, 0.55)',
        borderRadius: 999,
        paddingHorizontal: 16,
        paddingVertical: 12,
        backgroundColor: 'rgba(0, 0, 0, 0.2)',
    },
    replyText: {
        color: '#ffffff',
        fontSize: 14,
    },
});
