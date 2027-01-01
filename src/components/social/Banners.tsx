import React from 'react';
import { StyleSheet, TouchableOpacity, View } from 'react-native';
import { Feather, MaterialCommunityIcons } from '@expo/vector-icons';
import { LocalizedText as Text, useLanguage } from '../../context/LanguageContext';
import { useSocial } from '../../context/SocialContext';
import { useVip } from '../../context/VipContext';
import { activePlan } from '../../lib/social';
import { PLANS, formatPlanPrice } from '../../lib/plans';
import { A, C } from './theme';
import { fx } from './motion';
import { TYPE } from './type';

/** Inline card of the feed: "Passez en Premium" (members) or "Abonnez-vous" (no plan). Nothing for Premium. */
export const UpsellBanner: React.FC = () => {
    const { language } = useLanguage();
    const en = language === 'en';
    const { account, openPayment } = useVip();
    const { videos } = useSocial();
    const plan = activePlan(account);
    if (plan === 'premium' || account?.isAdmin) return null;

    const lockedPremium = videos.filter((video) => video.locked && video.visibility === 'premium').length;
    const lockedAll = videos.filter((video) => video.locked).length;
    const toPremium = plan === 'standard';
    const price = formatPlanPrice(toPremium ? PLANS.premium : PLANS.standard, language);

    return (
        <TouchableOpacity
            {...fx('press', 'sheen')}
            activeOpacity={0.9}
            onPress={() => openPayment(toPremium ? 'premium' : 'standard')}
            style={styles.upsell}
            accessibilityRole="button"
        >
            <View style={styles.eyebrowRow}>
                <MaterialCommunityIcons name="crown-outline" size={15} color={C.gold} />
                <Text style={styles.eyebrow}>{toPremium ? 'Premium' : en ? 'Private circle' : 'Cercle privé'}</Text>
            </View>
            <Text style={styles.title}>
                {toPremium
                    ? en ? 'Upgrade for more videos' : 'Passez en Premium pour plus de vidéos'
                    : en ? 'Unlock every video' : 'Débloquez toutes les vidéos'}
            </Text>
            <Text style={styles.sub}>
                {toPremium
                    ? lockedPremium > 0
                        ? en
                            ? `${lockedPremium} Premium post${lockedPremium > 1 ? 's' : ''} waiting • ${price} / month`
                            : `${lockedPremium} publication${lockedPremium > 1 ? 's' : ''} Premium vous attend${lockedPremium > 1 ? 'ent' : ''} • ${price} / mois`
                        : en ? `Exclusive Premium videos • ${price} / month` : `Vidéos Premium exclusives • ${price} / mois`
                    : lockedAll > 0
                        ? en
                            ? `${lockedAll} private post${lockedAll > 1 ? 's' : ''} • from ${price} / month`
                            : `${lockedAll} publication${lockedAll > 1 ? 's' : ''} privée${lockedAll > 1 ? 's' : ''} • dès ${price} / mois`
                        : en ? `From ${price} / month` : `Dès ${price} / mois`}
            </Text>
            <View style={styles.cta}>
                <Text style={styles.ctaText}>{toPremium ? (en ? 'Go Premium' : 'Passer Premium') : (en ? 'See the plans' : 'Voir les formules')}</Text>
                <Feather name="arrow-right" size={15} color={C.onAccent} />
            </View>
        </TouchableOpacity>
    );
};

export const BlockedNotice: React.FC = () => {
    const { language } = useLanguage();
    const { account } = useVip();
    if (!account?.isBlocked) return null;
    return (
        <View style={styles.blocked}>
            <Feather name="alert-octagon" size={18} color={C.danger} />
            <Text style={styles.blockedText}>
                {language === 'en'
                    ? 'Your account has been blocked by Jojo. You can still watch, but you can no longer like, comment or send messages.'
                    : 'Votre compte a été bloqué par Jojo. Vous pouvez encore regarder, mais plus aimer, commenter ni envoyer de messages.'}
            </Text>
        </View>
    );
};

const styles = StyleSheet.create({
    upsell: {
        alignItems: 'center',
        marginHorizontal: 10,
        marginVertical: 14,
        paddingHorizontal: 20,
        paddingVertical: 24,
        borderRadius: 18,
        borderWidth: 1,
        borderColor: A('gold', 35),
        backgroundColor: C.surface,
    },
    eyebrowRow: { flexDirection: 'row', alignItems: 'center', gap: 7 },
    eyebrow: { ...TYPE.eyebrow, color: C.gold },
    title: { ...TYPE.title, color: C.strong, textAlign: 'center', marginTop: 10 },
    sub: { color: C.muted, fontSize: 13, lineHeight: 19, textAlign: 'center', marginTop: 6 },
    cta: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 8,
        marginTop: 16,
        paddingHorizontal: 22,
        paddingVertical: 11,
        borderRadius: 999,
        backgroundColor: C.accent,
    },
    ctaText: { color: C.onAccent, fontSize: 14, fontWeight: '700' },
    blocked: {
        flexDirection: 'row',
        alignItems: 'flex-start',
        gap: 10,
        margin: 12,
        padding: 12,
        borderRadius: 12,
        backgroundColor: A('dangerBg', 35),
        borderWidth: 1,
        borderColor: A('danger', 45),
    },
    blockedText: {
        flex: 1,
        color: C.dangerText,
        fontSize: 13,
        lineHeight: 19,
        fontWeight: '600',
    },
});
