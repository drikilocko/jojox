import React, { useRef } from 'react';
import { Modal, ScrollView, StyleSheet, TouchableOpacity, View } from 'react-native';
import { Feather } from '@expo/vector-icons';
import { LocalizedText as Text, useLanguage } from '../../context/LanguageContext';
import { useSocial } from '../../context/SocialContext';
import { FeedPost } from './FeedPost';
import { C, FEED_MAX_WIDTH } from './theme';

/** Opens posts from a grid as a scrollable list, starting at the tapped one. */
export const PostViewer: React.FC<{ ids: string[]; initialIndex: number; onClose: () => void }> = ({ ids, initialIndex, onClose }) => {
    const { videos } = useSocial();
    const { language } = useLanguage();
    const scrollRef = useRef<ScrollView>(null);
    const scrolled = useRef(false);
    const posts = ids
        .map((id) => videos.find((video) => video.id === id))
        .filter((video): video is NonNullable<typeof video> => !!video);

    return (
        <Modal visible animationType="slide" onRequestClose={onClose}>
            <View style={styles.page}>
                <View style={styles.header}>
                    <TouchableOpacity onPress={onClose} style={styles.back} accessibilityLabel={language === 'en' ? 'Back' : 'Retour'}>
                        <Feather name="arrow-left" size={24} color={C.text} />
                    </TouchableOpacity>
                    <Text style={styles.title}>{language === 'en' ? 'Posts' : 'Publications'}</Text>
                    <View style={styles.back} />
                </View>
                <ScrollView ref={scrollRef} contentContainerStyle={styles.content}>
                    {posts.map((video, index) => (
                        <View
                            key={video.id}
                            onLayout={index === initialIndex ? (event) => {
                                if (scrolled.current) return;
                                scrolled.current = true;
                                scrollRef.current?.scrollTo({ y: event.nativeEvent.layout.y, animated: false });
                            } : undefined}
                        >
                            <FeedPost video={video} />
                        </View>
                    ))}
                    {posts.length === 0 && (
                        <Text style={styles.empty}>{language === 'en' ? 'This post is no longer available.' : 'Cette publication n’est plus disponible.'}</Text>
                    )}
                </ScrollView>
            </View>
        </Modal>
    );
};

const styles = StyleSheet.create({
    page: {
        flex: 1,
        backgroundColor: C.bg,
    },
    header: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        paddingHorizontal: 8,
        paddingVertical: 8,
        borderBottomWidth: StyleSheet.hairlineWidth,
        borderBottomColor: C.border,
    },
    back: {
        width: 40,
        padding: 6,
    },
    title: {
        color: C.text,
        fontSize: 16,
        fontWeight: '700',
    },
    content: {
        width: '100%',
        maxWidth: FEED_MAX_WIDTH,
        alignSelf: 'center',
        paddingBottom: 40,
    },
    empty: {
        color: C.muted,
        fontSize: 14,
        textAlign: 'center',
        marginTop: 40,
    },
});
