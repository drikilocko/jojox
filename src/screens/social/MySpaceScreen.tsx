import React, { useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Platform, ScrollView, StyleSheet, TouchableOpacity, View } from 'react-native';
import { Feather, MaterialCommunityIcons } from '@expo/vector-icons';
import { LocalizedText as Text, useLanguage } from '../../context/LanguageContext';
import { useSocial } from '../../context/SocialContext';
import { useVip } from '../../context/VipContext';
import { activePlan, AVATAR_MAX_BYTES, SocialError, updateMyProfile, uploadAvatar } from '../../lib/social';
import { PLANS } from '../../lib/plans';
import { Avatar } from '../../components/social/Avatar';
import { PostGrid } from '../../components/social/PostGrid';
import { BlockedNotice } from '../../components/social/Banners';
import { ProfileEditForm } from '../../components/social/ProfileEditForm';
import { SubscriptionCard } from '../../components/social/SubscriptionCard';
import { C, PROFILE_MAX_WIDTH } from '../../components/social/theme';
import { GridSkeleton } from '../../components/social/motion';
import { TYPE } from '../../components/social/type';

/** Opens the browser file picker and resolves with the chosen image (web only). */
const pickImageFile = (): Promise<File | null> => new Promise((resolve) => {
    if (Platform.OS !== 'web' || typeof document === 'undefined') {
        resolve(null);
        return;
    }
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = 'image/jpeg,image/png,image/webp';
    input.onchange = () => resolve(input.files?.[0] ?? null);
    input.click();
});

