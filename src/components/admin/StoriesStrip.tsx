import React from 'react';
import { Image, ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Feather } from '@expo/vector-icons';
import type { AdminStory } from '../../lib/adminSocial';
import { Lang, Translate, audienceColor, audienceLabel, colors, compactNumber, confirmAction, timeAgo } from './ui';

interface Props {
    stories: AdminStory[];
    language: Lang;
    t: Translate;
    onNewStory: () => void;
    onDelete: (story: AdminStory) => void;
}

/** The stories currently online (last 24 h) with their views, and a delete button. */
export const StoriesStrip: React.FC<Props> = ({ stories, language, t, onNewStory, onDelete }) => (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.row} style={styles.scroller}>
        <TouchableOpacity style={[styles.card, styles.add]} onPress={onNewStory} accessibilityRole="button">
            <Feather name="plus" size={26} color={colors.gold} />
            <Text style={styles.addText}>{t('Nouvelle story', 'New story')}</Text>
        </TouchableOpacity>
        {stories.map((story) => (
            <View key={story.id} style={styles.card}>
                {story.url && story.mediaType === 'photo' ? (
                    <Image source={{ uri: story.url }} style={StyleSheet.absoluteFill} resizeMode="cover" />
                ) : story.url ? (
                    React.createElement('video', {
                        src: story.url,
                        muted: true,
                        playsInline: true,
                        preload: 'metadata',
                        style: { width: '100%', height: '100%', objectFit: 'cover' },
                    })
                ) : null}
                <View style={styles.top}>
                    <View style={[styles.dot, { backgroundColor: audienceColor(story.visibility) }]} />
                    <Text style={styles.small} numberOfLines={1}>{audienceLabel(story.visibility, t)}</Text>
                </View>
                <TouchableOpacity
                    style={styles.delete}
                    onPress={() => { if (confirmAction(t('Supprimer cette story ?', 'Delete this story?'))) onDelete(story); }}
                    accessibilityLabel={t('Supprimer la story', 'Delete story')}
                >
                    <Feather name="trash-2" size={14} color={colors.danger} />
                </TouchableOpacity>
                <View style={styles.bottom}>
                    <Feather name="eye" size={12} color="#ffffff" />
                    <Text style={styles.small}>{compactNumber(story.viewCount, language)} · {timeAgo(story.createdAt, language)}</Text>
                </View>
            </View>
        ))}
    </ScrollView>
);

const styles = StyleSheet.create({
    scroller: {
        flexGrow: 0,
    },
    row: {
        gap: 10,
    },
    card: {
        width: 96,
        height: 150,
        overflow: 'hidden',
        borderRadius: 12,
        backgroundColor: colors.surface2,
    },
    add: {
        alignItems: 'center',
        justifyContent: 'center',
        gap: 6,
        borderWidth: 1,
        borderStyle: 'dashed',
        borderColor: 'rgba(251, 191, 36, 0.5)',
    },
    addText: {
        color: colors.soft,
        fontSize: 11,
        fontWeight: '800',
        textAlign: 'center',
    },
    top: {
        position: 'absolute',
        top: 6,
        left: 6,
        right: 34,
        flexDirection: 'row',
        alignItems: 'center',
        gap: 4,
    },
    dot: {
        width: 7,
        height: 7,
        borderRadius: 4,
    },
    delete: {
        position: 'absolute',
        top: 2,
        right: 2,
        width: 30,
        height: 30,
        borderRadius: 15,
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: 'rgba(0, 0, 0, 0.6)',
    },
    bottom: {
        position: 'absolute',
        left: 0,
        right: 0,
        bottom: 0,
        flexDirection: 'row',
        alignItems: 'center',
        gap: 4,
        padding: 6,
        backgroundColor: 'rgba(0, 0, 0, 0.55)',
    },
    small: {
        flexShrink: 1,
        color: '#ffffff',
        fontSize: 10,
        fontWeight: '800',
    },
});
