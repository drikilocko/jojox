import React from 'react';
import { StyleSheet, Text, TouchableOpacity, View, useWindowDimensions } from 'react-native';
import { Feather } from '@expo/vector-icons';
import type { AdminAccount } from '../../lib/adminSocial';
import { Avatar, Button, Lang, Translate, colors, compactNumber } from './ui';

interface Props {
    account: AdminAccount | null;
    posts: number;
    members: number;
    likes: number;
    language: Lang;
    t: Translate;
    onEditProfile: () => void;
    onNewPost: () => void;
    onNewStory: () => void;
}

/** Page-owner header: avatar, name, counts, bio and the two main actions. */
export const ProfileHeader: React.FC<Props> = ({ account, posts, members, likes, language, t, onEditProfile, onNewPost, onNewStory }) => {
    const { width } = useWindowDimensions();
    const phone = width < 640;
    const avatarSize = phone ? 86 : 150;
    const counts: Array<[number, string]> = [
        [posts, t('publications', 'posts')],
        [members, t('membres', 'members')],
        [likes, t('j’aime', 'likes')],
    ];
    const name = account?.username ?? 'jojo';

    const countRow = (
        <View style={[styles.counts, phone && styles.countsPhone]}>
            {counts.map(([value, label]) => (
                <View key={label} style={[styles.count, phone && styles.countPhone]}>
                    <Text style={styles.countValue}>{compactNumber(value, language)}</Text>
                    <Text style={styles.countLabel}>{label}</Text>
                </View>
            ))}
        </View>
    );

    return (
        <View style={styles.wrap}>
            <View style={styles.top}>
                <TouchableOpacity onPress={onNewStory} accessibilityRole="button" accessibilityLabel={t('Nouvelle story', 'New story')}>
                    <Avatar uri={account?.avatarUrl ?? null} name={name} size={avatarSize} ring />
                    <View style={styles.plus}><Feather name="plus" size={phone ? 15 : 20} color={colors.onGold} /></View>
                </TouchableOpacity>
                <View style={styles.side}>
                    <View style={styles.nameRow}>
                        <Text style={styles.username} numberOfLines={1}>{name}</Text>
                        <View style={styles.badge}><Text style={styles.badgeText}>✓</Text></View>
                    </View>
                    {!phone && (
                        <View style={styles.actions}>
                            <Button label={t('Modifier le profil', 'Edit profile')} icon="edit-2" onPress={onEditProfile} />
                            <Button label={t('Nouvelle publication', 'New post')} icon="plus-square" kind="primary" onPress={onNewPost} />
                            <Button label={t('Nouvelle story', 'New story')} icon="plus-circle" onPress={onNewStory} />
                        </View>
                    )}
                    {countRow}
                    {!phone && <Bio account={account} t={t} />}
                </View>
            </View>
            {phone && <Bio account={account} t={t} />}
            {phone && (
                <View style={styles.actions}>
                    <Button label={t('Modifier le profil', 'Edit profile')} icon="edit-2" onPress={onEditProfile} grow />
                    <Button label={t('Publier', 'Post')} icon="plus-square" kind="primary" onPress={onNewPost} grow />
                    <Button label="Story" icon="plus-circle" onPress={onNewStory} grow />
                </View>
            )}
        </View>
    );
};

const Bio: React.FC<{ account: AdminAccount | null; t: Translate }> = ({ account, t }) => (
    <View style={styles.bio}>
        <Text style={styles.displayName}>Jojo</Text>
        <Text style={account?.bio ? styles.bioText : styles.bioEmpty}>
            {account?.bio || t('Ajoute une bio pour te présenter.', 'Add a bio to introduce yourself.')}
        </Text>
    </View>
);

const styles = StyleSheet.create({
    wrap: {
        gap: 14,
        paddingVertical: 8,
    },
    top: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 22,
    },
    plus: {
        position: 'absolute',
        right: 0,
        bottom: 0,
        width: 26,
        height: 26,
        borderRadius: 13,
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: colors.gold,
        borderWidth: 2,
        borderColor: colors.bg,
    },
    side: {
        flex: 1,
        minWidth: 0,
        gap: 14,
    },
    nameRow: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 8,
    },
    username: {
        flexShrink: 1,
        color: colors.text,
        fontSize: 21,
        fontWeight: '700',
    },
    badge: {
        width: 18,
        height: 18,
        borderRadius: 9,
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: colors.gold,
    },
    badgeText: {
        color: colors.onGold,
        fontSize: 11,
        fontWeight: '900',
    },
    actions: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        gap: 8,
    },
    counts: {
        flexDirection: 'row',
        gap: 32,
    },
    countsPhone: {
        gap: 0,
        justifyContent: 'space-between',
    },
    count: {
        flexDirection: 'row',
        alignItems: 'baseline',
        gap: 5,
    },
    countPhone: {
        flex: 1,
        flexDirection: 'column',
        alignItems: 'center',
        gap: 0,
    },
    countValue: {
        color: colors.text,
        fontSize: 16,
        fontWeight: '800',
    },
    countLabel: {
        color: colors.soft,
        fontSize: 13,
    },
    bio: {
        gap: 3,
    },
    displayName: {
        color: colors.text,
        fontSize: 14,
        fontWeight: '800',
    },
    bioText: {
        color: colors.soft,
        fontSize: 14,
        lineHeight: 20,
    },
    bioEmpty: {
        color: colors.muted,
        fontSize: 14,
        fontStyle: 'italic',
    },
});
