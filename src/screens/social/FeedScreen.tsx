import React from 'react';
import { ActivityIndicator, ScrollView, StyleSheet, TouchableOpacity, View } from 'react-native';
import { Feather } from '@expo/vector-icons';
import { LocalizedText as Text, useLanguage } from '../../context/LanguageContext';
import { useSocial } from '../../context/SocialContext';
import { useVip } from '../../context/VipContext';
import { FeedPost } from '../../components/social/FeedPost';
import { StoriesRow } from '../../components/social/StoriesRow';
import { BlockedNotice, UpsellBanner } from '../../components/social/Banners';
import { C, FEED_MAX_WIDTH } from '../../components/social/theme';

export const FeedScreen: React.FC<{ header?: React.ReactNode; onOpenCreator?: () => void }> = ({ header, onOpenCreator }) => {
    const { language } = useLanguage();
    const en = language === 'en';
    const { videos, loading, error, refresh } = useSocial();
    const { setTab } = useVip();

    return (
        <ScrollView style={styles.page} contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
            {header}
            <View style={styles.column}>
                <StoriesRow />
                <BlockedNotice />
                <UpsellBanner />

                {loading && videos.length === 0 ? (
                    <ActivityIndicator color={C.violet} size="large" style={{ marginTop: 60 }} />
                ) : error && videos.length === 0 ? (
                    <View style={styles.state}>
                        <Feather name="wifi-off" size={28} color={C.faint} />
                        <Text style={styles.stateText}>{error}</Text>
                        <TouchableOpacity onPress={() => { void refresh(); }} style={styles.retry}>
                            <Text style={styles.retryText}>{en ? 'Try again' : 'Réessayer'}</Text>
                        </TouchableOpacity>
                    </View>
                ) : videos.length === 0 ? (
                    <View style={styles.state}>
                        <Feather name="film" size={28} color={C.faint} />
                        <Text style={styles.stateTitle}>{en ? 'No posts yet' : 'Aucune publication'}</Text>
                        <Text style={styles.stateText}>{en ? 'Jojo’s next video is coming soon.' : 'La prochaine vidéo de Jojo arrive bientôt.'}</Text>
                    </View>
                ) : (
                    <>
                        {videos.map((video) => (
                            <FeedPost key={video.id} video={video} onOpenCreator={onOpenCreator ?? (() => setTab('jojo'))} />
                        ))}
                        <View style={styles.end}>
                            <Feather name="check-circle" size={26} color={C.violet} />
                            <Text style={styles.stateTitle}>{en ? 'You’re all caught up' : 'Vous êtes à jour'}</Text>
                            <Text style={styles.stateText}>{en ? 'You have seen every post.' : 'Vous avez vu toutes les publications.'}</Text>
                        </View>
                    </>
                )}
            </View>
        </ScrollView>
    );
};

const styles = StyleSheet.create({
    page: {
        flex: 1,
        backgroundColor: C.bg,
    },
    content: {
        paddingBottom: 24,
    },
    column: {
        width: '100%',
        maxWidth: FEED_MAX_WIDTH,
        alignSelf: 'center',
    },
    state: {
        alignItems: 'center',
        gap: 10,
        paddingVertical: 60,
        paddingHorizontal: 24,
    },
    stateTitle: {
        color: C.text,
        fontSize: 17,
        fontWeight: '800',
    },
    stateText: {
        color: C.muted,
        fontSize: 14,
        textAlign: 'center',
    },
    retry: {
        paddingHorizontal: 18,
        paddingVertical: 10,
        borderRadius: 10,
        backgroundColor: C.raised,
    },
    retryText: {
        color: C.text,
        fontSize: 14,
        fontWeight: '700',
    },
    end: {
        alignItems: 'center',
        gap: 6,
        paddingVertical: 34,
    },
});