export const MySpaceScreen: React.FC<{ onOpenSettings: () => void }> = ({ onOpenSettings }) => {
    const { language } = useLanguage();
    const en = language === 'en';
    const { account, setAccount } = useVip();
    const { videos, savedIds, likedIds, refreshMyLists, openPost, openChat, unreadChat, toast } = useSocial();
    const [tab, setTab] = useState<'saved' | 'liked'>('saved');
    const [editing, setEditing] = useState(false);
    const [uploading, setUploading] = useState(false);

    useEffect(() => {
        void refreshMyLists();
    }, [refreshMyLists]);

    const resolve = (ids: string[] | null) =>
        (ids ?? []).map((id) => videos.find((video) => video.id === id)).filter((video): video is NonNullable<typeof video> => !!video);
    const saved = useMemo(() => resolve(savedIds), [savedIds, videos]); // eslint-disable-line react-hooks/exhaustive-deps
    const liked = useMemo(() => resolve(likedIds), [likedIds, videos]); // eslint-disable-line react-hooks/exhaustive-deps
    const shown = tab === 'saved' ? saved : liked;

    if (!account) return null;

    const changeAvatar = async () => {
        if (Platform.OS !== 'web') {
            toast(en ? 'Change your photo from the website.' : 'Changez votre photo depuis le site web.');
            return;
        }
        const file = await pickImageFile();
        if (!file) return;
        if (file.size > AVATAR_MAX_BYTES) {
            toast(en ? 'The photo must be 2 MB or less.' : 'La photo doit faire 2 Mo maximum.');
            return;
        }
        setUploading(true);
        try {
            const url = await uploadAvatar(account.id, file);
            setAccount(await updateMyProfile({ username: account.username ?? '', bio: account.bio, avatarUrl: url }));
            toast(en ? 'Profile photo updated' : 'Photo de profil mise à jour');
        } catch (uploadError: unknown) {
            console.error('Unable to change the avatar.', uploadError);
            const code = uploadError instanceof SocialError ? uploadError.code : null;
            toast(code === 'avatar-type'
                ? en ? 'Use a JPEG, PNG or WebP image.' : 'Utilisez une image JPEG, PNG ou WebP.'
                : en ? 'The photo could not be uploaded.' : 'La photo n’a pas pu être envoyée.');
        } finally {
            setUploading(false);
        }
    };

    return (
        <ScrollView style={styles.page} contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
            <View style={styles.column}>
                <View style={styles.topBar}>
                    <Feather name="lock" size={14} color={C.muted} />
                    <Text style={styles.topUsername}>{account.username}</Text>
                    <View style={{ flex: 1 }} />
                    <TouchableOpacity onPress={openChat} style={styles.iconButton} accessibilityLabel="Messages">
                        <Feather name="send" size={22} color={C.text} />
                        {unreadChat > 0 && (
                            <View style={styles.badge}><Text style={styles.badgeText}>{unreadChat > 9 ? '9+' : unreadChat}</Text></View>
                        )}
                    </TouchableOpacity>
                    <TouchableOpacity onPress={onOpenSettings} style={styles.iconButton} accessibilityLabel={en ? 'Settings' : 'Paramètres'}>
                        <Feather name="settings" size={22} color={C.text} />
                    </TouchableOpacity>
                </View>

                <View style={styles.headRow}>
                    <TouchableOpacity onPress={() => { void changeAvatar(); }} activeOpacity={0.85} accessibilityLabel={en ? 'Change profile photo' : 'Changer la photo de profil'}>
                        <Avatar uri={account.avatarUrl} name={account.username} size={86} />
                        <View style={styles.avatarPlus}>
                            {uploading ? <ActivityIndicator size="small" color={C.onAccent} /> : <Feather name="plus" size={14} color={C.onAccent} />}
                        </View>
                    </TouchableOpacity>
                    <View style={styles.stats}>
                        <View style={styles.stat}>
                            <Text style={styles.statValue}>{savedIds ? saved.length : '–'}</Text>
                            <Text style={styles.statLabel}>{en ? 'saved' : 'enregistrés'}</Text>
                        </View>
                        <View style={styles.stat}>
                            <Text style={styles.statValue}>{likedIds ? liked.length : '–'}</Text>
                            <Text style={styles.statLabel}>J’aime</Text>
                        </View>
                        <View style={styles.stat}>
                            <Text style={[styles.statValue, activePlan(account) === 'premium' && { color: C.gold }]}>
                                {activePlan(account) === 'none' ? '–' : PLANS[activePlan(account) as 'standard' | 'premium'].name[language]}
                            </Text>
                            <Text style={styles.statLabel}>{en ? 'plan' : 'formule'}</Text>
                        </View>
                    </View>
                </View>

                <View style={styles.bioBlock}>
                    <View style={styles.nameRow}>
                        <Text style={styles.displayName}>{account.username}</Text>
                    </View>
                    <Text style={styles.email}>{account.email}</Text>
                    {!!account.bio && <Text style={styles.bio}>{account.bio}</Text>}
                </View>

                <View style={styles.buttons}>
                    <TouchableOpacity style={[styles.flex, styles.secondary]} onPress={() => setEditing((value) => !value)}>
                        <Text style={styles.secondaryText}>{editing ? (en ? 'Cancel' : 'Annuler') : (en ? 'Edit profile' : 'Modifier le profil')}</Text>
                    </TouchableOpacity>
                    <TouchableOpacity style={[styles.flex, styles.secondary]} onPress={openChat}>
                        <Text style={styles.secondaryText}>{en ? 'Messages' : 'Messages'}{unreadChat > 0 ? ` (${unreadChat})` : ''}</Text>
                    </TouchableOpacity>
                </View>

                {editing && (
                    <View style={styles.form}>
                        <ProfileEditForm onDone={() => setEditing(false)} />
                    </View>
                )}

                <BlockedNotice />
                <View style={{ paddingHorizontal: 16, paddingBottom: 14 }}>
                    <SubscriptionCard />
                </View>

                <View style={styles.tabs}>
                    <TouchableOpacity style={[styles.tab, tab === 'saved' && styles.tabActive]} onPress={() => setTab('saved')}>
                        <MaterialCommunityIcons name={tab === 'saved' ? 'bookmark' : 'bookmark-outline'} size={20} color={tab === 'saved' ? C.gold : C.faint} />
                        <Text style={[styles.tabText, tab === 'saved' && { color: C.text }]}>{en ? 'Saved' : 'Enregistrés'}</Text>
                    </TouchableOpacity>
                    <TouchableOpacity style={[styles.tab, tab === 'liked' && styles.tabActive]} onPress={() => setTab('liked')}>
                        <MaterialCommunityIcons name={tab === 'liked' ? 'heart' : 'heart-outline'} size={20} color={tab === 'liked' ? C.gold : C.faint} />
                        <Text style={[styles.tabText, tab === 'liked' && { color: C.text }]}>J’aime</Text>
                    </TouchableOpacity>
                </View>

                {(tab === 'saved' ? savedIds : likedIds) === null ? (
                    <GridSkeleton count={6} />
                ) : (
                    <PostGrid
                        videos={shown}
                        onOpen={(index) => openPost(shown.map((video) => video.id), index)}
                        emptyText={tab === 'saved'
                            ? en ? 'Save posts to find them here.' : 'Enregistrez des publications pour les retrouver ici.'
                            : en ? 'Posts you like appear here.' : 'Les publications que vous aimez apparaissent ici.'}
                    />
                )}

            </View>
        </ScrollView>
    );
};

