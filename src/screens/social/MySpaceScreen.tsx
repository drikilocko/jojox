import React, { useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Platform, ScrollView, StyleSheet, TextInput, TouchableOpacity, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { Feather, MaterialCommunityIcons } from '@expo/vector-icons';
import { LocalizedText as Text, useLanguage } from '../../context/LanguageContext';
import { useSocial } from '../../context/SocialContext';
import { useVip } from '../../context/VipContext';
import {
    activePlan,
    AVATAR_MAX_BYTES,
    daysLeft,
    SocialError,
    updateMyProfile,
    uploadAvatar,
} from '../../lib/social';
import { isValidUsername, normalizeUsername } from '../../lib/auth';
import { PLANS, formatPlanPrice } from '../../lib/plans';
import { Avatar } from '../../components/social/Avatar';
import { PostGrid } from '../../components/social/PostGrid';
import { BlockedNotice } from '../../components/social/Banners';
import { C, PROFILE_MAX_WIDTH } from '../../components/social/theme';

const BIO_MAX = 150;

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

const SubscriptionCard: React.FC = () => {
    const { language } = useLanguage();
    const en = language === 'en';
    const { account, openPayment } = useVip();
    const plan = activePlan(account);
    const left = daysLeft(account?.expiresAt ?? null);
    const expiry = account?.expiresAt
        ? new Date(account.expiresAt).toLocaleDateString(en ? 'en-US' : 'fr-FR', { day: 'numeric', month: 'long', year: 'numeric' })
        : null;

    if (account?.isAdmin) return null;

    return (
        <LinearGradient
            colors={plan === 'premium' ? ['rgba(245, 197, 66, 0.22)', 'rgba(30, 27, 75, 0.9)'] : ['rgba(139, 92, 246, 0.25)', 'rgba(15, 23, 42, 0.92)']}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            style={[styles.subCard, plan === 'premium' && { borderColor: 'rgba(253, 230, 138, 0.45)' }]}
        >
            <View style={styles.subHead}>
                <View style={[styles.subIcon, plan === 'premium' && { backgroundColor: 'rgba(253, 230, 138, 0.18)' }]}>
                    {plan === 'premium'
                        ? <MaterialCommunityIcons name="crown" size={20} color={C.gold} />
                        : <Feather name={plan === 'standard' ? 'film' : 'lock'} size={18} color={C.lilac} />}
                </View>
                <View style={{ flex: 1 }}>
                    <Text style={styles.subLabel}>{en ? 'MY SUBSCRIPTION' : 'MON ABONNEMENT'}</Text>
                    <Text style={styles.subTitle}>
                        {plan === 'none'
                            ? en ? 'No active subscription' : 'Aucun abonnement actif'
                            : `${PLANS[plan].name[language]}${en ? ' plan' : ''}`}
                    </Text>
                </View>
                {plan !== 'none' && left !== null && (
                    <View style={[styles.daysPill, left <= 3 && styles.daysPillWarn]}>
                        <Text style={styles.daysValue}>{left}</Text>
                        <Text style={styles.daysLabel}>{en ? (left === 1 ? 'day left' : 'days left') : (left === 1 ? 'jour' : 'jours')}</Text>
                    </View>
                )}
            </View>

            <Text style={styles.subText}>
                {plan === 'none'
                    ? en
                        ? `Activate your account to watch the members videos. From ${formatPlanPrice(PLANS.standard, language)} / month.`
                        : `Activez votre compte pour voir les vidéos membres. Dès ${formatPlanPrice(PLANS.standard, language)} / mois.`
                    : expiry
                        ? en ? `Active until ${expiry}.` : `Actif jusqu’au ${expiry}.`
                        : ''}
            </Text>

            <View style={styles.subButtons}>
                {plan === 'none' ? (
                    <>
                        <TouchableOpacity style={styles.flex} onPress={() => openPayment('standard')}>
                            <View style={styles.subSecondary}>
                                <Text style={styles.subSecondaryText}>Standard · {formatPlanPrice(PLANS.standard, language)}</Text>
                            </View>
                        </TouchableOpacity>
                        <TouchableOpacity style={styles.flex} onPress={() => openPayment('premium')}>
                            <LinearGradient colors={['#f5c542', '#d97706']} style={styles.subPrimary}>
                                <Text style={[styles.subPrimaryText, { color: '#1c1917' }]}>Premium · {formatPlanPrice(PLANS.premium, language)}</Text>
                            </LinearGradient>
                        </TouchableOpacity>
                    </>
                ) : (
                    <>
                        <TouchableOpacity style={styles.flex} onPress={() => openPayment(plan)}>
                            <View style={styles.subSecondary}>
                                <Feather name="refresh-cw" size={14} color={C.text} />
                                <Text style={styles.subSecondaryText}>{en ? 'Renew' : 'Renouveler'}</Text>
                            </View>
                        </TouchableOpacity>
                        {plan === 'standard' && (
                            <TouchableOpacity style={styles.flex} onPress={() => openPayment('premium')}>
                                <LinearGradient colors={['#f5c542', '#d97706']} style={styles.subPrimary}>
                                    <Feather name="zap" size={14} color="#1c1917" />
                                    <Text style={[styles.subPrimaryText, { color: '#1c1917' }]}>{en ? 'Go Premium' : 'Passer en Premium'}</Text>
                                </LinearGradient>
                            </TouchableOpacity>
                        )}
                    </>
                )}
            </View>
        </LinearGradient>
    );
};

export const MySpaceScreen: React.FC = () => {
    const { language, setLanguage } = useLanguage();
    const en = language === 'en';
    const { account, setAccount, signOut, openPayment } = useVip();
    const { videos, savedIds, likedIds, refreshMyLists, openPost, openChat, unreadChat, toast } = useSocial();
    const [tab, setTab] = useState<'saved' | 'liked'>('saved');
    const [editing, setEditing] = useState(false);
    const [username, setUsername] = useState(account?.username ?? '');
    const [bio, setBio] = useState(account?.bio ?? '');
    const [saving, setSaving] = useState(false);
    const [formError, setFormError] = useState<string | null>(null);
    const [uploading, setUploading] = useState(false);

    useEffect(() => {
        void refreshMyLists();
    }, [refreshMyLists]);

    useEffect(() => {
        if (!editing) {
            setUsername(account?.username ?? '');
            setBio(account?.bio ?? '');
        }
    }, [account, editing]);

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

    const saveProfile = async () => {
        setFormError(null);
        if (!isValidUsername(username)) {
            setFormError(en
                ? 'Username: 3 to 30 characters, lowercase letters, numbers, dots or underscores.'
                : 'Nom d’utilisateur : 3 à 30 caractères, lettres minuscules, chiffres, points ou tirets bas.');
            return;
        }
        setSaving(true);
        try {
            setAccount(await updateMyProfile({ username, bio: bio.trim(), avatarUrl: account.avatarUrl }));
            setEditing(false);
            toast(en ? 'Profile updated' : 'Profil mis à jour');
        } catch (saveError: unknown) {
            console.error('Unable to update the profile.', saveError);
            setFormError(saveError instanceof SocialError && saveError.code === '23505'
                ? en ? 'This username is already taken.' : 'Ce nom d’utilisateur est déjà pris.'
                : en ? 'The profile could not be saved.' : 'Le profil n’a pas pu être enregistré.');
        } finally {
            setSaving(false);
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
                </View>

                <View style={styles.headRow}>
                    <TouchableOpacity onPress={() => { void changeAvatar(); }} activeOpacity={0.85} accessibilityLabel={en ? 'Change profile photo' : 'Changer la photo de profil'}>
                        <Avatar uri={account.avatarUrl} name={account.username} size={86} />
                        <View style={styles.avatarPlus}>
                            {uploading ? <ActivityIndicator size="small" color="#ffffff" /> : <Feather name="plus" size={14} color="#ffffff" />}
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
                    <TouchableOpacity style={[styles.flex, styles.secondary]} onPress={() => { setEditing((value) => !value); setFormError(null); }}>
                        <Text style={styles.secondaryText}>{editing ? (en ? 'Cancel' : 'Annuler') : (en ? 'Edit profile' : 'Modifier le profil')}</Text>
                    </TouchableOpacity>
                    <TouchableOpacity style={[styles.flex, styles.secondary]} onPress={openChat}>
                        <Text style={styles.secondaryText}>{en ? 'Messages' : 'Messages'}{unreadChat > 0 ? ` (${unreadChat})` : ''}</Text>
                    </TouchableOpacity>
                </View>

                {editing && (
                    <View style={styles.form}>
                        <Text style={styles.label}>{en ? 'Username' : 'Nom d’utilisateur'}</Text>
                        <TextInput
                            style={styles.input}
                            value={username}
                            onChangeText={(text) => setUsername(normalizeUsername(text))}
                            autoCapitalize="none"
                            autoCorrect={false}
                            maxLength={30}
                            placeholderTextColor={C.faint}
                        />
                        <Text style={styles.label}>Bio</Text>
                        <TextInput
                            style={[styles.input, styles.textArea]}
                            value={bio}
                            onChangeText={(text) => setBio(text.slice(0, BIO_MAX))}
                            multiline
                            maxLength={BIO_MAX}
                            placeholder={en ? 'A few words about you' : 'Quelques mots sur vous'}
                            placeholderTextColor={C.faint}
                        />
                        <Text style={styles.counter}>{bio.length}/{BIO_MAX}</Text>
                        {formError && <Text style={styles.error}>{formError}</Text>}
                        <TouchableOpacity onPress={() => { void saveProfile(); }} disabled={saving}>
                            <LinearGradient colors={[C.accent, C.accentDeep]} style={styles.saveButton}>
                                {saving ? <ActivityIndicator color="#ffffff" /> : <Text style={styles.saveText}>{en ? 'Save' : 'Enregistrer'}</Text>}
                            </LinearGradient>
                        </TouchableOpacity>
                    </View>
                )}

                <BlockedNotice />
                <View style={{ paddingHorizontal: 16, paddingBottom: 14 }}>
                    <SubscriptionCard />
                </View>

                <View style={styles.tabs}>
                    <TouchableOpacity style={[styles.tab, tab === 'saved' && styles.tabActive]} onPress={() => setTab('saved')}>
                        <MaterialCommunityIcons name={tab === 'saved' ? 'bookmark' : 'bookmark-outline'} size={20} color={tab === 'saved' ? C.text : C.faint} />
                        <Text style={[styles.tabText, tab === 'saved' && { color: C.text }]}>{en ? 'Saved' : 'Enregistrés'}</Text>
                    </TouchableOpacity>
                    <TouchableOpacity style={[styles.tab, tab === 'liked' && styles.tabActive]} onPress={() => setTab('liked')}>
                        <MaterialCommunityIcons name={tab === 'liked' ? 'heart' : 'heart-outline'} size={20} color={tab === 'liked' ? C.text : C.faint} />
                        <Text style={[styles.tabText, tab === 'liked' && { color: C.text }]}>J’aime</Text>
                    </TouchableOpacity>
                </View>

                {(tab === 'saved' ? savedIds : likedIds) === null ? (
                    <ActivityIndicator color={C.violet} style={{ marginVertical: 30 }} />
                ) : (
                    <PostGrid
                        videos={shown}
                        onOpen={(index) => openPost(shown.map((video) => video.id), index)}
                        emptyText={tab === 'saved'
                            ? en ? 'Save posts to find them here.' : 'Enregistrez des publications pour les retrouver ici.'
                            : en ? 'Posts you like appear here.' : 'Les publications que vous aimez apparaissent ici.'}
                    />
                )}

                <View style={styles.settings}>
                    <Text style={styles.settingsTitle}>{en ? 'Settings' : 'Paramètres'}</Text>
                    <View style={styles.settingRow}>
                        <Feather name="globe" size={18} color={C.soft} />
                        <Text style={styles.settingText}>{en ? 'Language' : 'Langue'}</Text>
                        <View style={styles.segment}>
                            {(['fr', 'en'] as const).map((code) => (
                                <TouchableOpacity
                                    key={code}
                                    style={[styles.segmentItem, language === code && styles.segmentActive]}
                                    onPress={() => setLanguage(code)}
                                >
                                    <Text style={[styles.segmentText, language === code && { color: '#ffffff' }]}>{code === 'fr' ? 'Français' : 'English'}</Text>
                                </TouchableOpacity>
                            ))}
                        </View>
                    </View>
                    {!account.isAdmin && (
                        <TouchableOpacity style={styles.settingRow} onPress={() => openPayment('custom')}>
                            <Feather name="star" size={18} color={C.soft} />
                            <Text style={styles.settingText}>{en ? 'Custom request' : 'Demande sur mesure'}</Text>
                            <Feather name="chevron-right" size={18} color={C.faint} />
                        </TouchableOpacity>
                    )}
                    <TouchableOpacity style={styles.settingRow} onPress={() => { void signOut(); }}>
                        <Feather name="log-out" size={18} color={C.danger} />
                        <Text style={[styles.settingText, { color: C.danger }]}>{en ? 'Sign out' : 'Se déconnecter'}</Text>
                    </TouchableOpacity>
                </View>
            </View>
        </ScrollView>
    );
};

const styles = StyleSheet.create({
    page: { flex: 1, backgroundColor: C.bg },
    content: { paddingBottom: 30 },
    column: { width: '100%', maxWidth: PROFILE_MAX_WIDTH, alignSelf: 'center' },
    topBar: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 16, paddingTop: 12, paddingBottom: 4 },
    topUsername: { color: C.text, fontSize: 20, fontWeight: '800' },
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
    statValue: { color: C.text, fontSize: 17, fontWeight: '800' },
    statLabel: { color: C.soft, fontSize: 13 },
    bioBlock: { paddingHorizontal: 16, gap: 2 },
    nameRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
    displayName: { color: C.text, fontSize: 15, fontWeight: '700' },
    email: { color: C.muted, fontSize: 13 },
    bio: { color: C.soft, fontSize: 14, lineHeight: 20, marginTop: 4 },
    buttons: { flexDirection: 'row', gap: 8, paddingHorizontal: 16, paddingVertical: 14 },
    flex: { flex: 1 },
    secondary: { alignItems: 'center', justifyContent: 'center', height: 38, borderRadius: 10, backgroundColor: C.raised },
    secondaryText: { color: C.text, fontSize: 14, fontWeight: '700' },
    form: {
        marginHorizontal: 16, marginBottom: 14, padding: 14, gap: 6, borderRadius: 14,
        backgroundColor: C.surface, borderWidth: 1, borderColor: C.border,
    },
    label: { color: C.muted, fontSize: 13, fontWeight: '600', marginTop: 4 },
    input: {
        color: C.text, fontSize: 16, fontFamily: 'Montserrat_400Regular', borderWidth: 1, borderColor: C.border,
        borderRadius: 10, paddingHorizontal: 12, paddingVertical: 11, backgroundColor: C.bg,
    },
    textArea: { minHeight: 80, textAlignVertical: 'top' },
    counter: { color: C.faint, fontSize: 12, textAlign: 'right' },
    error: { color: C.danger, fontSize: 13 },
    saveButton: { alignItems: 'center', justifyContent: 'center', height: 44, borderRadius: 10, marginTop: 6 },
    saveText: { color: '#ffffff', fontSize: 15, fontWeight: '800' },
    subCard: { borderRadius: 16, padding: 14, gap: 10, borderWidth: 1, borderColor: 'rgba(167, 139, 250, 0.35)' },
    subHead: { flexDirection: 'row', alignItems: 'center', gap: 12 },
    subIcon: {
        width: 40, height: 40, borderRadius: 12, alignItems: 'center', justifyContent: 'center',
        backgroundColor: 'rgba(139, 92, 246, 0.2)',
    },
    subLabel: { color: C.violet, fontSize: 11, fontWeight: '800', letterSpacing: 1 },
    subTitle: { color: C.text, fontSize: 17, fontWeight: '800' },
    daysPill: {
        alignItems: 'center', paddingHorizontal: 10, paddingVertical: 5, borderRadius: 12,
        backgroundColor: 'rgba(52, 211, 153, 0.14)', borderWidth: 1, borderColor: 'rgba(52, 211, 153, 0.4)',
    },
    daysPillWarn: { backgroundColor: 'rgba(248, 113, 113, 0.14)', borderColor: 'rgba(248, 113, 113, 0.45)' },
    daysValue: { color: C.text, fontSize: 18, fontWeight: '900' },
    daysLabel: { color: C.soft, fontSize: 10, fontWeight: '600' },
    subText: { color: C.soft, fontSize: 13, lineHeight: 19 },
    subButtons: { flexDirection: 'row', gap: 8, flexWrap: 'wrap' },
    subPrimary: {
        flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, minHeight: 40,
        paddingHorizontal: 10, borderRadius: 10,
    },
    subPrimaryText: { color: '#ffffff', fontSize: 13, fontWeight: '800' },
    subSecondary: {
        flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, minHeight: 40,
        paddingHorizontal: 10, borderRadius: 10, backgroundColor: 'rgba(255, 255, 255, 0.1)',
    },
    subSecondaryText: { color: C.text, fontSize: 13, fontWeight: '700' },
    tabs: { flexDirection: 'row', borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: C.border },
    tab: {
        flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, paddingVertical: 11,
        borderBottomWidth: 1.5, borderBottomColor: 'transparent',
    },
    tabActive: { borderBottomColor: C.text },
    tabText: { color: C.faint, fontSize: 13, fontWeight: '700' },
    settings: { marginTop: 24, marginHorizontal: 16, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: C.border, paddingTop: 12 },
    settingsTitle: { color: C.muted, fontSize: 12, fontWeight: '800', letterSpacing: 1, marginBottom: 4 },
    settingRow: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 13 },
    settingText: { flex: 1, color: C.text, fontSize: 15, fontWeight: '600' },
    segment: { flexDirection: 'row', backgroundColor: C.raised, borderRadius: 10, padding: 3 },
    segmentItem: { paddingHorizontal: 10, paddingVertical: 6, borderRadius: 8 },
    segmentActive: { backgroundColor: C.accent },
    segmentText: { color: C.muted, fontSize: 13, fontWeight: '700' },
});
