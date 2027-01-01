import React from 'react';
import { StyleSheet, TouchableOpacity, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { Feather } from '@expo/vector-icons';
import { LocalizedText as Text, useLanguage } from '../../context/LanguageContext';
import { useSocial } from '../../context/SocialContext';
import { useVip } from '../../context/VipContext';
import { activePlan } from '../../lib/social';
import { PLANS, formatPlanPrice } from '../../lib/plans';
import { A, C } from './theme';

/** "Passez en Premium pour plus de vidéos" (members) or "Abonnez-vous" (no plan). Nothing for Premium. */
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
        <TouchableOpacity activeOpacity={0.9} onPress={() => openPayment(toPremium ? 'premium' : 'standard')} style={styles.wrap}>
            <LinearGradient colors={[C.accentAlt, C.indigo]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.upsell}>
                <View style={styles.icon}>
                    <Feather name={toPremium ? 'zap' : 'unlock'} size={18} color={C.mediaGold} />
                </View>
                <View style={{ flex: 1 }}>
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
                </View>
                <Feather name="chevron-right" size={20} color={C.onAccent} />
            </LinearGradient>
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
    wrap: {
        marginHorizontal: 12,
        marginVertical: 10,
    },
    upsell: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 12,
        padding: 12,
        borderRadius: 14,
        borderWidth: 1,
        borderColor: A('gold', 35),
    },
    icon: {
        width: 36,
        height: 36,
        borderRadius: 11,
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: 'rgba(0, 0, 0, 0.22)',
    },
    title: {
        color: C.onAccent,
        fontSize: 14,
        fontWeight: '800',
    },
    sub: {
        color: 'rgba(255, 255, 255, 0.82)',
        fontSize: 12,
        fontWeight: '600',
        marginTop: 2,
    },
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
