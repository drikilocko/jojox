import React from 'react';
import { ScrollView, StyleSheet, TouchableOpacity, View } from 'react-native';
import { Feather } from '@expo/vector-icons';
import { LocalizedText as Text, useLanguage } from '../../context/LanguageContext';
import { useSocial } from '../../context/SocialContext';
import { useVip } from '../../context/VipContext';
import { FeedPost } from '../../components/social/FeedPost';
import { StoriesRow } from '../../components/social/StoriesRow';
import { BlockedNotice, UpsellBanner } from '../../components/social/Banners';
import { C, FEED_MAX_WIDTH } from '../../components/social/theme';
import { FeedSkeleton, fx } from '../../components/social/motion';
import { TYPE } from '../../components/social/type';

/** The plans card comes after this many posts. */
const UPSELL_AFTER = 3;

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

                {loading && videos.length === 0 ? (
                    <FeedSkeleton />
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
                        {videos.map((video, index) => (
                            <React.Fragment key={video.id}>
                                <View {...fx('fade')}>
                                    <FeedPost video={video} onOpenCreator={onOpenCreator ?? (() => setTab('jojo'))} />
                                </View>
                                {index === Math.min(UPSELL_AFTER, videos.length) - 1 && <UpsellBanner />}
                            </React.Fragment>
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
        ...TYPE.title,
        color: C.text,
        textAlign: 'center',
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
