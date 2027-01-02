import React, { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Modal, Platform, Pressable, ScrollView, StyleSheet, Text, TouchableOpacity, View, useWindowDimensions } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { Feather } from '@expo/vector-icons';
import { supabase } from '../lib/supabase';
import { colors } from './admin/theme';

interface RecentPayment {
    orderId: string;
    paidAt: string;
    expiresAt: string | null;
    active: boolean;
    plan?: 'standard' | 'premium';
    amountXof?: number;
    username?: string | null;
    email?: string | null;
}

interface CustomRequest {
    id: string;
    name: string;
    contact: string;
    message: string;
    handled: boolean;
    createdAt: string;
}

interface VipStats {
    priceXof: number;
    premiumPriceXof?: number;
    activePremium?: number;
    openRequests?: number;
    activeSubscribers: number;
    activePaid: number;
    activeCodes: number;
    paidTotal: number;
    paidThisMonth: number;
    paidLast7Days: number;
    revenueTotalXof: number;
    revenueThisMonthXof: number;
    codesUnused: number;
    codesUsed: number;
    /** Registered users (supabase/social.sql). */
    members?: number;
    recentPayments: RecentPayment[];
}

interface AdminDashboardProps {
    language: 'fr' | 'en';
    /** Shows sample figures instead of calling Supabase (local demo only). */
    demo?: boolean;
}

const DAY = 24 * 60 * 60 * 1000;
/** Latest payments shown in the right-hand section. */
const RECENT_ROWS = 3;

const demoStats = (): VipStats => {
    const now = Date.now();
    const payments = [0.2, 0.9, 1.5, 2.4, 3.1, 5.6, 8.2, 12.5, 21, 33].map((daysAgo, index) => {
        const paidAt = now - daysAgo * DAY;
        const expiresAt = paidAt + 30 * DAY;
        const premium = index % 3 === 1;
        return {
            orderId: `${premium ? 'PREM' : 'PASS'}-DEMO-${index}`,
            paidAt: new Date(paidAt).toISOString(),
            expiresAt: new Date(expiresAt).toISOString(),
            active: expiresAt > now,
            plan: premium ? 'premium' as const : 'standard' as const,
            amountXof: premium ? 50000 : 30000,
            username: ['awa.k', 'kofi_228', 'yao.officiel', 'mariam.d', 'sena.b'][index % 5],
        };
    });
    return {
        priceXof: 30000,
        premiumPriceXof: 50000,
        activePremium: 4,
        openRequests: 2,
        activeSubscribers: 12,
        activePaid: 12,
        activeCodes: 0,
        members: 48,
        paidTotal: 14,
        paidThisMonth: 8,
        paidLast7Days: 6,
        revenueTotalXof: 10 * 30000 + 4 * 50000,
        revenueThisMonthXof: 5 * 30000 + 3 * 50000,
        codesUnused: 0,
        codesUsed: 0,
        recentPayments: payments,
    };
};

/** Same rate as the payment screen: the 30,000 FCFA pass is shown as about $49.18. */
const XOF_PER_USD = 610;

/** Amounts are stored in FCFA; English shows them in USD, French in FCFA. `short` uses compact notation (244 k). */
const formatMoney = (amountXof: number, language: 'fr' | 'en', short = false) => {
    if (language === 'en') {
        return new Intl.NumberFormat('en-US', {
            style: 'currency',
            currency: 'USD',
            notation: short ? 'compact' : 'standard',
            minimumFractionDigits: 0,
            maximumFractionDigits: short ? 1 : 2,
        }).format(amountXof / XOF_PER_USD);
    }
    const value = new Intl.NumberFormat('fr-FR', {
        notation: short ? 'compact' : 'standard',
        maximumFractionDigits: 1,
    }).format(amountXof);
    return `${value} FCFA`;
};

const formatDay = (value: string | null, language: 'fr' | 'en') =>
    value
        ? new Date(value).toLocaleDateString(language === 'en' ? 'en-GB' : 'fr-FR', { day: '2-digit', month: 'short' })
        : '—';

const formatTime = (value: string, language: 'fr' | 'en') =>
    new Date(value).toLocaleTimeString(language === 'en' ? 'en-GB' : 'fr-FR', { hour: '2-digit', minute: '2-digit' });

type IconName = React.ComponentProps<typeof Feather>['name'];

