import React from 'react';
import { Image, ScrollView, StyleSheet, TouchableOpacity, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { Feather, MaterialCommunityIcons } from '@expo/vector-icons';
import { LocalizedText as Text, useLanguage } from '../../context/LanguageContext';
import { useSocial } from '../../context/SocialContext';
import { timeAgo } from '../../lib/social';
import { C, RING_COLORS } from './theme';

const SIZE = 66;

/** Jojo's stories of the last 24 h: a gradient ring until seen. Hidden when there are none. */
export const StoriesRow: React.FC = () => {
    const { stories, seenStories, openStory } = useSocial();
    const { language } = useLanguage();
    if (stories.length === 0) return null;

    return (
        <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.row}
            style={styles.scroller}
        >
            {stories.map((story, index) => {
                const seen = seenStories.has(story.id);
                const thumb = (
                    <View style={styles.inner}>
                        {story.mediaType === 'photo' && story.url ? (
                            <Image source={{ uri: story.url }} style={styles.image} />
                        ) : (
                            <LinearGradient colors={[C.mediaFrom, C.mediaTo]} style={[styles.image, styles.placeholder]}>
                                <Feather name={story.mediaType === 'video' ? 'play' : 'image'} size={22} color="#ffffff" />
                            </LinearGradient>
                        )}
                        {story.locked && (
                            <View style={styles.lockBadge}>
                                {story.visibility === 'premium'
                                    ? <MaterialCommunityIcons name="crown" size={11} color={C.mediaGold} />
                                    : <Feather name="lock" size={10} color="#ffffff" />}
                            </View>
                        )}
                    </View>
                );
                return (
                    <TouchableOpacity
                        key={story.id}
                        style={styles.item}
                        onPress={() => openStory(index)}
                        activeOpacity={0.8}
                        accessibilityLabel={`Story ${index + 1}`}
                    >
                        {seen ? (
                            <View style={[styles.ring, styles.ringSeen]}>{thumb}</View>
                        ) : (
                            <LinearGradient colors={[...RING_COLORS]} start={{ x: 0, y: 1 }} end={{ x: 1, y: 0 }} style={styles.ring}>
                                {thumb}
                            </LinearGradient>
                        )}
                        <Text numberOfLines={1} style={[styles.label, seen && styles.labelSeen]}>
                            {index === stories.length - 1 && !seen ? (language === 'en' ? 'New' : 'Nouveau') : timeAgo(story.createdAt, language, true)}
                        </Text>
                    </TouchableOpacity>
                );
            })}
        </ScrollView>
    );
};

const styles = StyleSheet.create({
    scroller: {
        flexGrow: 0,
        borderBottomWidth: StyleSheet.hairlineWidth,
        borderBottomColor: C.border,
    },
    row: {
        paddingHorizontal: 10,
        paddingVertical: 12,
        gap: 12,
    },
    item: {
        alignItems: 'center',
        width: SIZE + 8,
    },
    ring: {
        width: SIZE + 6,
        height: SIZE + 6,
        borderRadius: (SIZE + 6) / 2,
        alignItems: 'center',
        justifyContent: 'center',
    },
    ringSeen: {
        backgroundColor: C.borderStrong,
    },
    inner: {
        width: SIZE + 2,
        height: SIZE + 2,
        borderRadius: (SIZE + 2) / 2,
        backgroundColor: C.bg,
        alignItems: 'center',
        justifyContent: 'center',
    },
    image: {
        width: SIZE - 2,
        height: SIZE - 2,
        borderRadius: (SIZE - 2) / 2,
    },
    placeholder: {
        alignItems: 'center',
        justifyContent: 'center',
    },
    lockBadge: {
        position: 'absolute',
        right: 0,
        bottom: 0,
        width: 22,
        height: 22,
        borderRadius: 11,
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: C.mediaTo,
        borderWidth: 2,
        borderColor: C.bg,
    },
    label: {
        color: C.soft,
        fontSize: 12,
        marginTop: 5,
        fontWeight: '600',
    },
    labelSeen: {
        color: C.muted,
        fontWeight: '500',
    },
});
