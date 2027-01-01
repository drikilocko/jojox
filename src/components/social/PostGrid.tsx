import React from 'react';
import { Image, StyleSheet, TouchableOpacity, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { Feather, MaterialCommunityIcons } from '@expo/vector-icons';
import { LocalizedText as Text, useLanguage } from '../../context/LanguageContext';
import { FeedVideo, formatCount } from '../../lib/social';
import { C } from './theme';

interface PostGridProps {
    videos: FeedVideo[];
    onOpen: (index: number) => void;
    emptyText?: string;
}

/** 3-column grid of posts (profile, saved, liked). */
export const PostGrid: React.FC<PostGridProps> = ({ videos, onOpen, emptyText }) => {
    const { language } = useLanguage();
    if (videos.length === 0) {
        return emptyText ? (
            <View style={styles.empty}>
                <Feather name="camera-off" size={28} color={C.faint} />
                <Text style={styles.emptyText}>{emptyText}</Text>
            </View>
        ) : null;
    }

    return (
        <View style={styles.grid}>
            {videos.map((video, index) => (
                <TouchableOpacity
                    key={video.id}
                    style={styles.cell}
                    activeOpacity={0.85}
                    onPress={() => onOpen(index)}
                    accessibilityLabel={video.title}
                >
                    <View style={styles.tile}>
                        {video.coverUrl ? (
                            <Image
                                source={{ uri: video.coverUrl }}
                                style={StyleSheet.absoluteFill}
                                resizeMode="cover"
                                blurRadius={video.locked ? 14 : 0}
                            />
                        ) : (
                            <LinearGradient colors={[C.media3, '#111827']} style={StyleSheet.absoluteFill} />
                        )}
                        {video.locked && <View style={[StyleSheet.absoluteFill, styles.lockShade]} />}
                        <View style={styles.topRight}>
                            {video.pinned && <MaterialCommunityIcons name="pin" size={15} color="#ffffff" style={styles.shadow} />}
                            {video.locked ? (
                                video.visibility === 'premium'
                                    ? <MaterialCommunityIcons name="crown" size={16} color={C.mediaGold} style={styles.shadow} />
                                    : <Feather name="lock" size={14} color="#ffffff" style={styles.shadow} />
                            ) : (
                                <Feather name={video.mediaType === 'photo' ? 'image' : 'play'} size={14} color="#ffffff" style={styles.shadow} />
                            )}
                        </View>
                        {!video.locked && (
                            <View style={styles.bottomLeft}>
                                <MaterialCommunityIcons name="heart" size={12} color="#ffffff" />
                                <Text style={styles.count}>{formatCount(video.likeCount, language)}</Text>
                            </View>
                        )}
                    </View>
                </TouchableOpacity>
            ))}
        </View>
    );
};

const styles = StyleSheet.create({
    grid: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        marginHorizontal: -1,
    },
    cell: {
        width: '33.3333%',
        padding: 1,
    },
    tile: {
        width: '100%',
        aspectRatio: 3 / 4,
        backgroundColor: C.raised,
        overflow: 'hidden',
    },
    lockShade: {
        backgroundColor: 'rgba(7, 9, 15, 0.35)',
    },
    topRight: {
        position: 'absolute',
        top: 6,
        right: 6,
        flexDirection: 'row',
        gap: 4,
    },
    bottomLeft: {
        position: 'absolute',
        left: 6,
        bottom: 6,
        flexDirection: 'row',
        alignItems: 'center',
        gap: 3,
    },
    count: {
        color: '#ffffff',
        fontSize: 12,
        fontWeight: '700',
        textShadowColor: 'rgba(0,0,0,0.6)',
        textShadowRadius: 4,
    },
    shadow: {
        textShadowColor: 'rgba(0,0,0,0.6)',
        textShadowRadius: 4,
    },
    empty: {
        alignItems: 'center',
        gap: 10,
        paddingVertical: 48,
        paddingHorizontal: 24,
    },
    emptyText: {
        color: C.muted,
        fontSize: 14,
        textAlign: 'center',
    },
});