const demoRequests = (): CustomRequest[] => [
    { id: 'demo-1', name: 'Awa', contact: '+228 90 00 00 00', message: 'Je voudrais une vidéo personnalisée pour un anniversaire.', handled: false, createdAt: new Date(Date.now() - 2 * 3600000).toISOString() },
    { id: 'demo-2', name: 'Kofi', contact: 'kofi@example.com', message: 'Est-ce possible d’avoir un appel vidéo privé ?', handled: false, createdAt: new Date(Date.now() - 26 * 3600000).toISOString() },
];

/** Sizes for the always-landscape layout: the two sections stay side by side and shrink on small screens. */
const sizing = (width: number) => {
    if (width < 480) return { pad: 8, gap: 6, hero: 24, value: 14, label: 8, text: 10, title: 13, icon: 10, short: true };
    if (width < 820) return { pad: 12, gap: 9, hero: 38, value: 18, label: 9.5, text: 12, title: 16, icon: 12, short: true };
    return { pad: 18, gap: 12, hero: 60, value: 24, label: 11, text: 13.5, title: 20, icon: 14, short: false };
};

export const AdminDashboard: React.FC<AdminDashboardProps> = ({ language, demo = false }) => {
    const t = (fr: string, en: string) => (language === 'en' ? en : fr);
    const [stats, setStats] = useState<VipStats | null>(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);
    const [updatedAt, setUpdatedAt] = useState<Date | null>(null);
    const { width } = useWindowDimensions();
    const sz = sizing(width);
    // The right-hand panel's own width decides how dense it gets.
    const [panelWidth, setPanelWidth] = useState(400);
    const narrow = panelWidth < 420;
    const tiny = panelWidth < 260;
    const [showAll, setShowAll] = useState(false);
    const [selected, setSelected] = useState<RecentPayment | null>(null);
    const [requestsOpen, setRequestsOpen] = useState(false);
    const [requests, setRequests] = useState<CustomRequest[] | null>(null);
    const [requestsError, setRequestsError] = useState<string | null>(null);

    const amountOf = (payment: RecentPayment) =>
        payment.amountXof ?? (payment.plan === 'premium' ? stats?.premiumPriceXof ?? 50000 : stats?.priceXof ?? 30000);

    const openRequests = async () => {
        setRequestsOpen(true);
        setRequestsError(null);
        if (demo) {
            setRequests((current) => current ?? demoRequests());
            return;
        }
        const { data, error: rpcError } = await supabase.rpc('vip_admin_custom_requests');
        if (rpcError) {
            setRequestsError(rpcError.code === 'PGRST202'
                ? t('Les demandes ne sont pas encore installées : exécute supabase/plans.sql.', 'Requests are not installed yet: run supabase/plans.sql.')
                : rpcError.message);
            setRequests([]);
        } else {
            setRequests((data as CustomRequest[]) ?? []);
        }
    };

    const toggleHandled = async (request: CustomRequest) => {
        const next = !request.handled;
        setRequests((list) => list?.map((item) => item.id === request.id ? { ...item, handled: next } : item) ?? null);
        setStats((current) => current ? { ...current, openRequests: Math.max(0, (current.openRequests ?? 0) + (next ? -1 : 1)) } : current);
        if (demo) return;
        const { error: rpcError } = await supabase.rpc('vip_admin_set_request_handled', { p_id: request.id, p_handled: next });
        if (rpcError) {
            setRequestsError(rpcError.message);
            setRequests((list) => list?.map((item) => item.id === request.id ? { ...item, handled: !next } : item) ?? null);
        }
    };

    const load = useCallback(async () => {
        setLoading(true);
        setError(null);
        if (demo) {
            setStats(demoStats());
        } else {
            const { data, error: rpcError } = await supabase.rpc('vip_admin_stats');
            if (rpcError) {
                setError(rpcError.code === 'PGRST202'
                    ? t('Le tableau de bord n’est pas encore installé : exécute supabase/social.sql.', 'The dashboard is not installed yet: run supabase/social.sql.')
                    : rpcError.message);
            } else {
                setStats(data as VipStats);
            }
        }
        setUpdatedAt(new Date());
        setLoading(false);
    }, [language, demo]);

    useEffect(() => {
        void load();
    }, [load]);

    const tiles: Array<{ icon: IconName; label: string; short?: string; value: string; detail: string; accent: string }> = stats ? [
        {
            icon: 'users',
            label: t('Abonnés', 'Active'),
            value: String(stats.activeSubscribers),
            detail: stats.members !== undefined
                ? t(`${stats.activePremium ?? 0} premium · ${stats.members} inscrits`, `${stats.activePremium ?? 0} premium · ${stats.members} members`)
                : t(`${stats.activePremium ?? 0} premium · ${stats.activeCodes} code`, `${stats.activePremium ?? 0} premium · ${stats.activeCodes} code`),
            accent: colors.link,
        },
        {
            icon: 'trending-up',
            label: t('Ce mois', 'This month'),
            short: t('Mois', 'Month'),
            // In French the FCFA unit moves to the detail line so the compact amount fits.
            value: language === 'en'
                ? formatMoney(stats.revenueThisMonthXof, language, true)
                : new Intl.NumberFormat('fr-FR', { notation: 'compact', maximumFractionDigits: 1 }).format(stats.revenueThisMonthXof),
            detail: t(`FCFA · ${stats.paidThisMonth} paiement(s)`, `${stats.paidThisMonth} payment(s)`),
            accent: colors.success,
        },
        {
            icon: 'zap',
            label: t('7 jours', '7 days'),
            value: `+${stats.paidLast7Days}`,
            detail: t('nouveaux', 'new'),
            accent: colors.statBlue,
        },
    ] : [];

    const recent = stats ? stats.recentPayments.slice(0, RECENT_ROWS) : [];

    const panel = [styles.panel, { padding: sz.pad, gap: sz.gap }];
    const panelTitle = [styles.panelTitle, { fontSize: sz.text + 1 }];

    return (
        <View style={[styles.section, { padding: sz.pad, gap: sz.gap }]}>
            <View style={styles.titleRow}>
                <View style={styles.titleLine}>
                    <Text style={[styles.title, { fontSize: sz.title }]}>{t('Tableau de bord', 'Dashboard')}</Text>
                    {demo && <Text style={[styles.demoBadge, { fontSize: sz.label }]}>{t('DÉMO', 'DEMO')}</Text>}
                </View>
                <TouchableOpacity
                    style={[styles.refresh, { height: sz.title + 14, paddingHorizontal: sz.pad }]}
                    onPress={load}
                    disabled={loading}
                    accessibilityLabel={t('Actualiser', 'Refresh')}
                >
                    {loading
                        ? <ActivityIndicator size="small" color={colors.text} />
                        : <Feather name="refresh-cw" size={sz.icon} color={colors.text} />}
                    {updatedAt && <Text style={[styles.refreshText, { fontSize: sz.label + 1 }]}>{formatTime(updatedAt.toISOString(), language)}</Text>}
                </TouchableOpacity>
            </View>

            {error && <Text accessibilityRole="alert" style={[styles.error, { fontSize: sz.text }]}>{error}</Text>}

            {stats && (
                <View style={[styles.landscape, { gap: sz.gap }]}>
                    {/* Section 1 : grande carte « total reçu » */}
                    <View style={[styles.hero, { padding: sz.pad * 1.6 }]}>
                        <LinearGradient
                            colors={[colors.heroFrom, colors.heroMid, colors.heroTo]}
                            start={{ x: 0, y: 0 }}
                            end={{ x: 1, y: 1 }}
                            style={StyleSheet.absoluteFill}
                        />
                        <Text style={[styles.heroLabel, { fontSize: sz.label + 1 }]}>{t('TOTAL REÇU', 'TOTAL RECEIVED')}</Text>
                        <View style={styles.heroBottom}>
                            <Text style={[styles.heroValue, { fontSize: sz.hero, lineHeight: sz.hero * 1.1 }]} numberOfLines={1} adjustsFontSizeToFit>
                                {formatMoney(stats.revenueTotalXof, language, sz.short)}
                            </Text>
                            <Text style={[styles.heroSub, { fontSize: sz.text + 1 }]} numberOfLines={1}>
                                {width < 480
                                    ? t(`${stats.paidTotal} pass payés`, `${stats.paidTotal} paid passes`)
                                    : t(`${stats.paidTotal} pass payés · ${stats.activeSubscribers} abonnés actifs`, `${stats.paidTotal} paid passes · ${stats.activeSubscribers} active`)}
                            </Text>
                        </View>
                    </View>

                    {/* Section 2 : derniers paiements */}
                    <View style={[panel, styles.panelPayments]} onLayout={(event) => setPanelWidth(event.nativeEvent.layout.width)}>
                        {narrow ? (
                            <View style={styles.statList}>
                                {tiles.map((tile, index) => (
                                    <View key={tile.label} style={[styles.statRow, { paddingVertical: sz.gap * 0.6 }, index > 0 && styles.payRowBorder]}>
                                        <Feather name={tile.icon} size={sz.icon} color={tile.accent} />
                                        <Text style={[styles.statLabel, { fontSize: sz.text }]} numberOfLines={2}>{tile.short ?? tile.label}</Text>
                                        <Text style={[styles.statValue, { fontSize: sz.text + 2, color: tile.accent }]} numberOfLines={1}>
                                            {tile.value}{language === 'fr' && tile.icon === 'trending-up' ? ' FCFA' : ''}
                                        </Text>
                                    </View>
                                ))}
                            </View>
                        ) : (
                        <View style={[styles.chips, { gap: sz.gap * 0.7 }]}>
                            {tiles.map((tile) => (
                                <View key={tile.label} style={[styles.tile, { padding: sz.pad * 0.75, borderLeftColor: tile.accent }]}>
                                    <View style={styles.tileHead}>
                                        <Feather name={tile.icon} size={sz.icon} color={tile.accent} />
                                        <Text style={[styles.tileLabel, { fontSize: sz.label }]} numberOfLines={1}>{tile.label}</Text>
                                    </View>
                                    <Text style={[styles.tileValue, { fontSize: sz.value }]} numberOfLines={1} adjustsFontSizeToFit>
                                        {tile.value}
                                    </Text>
                                    <Text style={[styles.tileDetail, { fontSize: sz.label }]} numberOfLines={1}>{tile.detail}</Text>
                                </View>
                            ))}
                        </View>
                        )}
                        <View style={styles.codesHead}>
                            <Text style={panelTitle} numberOfLines={1}>{t('Derniers paiements', 'Latest payments')}</Text>
                            {!narrow && (
                                <Text style={[styles.unitPrice, { fontSize: sz.label }]} numberOfLines={1}>
                                    {formatMoney(stats.priceXof, language)} · {formatMoney(stats.premiumPriceXof ?? 50000, language)}
                                </Text>
                            )}
                        </View>
                        {recent.length === 0 ? (
                            <Text style={[styles.empty, { fontSize: sz.text }]}>{t('Aucun paiement pour l’instant.', 'No payments yet.')}</Text>
                        ) : (
                            <View>
                                {recent.map((payment, index) => (
                                    <Pressable
                                        key={payment.orderId}
                                        onPress={() => setSelected(payment)}
                                        accessibilityRole="button"
                                        accessibilityLabel={t('Voir le détail du paiement', 'View payment details')}
                                        style={({ hovered, pressed }: { hovered?: boolean; pressed: boolean }) => [
                                            styles.payRow,
                                            { paddingVertical: sz.gap * 0.9, gap: sz.gap },
                                            index > 0 && styles.payRowBorder,
                                            (hovered || pressed) && styles.payRowHover,
                                        ]}
                                    >
                                        <View style={[styles.dot, { backgroundColor: payment.active ? colors.success : colors.faint }]} />
                                        <View style={styles.payMain}>
                                            <Text style={[styles.payDate, { fontSize: sz.text }]} numberOfLines={1}>
                                                {formatDay(payment.paidAt, language)}
                                                {!tiny && <Text style={styles.payTime}> {formatTime(payment.paidAt, language)}</Text>}
                                            </Text>
                                            <Text style={[styles.payExpiry, { fontSize: sz.label }]} numberOfLines={1}>
                                                {payment.active
                                                    ? `${narrow ? '→' : t('jusqu’au', 'until')} ${formatDay(payment.expiresAt, language)}`
                                                    : t('Expiré', 'Expired')}
                                            </Text>
                                        </View>
                                        <View style={styles.payRight}>
                                            <Text style={[styles.payAmount, { fontSize: sz.text }]} numberOfLines={1}>
                                                {formatMoney(amountOf(payment), language, sz.short || narrow)}
                                            </Text>
                                            {payment.plan === 'premium' && (
                                                <Text style={[styles.premiumTag, { fontSize: sz.label - 1 }]}>PREMIUM</Text>
                                            )}
                                        </View>
                                        <Feather name="chevron-right" size={sz.icon} color={colors.faint} />
                                    </Pressable>
                                ))}
                                {stats.recentPayments.length > RECENT_ROWS && (
                                    <TouchableOpacity style={[styles.moreButton, { paddingVertical: sz.gap * 0.7 }]} onPress={() => setShowAll(true)}>
                                        <Text style={[styles.moreText, { fontSize: sz.text }]}>
                                            {t(`Voir tout (${stats.recentPayments.length})`, `View all (${stats.recentPayments.length})`)}
                                        </Text>
                                        <Feather name="arrow-right" size={sz.icon} color={colors.link} />
                                    </TouchableOpacity>
                                )}
                            </View>
                        )}
                    </View>
                </View>
            )}

            {stats && (
                <TouchableOpacity
                    style={[styles.requestsBar, { padding: sz.pad, gap: sz.gap }]}
                    onPress={() => { void openRequests(); }}
                    activeOpacity={0.85}
                >
                    <Feather name="message-circle" size={sz.icon + 2} color={colors.goldSoft} />
                    <Text style={[styles.requestsText, { fontSize: sz.text + 1 }]} numberOfLines={1}>
                        {t('Demandes sur mesure', 'Custom requests')}
                    </Text>
                    {(stats.openRequests ?? 0) > 0 && (
                        <View style={styles.requestsBadge}>
                            <Text style={[styles.requestsBadgeText, { fontSize: sz.label }]}>
                                {t(`${stats.openRequests} nouvelle(s)`, `${stats.openRequests} new`)}
                            </Text>
                        </View>
                    )}
                    <Feather name="chevron-right" size={sz.icon + 2} color={colors.muted} />
                </TouchableOpacity>
            )}

            {/* Pop-up : demandes sur mesure */}
            <Modal visible={requestsOpen} transparent animationType="fade" onRequestClose={() => setRequestsOpen(false)}>
                <Pressable style={styles.backdrop} onPress={() => setRequestsOpen(false)}>
                    <Pressable style={[styles.sheet, styles.sheetWide]} onPress={() => undefined}>
                        <View style={styles.sheetHead}>
                            <Text style={styles.sheetTitle}>{t('Demandes sur mesure', 'Custom requests')}</Text>
                            <TouchableOpacity onPress={() => setRequestsOpen(false)} accessibilityLabel={t('Fermer', 'Close')} style={styles.close}>
                                <Feather name="x" size={18} color={colors.text} />
                            </TouchableOpacity>
                        </View>
                        {requestsError && <Text style={[styles.error, { fontSize: 13 }]}>{requestsError}</Text>}
                        {requests === null ? (
                            <ActivityIndicator color={colors.link} />
                        ) : requests.length === 0 ? (
                            <Text style={[styles.empty, { fontSize: 13 }]}>{t('Aucune demande pour l’instant.', 'No requests yet.')}</Text>
                        ) : (
                            <ScrollView style={styles.sheetList}>
                                {requests.map((request, index) => (
                                    <View key={request.id} style={[styles.requestRow, index > 0 && styles.payRowBorder, request.handled && { opacity: 0.55 }]}>
                                        <View style={styles.requestHead}>
                                            <Text style={styles.requestName} selectable>{request.name}</Text>
                                            <Text style={styles.payTime}>{formatDay(request.createdAt, language)} {formatTime(request.createdAt, language)}</Text>
                                        </View>
                                        <Text style={styles.requestContact} selectable>{request.contact}</Text>
                                        <Text style={styles.requestMessage} selectable>{request.message}</Text>
                                        <TouchableOpacity style={styles.handledButton} onPress={() => { void toggleHandled(request); }}>
                                            <Feather name={request.handled ? 'rotate-ccw' : 'check'} size={13} color="#ffffff" />
                                            <Text style={styles.handledText}>
                                                {request.handled ? t('Remettre en attente', 'Mark as open') : t('Marquer comme traitée', 'Mark as handled')}
                                            </Text>
                                        </TouchableOpacity>
                                    </View>
                                ))}
                            </ScrollView>
                        )}
                    </Pressable>
                </Pressable>
            </Modal>

            {/* Pop-up : tous les derniers paiements */}
            <Modal visible={showAll && !!stats} transparent animationType="fade" onRequestClose={() => setShowAll(false)}>
                <Pressable style={styles.backdrop} onPress={() => setShowAll(false)}>
                    <Pressable style={[styles.sheet, styles.sheetWide]} onPress={() => undefined}>
                        <View style={styles.sheetHead}>
                            <Text style={styles.sheetTitle}>{t('Derniers paiements', 'Latest payments')}</Text>
                            <TouchableOpacity onPress={() => setShowAll(false)} accessibilityLabel={t('Fermer', 'Close')} style={styles.close}>
                                <Feather name="x" size={18} color={colors.text} />
                            </TouchableOpacity>
                        </View>
                        <ScrollView style={styles.sheetList}>
                            {stats?.recentPayments.map((payment, index) => (
                                <Pressable
                                    key={payment.orderId}
                                    onPress={() => setSelected(payment)}
                                    style={({ hovered, pressed }: { hovered?: boolean; pressed: boolean }) => [
                                        styles.payRow,
                                        styles.sheetRow,
                                        index > 0 && styles.payRowBorder,
                                        (hovered || pressed) && styles.payRowHover,
                                    ]}
                                >
                                    <View style={[styles.dot, { backgroundColor: payment.active ? colors.success : colors.faint }]} />
                                    <View style={styles.payMain}>
                                        <Text style={[styles.payDate, { fontSize: 14 }]}>
                                            {formatDay(payment.paidAt, language)}
                                            <Text style={styles.payTime}> {formatTime(payment.paidAt, language)}</Text>
                                        </Text>
                                        <Text style={[styles.payExpiry, { fontSize: 12 }]}>
                                            {payment.active
                                                ? `${t('Accès jusqu’au', 'Access until')} ${formatDay(payment.expiresAt, language)}`
                                                : t('Expiré', 'Expired')}
                                        </Text>
                                    </View>
                                    <View style={styles.payRight}>
                                        <Text style={[styles.payAmount, { fontSize: 14 }]}>{formatMoney(amountOf(payment), language)}</Text>
                                        {payment.plan === 'premium' && <Text style={[styles.premiumTag, { fontSize: 9 }]}>PREMIUM</Text>}
                                    </View>
                                    <Feather name="chevron-right" size={14} color={colors.faint} />
                                </Pressable>
                            ))}
                        </ScrollView>
                        <Text style={styles.sheetNote}>
                            {t('Les 10 paiements les plus récents.', 'The 10 most recent payments.')}
                        </Text>
                    </Pressable>
                </Pressable>
            </Modal>

            {/* Pop-up : détail d’un paiement */}
            <Modal visible={!!selected && !!stats} transparent animationType="fade" onRequestClose={() => setSelected(null)}>
                <Pressable style={styles.backdrop} onPress={() => setSelected(null)}>
                    <Pressable style={styles.sheet} onPress={() => undefined}>
                        {selected && stats && (() => {
                            const daysLeft = selected.expiresAt
                                ? Math.ceil((new Date(selected.expiresAt).getTime() - Date.now()) / DAY)
                                : 0;
                            const lines: Array<[string, string]> = [
                                [t('Montant', 'Amount'), language === 'en'
                                    ? `${formatMoney(amountOf(selected), 'en')} (${formatMoney(amountOf(selected), 'fr')})`
                                    : formatMoney(amountOf(selected), 'fr')],
                                [t('Payé le', 'Paid on'), `${new Date(selected.paidAt).toLocaleDateString(language === 'en' ? 'en-GB' : 'fr-FR', { day: '2-digit', month: 'long', year: 'numeric' })} · ${formatTime(selected.paidAt, language)}`],
                                [t('Accès jusqu’au', 'Access until'), selected.expiresAt
                                    ? new Date(selected.expiresAt).toLocaleDateString(language === 'en' ? 'en-GB' : 'fr-FR', { day: '2-digit', month: 'long', year: 'numeric' })
                                    : '—'],
                                [t('Formule', 'Plan'), selected.plan === 'premium'
                                    ? t('Premium · 30 jours', 'Premium · 30 days')
                                    : t('Standard · 30 jours', 'Standard · 30 days')],
                                ...(selected.username || selected.email
                                    ? [[t('Membre', 'Member'), selected.username ?? selected.email ?? ''] as [string, string]]
                                    : []),
                                [t('Référence', 'Reference'), selected.orderId],
                            ];
                            return (
                                <>
                                    <View style={styles.sheetHead}>
                                        <Text style={styles.sheetTitle}>{t('Détail du paiement', 'Payment details')}</Text>
                                        <TouchableOpacity onPress={() => setSelected(null)} accessibilityLabel={t('Fermer', 'Close')} style={styles.close}>
                                            <Feather name="x" size={18} color={colors.text} />
                                        </TouchableOpacity>
                                    </View>
                                    <View style={[styles.statusPill, selected.active ? styles.statusActive : styles.statusExpired]}>
                                        <View style={[styles.dot, { backgroundColor: selected.active ? colors.success : colors.muted }]} />
                                        <Text style={[styles.statusText, { color: selected.active ? colors.success : colors.slate }]}>
                                            {selected.active
                                                ? t(`Actif · ${daysLeft} jour(s) restant(s)`, `Active · ${daysLeft} day(s) left`)
                                                : t('Expiré', 'Expired')}
                                        </Text>
                                    </View>
                                    {lines.map(([label, value]) => (
                                        <View key={label} style={styles.detailRow}>
                                            <Text style={styles.detailLabel}>{label}</Text>
                                            <Text style={styles.detailValue} selectable>{value}</Text>
                                        </View>
                                    ))}
                                </>
                            );
                        })()}
                    </Pressable>
                </Pressable>
            </Modal>
        </View>
    );
};

