import React from 'react';
import { Image, ImageSourcePropType, StyleSheet, View } from 'react-native';
import { LocalizedText as Text } from '../../context/LanguageContext';
import { LinearGradient } from 'expo-linear-gradient';
import { C, RING_COLORS } from './theme';
import { GATE_BG_IMAGE } from '../../data/media';

interface AvatarProps {
    uri?: string | null;
    source?: ImageSourcePropType;
    name?: string | null;
    size: number;
    /** 'story' = gradient ring (unseen), 'seen' = grey ring, undefined = none. */
    ring?: 'story' | 'seen';
}

const initialsOf = (name?: string | null) => (name || '?').replace(/[^a-zA-Z0-9]/g, '').slice(0, 1).toUpperCase() || '?';

export const Avatar: React.FC<AvatarProps> = ({ uri, source, name, size, ring }) => {
    const inner = ring ? size - 6 : size;
    const image = uri ? { uri } : source;
    const content = image ? (
        <Image source={image} style={{ width: inner, height: inner, borderRadius: inner / 2, backgroundColor: C.raised }} />
    ) : (
        <LinearGradient
            colors={[C.mediaFrom, C.mediaTo]}
            style={{ width: inner, height: inner, borderRadius: inner / 2, alignItems: 'center', justifyContent: 'center' }}
        >
            <Text style={{ color: C.mediaAccent, fontSize: inner * 0.42, fontWeight: '800' }}>{initialsOf(name)}</Text>
        </LinearGradient>
    );

    if (!ring) return content;

    const gap = (
        <View style={[styles.gap, { width: size - 2, height: size - 2, borderRadius: (size - 2) / 2 }]}>{content}</View>
    );
    return ring === 'story' ? (
        <LinearGradient
            colors={[...RING_COLORS]}
            start={{ x: 0, y: 1 }}
            end={{ x: 1, y: 0 }}
            style={{ width: size + 2, height: size + 2, borderRadius: (size + 2) / 2, alignItems: 'center', justifyContent: 'center' }}
        >
            {gap}
        </LinearGradient>
    ) : (
        <View style={{ width: size + 2, height: size + 2, borderRadius: (size + 2) / 2, alignItems: 'center', justifyContent: 'center', backgroundColor: C.borderStrong }}>
            {gap}
        </View>
    );
};

/** The creator's default avatar when the server sends none. */
export const CREATOR_AVATAR = GATE_BG_IMAGE;

export const CreatorAvatar: React.FC<{ uri?: string | null; size: number; ring?: 'story' | 'seen' }> = ({ uri, size, ring }) => (
    <Avatar uri={uri} source={CREATOR_AVATAR} name="Jojo" size={size} ring={ring} />
);

const styles = StyleSheet.create({
    gap: {
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: C.bg,
    },
});