const styles = StyleSheet.create({
    page: { flex: 1, backgroundColor: C.bg },
    content: { paddingBottom: 30 },
    column: { width: '100%', maxWidth: PROFILE_MAX_WIDTH, alignSelf: 'center' },
    topBar: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 16, paddingTop: 12, paddingBottom: 4 },
    topUsername: { ...TYPE.title, color: C.text },
    iconButton: { padding: 6 },
    badge: {
        position: 'absolute', top: 0, right: 0, minWidth: 18, height: 18, borderRadius: 9, paddingHorizontal: 4,
        alignItems: 'center', justifyContent: 'center', backgroundColor: C.like, borderWidth: 2, borderColor: C.bg,
    },
    badgeText: { color: '#ffffff', fontSize: 10, fontWeight: '800' },
    headRow: { flexDirection: 'row', alignItems: 'center', gap: 18, paddingHorizontal: 16, paddingVertical: 10 },
    avatarPlus: {
        position: 'absolute', right: -2, bottom: -2, width: 28, height: 28, borderRadius: 14, alignItems: 'center',
        justifyContent: 'center', backgroundColor: C.accent, borderWidth: 3, borderColor: C.bg,
    },
    stats: { flex: 1, flexDirection: 'row', justifyContent: 'space-around' },
    stat: { alignItems: 'center' },
    statValue: { ...TYPE.heading, color: C.text },
    statLabel: { color: C.muted, fontSize: 12 },
    bioBlock: { paddingHorizontal: 16, gap: 2 },
    nameRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
    displayName: { ...TYPE.heading, color: C.strong },
    email: { color: C.muted, fontSize: 13 },
    bio: { color: C.soft, fontSize: 14, lineHeight: 20, marginTop: 4 },
    buttons: { flexDirection: 'row', gap: 8, paddingHorizontal: 16, paddingVertical: 14 },
    flex: { flex: 1 },
    secondary: { alignItems: 'center', justifyContent: 'center', height: 42, borderRadius: 999, borderWidth: 1, borderColor: C.borderStrong },
    secondaryText: { color: C.text, fontSize: 14, fontWeight: '600' },
    form: {
        marginHorizontal: 16, marginBottom: 14, padding: 14, gap: 6, borderRadius: 14,
        backgroundColor: C.surface, borderWidth: 1, borderColor: C.border,
    },
    tabs: { flexDirection: 'row', borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: C.border },
    tab: {
        flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, paddingVertical: 11,
        borderBottomWidth: 1.5, borderBottomColor: 'transparent',
    },
    tabActive: { borderBottomColor: C.gold },
    tabText: { color: C.faint, fontSize: 13, fontWeight: '600' },
});
