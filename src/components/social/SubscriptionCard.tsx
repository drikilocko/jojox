// Current plan, days left and renew / upgrade actions.
import React from 'react';
import { StyleSheet, TouchableOpacity, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { Feather, MaterialCommunityIcons } from '@expo/vector-icons';
import { LocalizedText as Text, useLanguage } from '../../context/LanguageContext';
import { useVip } from '../../context/VipContext';
import { activePlan, daysLeft } from '../../lib/social';
import { PLANS, formatPlanPrice } from '../../lib/plans';
import { A, C } from './theme';

export const SubscriptionCard: React.FC = () => {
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
            colors={plan === 'premium' ? [A('goldDeep', 22), A('deep', 90)] : [A('accent', 25), A('panel', 92)]}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            style={[styles.subCard, plan === 'premium' && { borderColor: A('gold', 45) }]}
        >
            <View style={styles.subHead}>
                <View style={[styles.subIcon, plan === 'premium' && { backgroundColor: A('gold', 18) }]}>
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
                            <LinearGradient colors={[C.goldDeep, C.goldEnd]} style={styles.subPrimary}>
                                <Text style={[styles.subPrimaryText, { color: C.onGold }]}>Premium · {formatPlanPrice(PLANS.premium, language)}</Text>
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
                                <LinearGradient colors={[C.goldDeep, C.goldEnd]} style={styles.subPrimary}>
                                    <Feather name="zap" size={14} color={C.onGold} />
                                    <Text style={[styles.subPrimaryText, { color: C.onGold }]}>{en ? 'Go Premium' : 'Passer en Premium'}</Text>
                                </LinearGradient>
                            </TouchableOpacity>
                        )}
                    </>
                )}
            </View>
        </LinearGradient>
    );
};

const styles = StyleSheet.create({
    flex: { flex: 1 },
    subCard: { borderRadius: 16, padding: 14, gap: 10, borderWidth: 1, borderColor: A('violet', 35) },
    subHead: { flexDirection: 'row', alignItems: 'center', gap: 12 },
    subIcon: {
        width: 40, height: 40, borderRadius: 12, alignItems: 'center', justifyContent: 'center',
        backgroundColor: A('accent', 20),
    },
    subLabel: { color: C.violet, fontSize: 11, fontWeight: '800', letterSpacing: 1 },
    subTitle: { color: C.text, fontSize: 17, fontWeight: '800' },
    daysPill: {
        alignItems: 'center', paddingHorizontal: 10, paddingVertical: 5, borderRadius: 12,
        backgroundColor: A('success', 14), borderWidth: 1, borderColor: A('success', 40),
    },
    daysPillWarn: { backgroundColor: A('danger', 14), borderColor: A('danger', 45) },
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
        paddingHorizontal: 10, borderRadius: 10, backgroundColor: A('ink', 10),
    },
    subSecondaryText: { color: C.text, fontSize: 13, fontWeight: '700' },
});