const styles = StyleSheet.create({
    section: {
        borderRadius: 16,
        borderWidth: 1,
        borderColor: colors.dashBorder,
        backgroundColor: colors.surface,
    },
    titleRow: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        gap: 8,
    },
    titleLine: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 8,
        flexShrink: 1,
    },
    title: {
        color: colors.text,
        fontWeight: '800',
    },
    demoBadge: {
        color: '#07090f',
        backgroundColor: '#fbbf24',
        fontWeight: '800',
        paddingHorizontal: 6,
        paddingVertical: 2,
        borderRadius: 5,
        overflow: 'hidden',
    },
    refresh: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
        borderRadius: 9,
        backgroundColor: colors.close,
        borderWidth: 1,
        borderColor: colors.refreshBorder,
    },
    refreshText: {
        color: colors.text,
        fontWeight: '600',
        fontVariant: ['tabular-nums'],
    },
    error: {
        color: colors.errorText,
        backgroundColor: colors.dashErrorBg,
        padding: 10,
        borderRadius: 8,
    },
    // Two sections side by side at every screen width.
    landscape: {
        flexDirection: 'row',
        alignItems: 'stretch',
    },
    panel: {
        minWidth: 0,
        borderRadius: 12,
        backgroundColor: colors.surface2,
        borderWidth: 1,
        borderColor: colors.panelBorder,
    },
    hero: {
        flex: 1.15,
        minWidth: 0,
        minHeight: 150,
        borderRadius: 14,
        overflow: 'hidden',
        justifyContent: 'space-between',
        borderWidth: 1,
        borderColor: colors.heroBorder,
        backgroundColor: colors.bg,
    },
    heroLabel: {
        color: colors.heroLabel,
        fontWeight: '700',
        letterSpacing: 2.5,
        fontFamily: Platform.select({ web: 'ui-monospace, SFMono-Regular, Menlo, Consolas, monospace', default: undefined }),
    },
    heroBottom: {
        gap: 4,
    },
    heroValue: {
        color: colors.heroValue,
        fontWeight: '900',
        letterSpacing: -1,
        fontVariant: ['tabular-nums'],
    },
    heroSub: {
        color: colors.heroSub,
        fontWeight: '600',
        fontFamily: Platform.select({ web: 'ui-monospace, SFMono-Regular, Menlo, Consolas, monospace', default: undefined }),
    },
    chips: {
        flexDirection: 'row',
    },
    statList: {
        borderRadius: 9,
        backgroundColor: colors.surface,
        paddingHorizontal: 10,
    },
    statRow: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 7,
    },
    statLabel: {
        flex: 1,
        minWidth: 0,
        color: colors.soft,
        fontWeight: '600',
    },
    statValue: {
        flexShrink: 0,
        fontWeight: '800',
        fontVariant: ['tabular-nums'],
    },
    panelPayments: {
        flex: 1,
    },
    panelTitle: {
        color: colors.text,
        fontWeight: '800',
    },
    grid: {
        flexDirection: 'row',
        flexWrap: 'wrap',
    },
    tile: {
        flex: 1,
        minWidth: 0,
        gap: 3,
        borderRadius: 9,
        backgroundColor: colors.surface,
        borderLeftWidth: 3,
    },
    tileHead: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 5,
    },
    tileLabel: {
        flexShrink: 1,
        color: colors.soft,
        fontWeight: '700',
        textTransform: 'uppercase',
        letterSpacing: 0.3,
    },
    tileValue: {
        color: colors.text,
        fontWeight: '800',
        fontVariant: ['tabular-nums'],
    },
    tileDetail: {
        color: colors.slate,
    },
    codesHead: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        gap: 6,
    },
    unitPrice: {
        flexShrink: 1,
        color: colors.slate,
        fontWeight: '600',
    },
    empty: {
        color: colors.slate,
    },
    payRow: {
        flexDirection: 'row',
        alignItems: 'center',
    },
    payRowHover: {
        backgroundColor: colors.rowHover,
    },
    moreButton: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 6,
        borderTopWidth: 1,
        borderTopColor: colors.separator,
    },
    moreText: {
        color: colors.link,
        fontWeight: '700',
    },
    backdrop: {
        flex: 1,
        backgroundColor: 'rgba(2, 4, 10, 0.72)',
        alignItems: 'center',
        justifyContent: 'center',
        padding: 16,
    },
    sheet: {
        width: '100%',
        maxWidth: 420,
        maxHeight: '90%',
        gap: 12,
        padding: 20,
        borderRadius: 16,
        backgroundColor: colors.modal,
        borderWidth: 1,
        borderColor: colors.dashBorder,
    },
    sheetWide: {
        maxWidth: 560,
    },
    sheetHead: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: 12,
    },
    sheetTitle: {
        color: colors.text,
        fontSize: 18,
        fontWeight: '800',
    },
    close: {
        width: 32,
        height: 32,
        borderRadius: 16,
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: colors.close,
    },
    sheetList: {
        flexGrow: 0,
    },
    sheetRow: {
        gap: 12,
        paddingVertical: 12,
        paddingHorizontal: 6,
        borderRadius: 8,
    },
    sheetNote: {
        color: colors.muted,
        fontSize: 12,
    },
    statusPill: {
        flexDirection: 'row',
        alignItems: 'center',
        alignSelf: 'flex-start',
        gap: 7,
        paddingHorizontal: 12,
        paddingVertical: 6,
        borderRadius: 999,
    },
    statusActive: {
        backgroundColor: colors.activeBg,
    },
    statusExpired: {
        backgroundColor: colors.idleBg,
    },
    statusText: {
        fontSize: 13,
        fontWeight: '800',
    },
    detailRow: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        gap: 16,
        paddingVertical: 10,
        borderTopWidth: 1,
        borderTopColor: colors.separator,
    },
    detailLabel: {
        color: colors.muted,
        fontSize: 13,
    },
    detailValue: {
        flexShrink: 1,
        textAlign: 'right',
        color: colors.text,
        fontSize: 14,
        fontWeight: '700',
        fontVariant: ['tabular-nums'],
    },
    payRowBorder: {
        borderTopWidth: 1,
        borderTopColor: colors.separator,
    },
    dot: {
        width: 7,
        height: 7,
        borderRadius: 4,
    },
    payMain: {
        flex: 1,
        minWidth: 0,
    },
    payDate: {
        color: colors.text,
        fontWeight: '700',
        fontVariant: ['tabular-nums'],
    },
    payTime: {
        color: colors.muted,
        fontWeight: '500',
    },
    payExpiry: {
        color: colors.slate,
    },
    payAmount: {
        color: colors.text,
        fontWeight: '700',
        fontVariant: ['tabular-nums'],
    },
    payRight: {
        alignItems: 'flex-end',
        gap: 2,
    },
    premiumTag: {
        color: colors.amber,
        fontWeight: '800',
        letterSpacing: 0.5,
    },
    requestsBar: {
        flexDirection: 'row',
        alignItems: 'center',
        borderRadius: 12,
        borderWidth: 1,
        borderColor: colors.requestsBorder,
        backgroundColor: colors.requestsBg,
    },
    requestsText: {
        flex: 1,
        color: colors.text,
        fontWeight: '700',
    },
    requestsBadge: {
        paddingHorizontal: 8,
        paddingVertical: 3,
        borderRadius: 999,
        backgroundColor: '#fde68a',
    },
    requestsBadgeText: {
        color: '#4c1d95',
        fontWeight: '800',
    },
    requestRow: {
        paddingVertical: 12,
        gap: 5,
    },
    requestHead: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        gap: 8,
    },
    requestName: {
        color: colors.text,
        fontSize: 14,
        fontWeight: '800',
    },
    requestContact: {
        color: colors.violetSoft,
        fontSize: 13,
        fontWeight: '600',
    },
    requestMessage: {
        color: colors.soft,
        fontSize: 13,
        lineHeight: 19,
    },
    handledButton: {
        alignSelf: 'flex-start',
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
        marginTop: 4,
        paddingHorizontal: 10,
        paddingVertical: 6,
        borderRadius: 8,
        backgroundColor: colors.action,
    },
    handledText: {
        color: '#ffffff',
        fontSize: 12,
        fontWeight: '700',
    },
});
