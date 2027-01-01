import React from 'react';
import { Image, StyleSheet, TouchableOpacity, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { Feather, MaterialCommunityIcons } from '@expo/vector-icons';
import { LocalizedText as Text, useLanguage } from '../../context/LanguageContext';
import { FeedVideo, formatCount } from '../../lib/social';
import { C } from './theme';
import { fx } from './motion';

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
                    {...fx('press')}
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
                        {video.locked && (
                            <>
                                <View style={[StyleSheet.absoluteFill, styles.lockShade]} />
                                <View {...fx('sheen')} pointerEvents="none" style={StyleSheet.absoluteFill} />
                                <View pointerEvents="none" style={[StyleSheet.absoluteFill, styles.lockCenter]}>
                                    <View style={styles.lockCircle}>
                                        {video.visibility === 'premium'
                                            ? <MaterialCommunityIcons name="crown-outline" size={18} color={C.mediaGold} />
                                            : <Feather name="lock" size={15} color={C.mediaGold} />}
                                    </View>
                                    <Text style={styles.lockLabel}>
                                        {video.visibility === 'premium' ? 'Premium' : language === 'en' ? 'Members' : 'Membres'}
                                    </Text>
                                </View>
                            </>
                        )}
                        <View style={styles.topRight}>
                            {video.pinned && <MaterialCommunityIcons name="pin" size={15} color="#ffffff" style={styles.shadow} />}
                            {!video.locked && (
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
        paddingHorizontal: 1,
    },
    cell: {
        width: '33.3333%',
        padding: 2,
    },
    tile: {
        width: '100%',
        aspectRatio: 3 / 4,
        backgroundColor: C.raised,
        overflow: 'hidden',
        borderRadius: 8,
    },
    lockShade: {
        backgroundColor: 'rgba(10, 9, 8, 0.4)',
    },
    lockCenter: { alignItems: 'center', justifyContent: 'center', gap: 7 },
    lockCircle: {
        width: 36,
        height: 36,
        borderRadius: 18,
        alignItems: 'center',
        justifyContent: 'center',
        borderWidth: 1,
        borderColor: C.mediaGold,
        backgroundColor: 'rgba(10, 9, 8, 0.5)',
    },
    lockLabel: { color: C.mediaGold, fontSize: 10, fontWeight: '600', letterSpacing: 1.2 },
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
