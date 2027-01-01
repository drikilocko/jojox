import React, { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, StyleSheet, Text, TextInput, View } from 'react-native';
import { Feather } from '@expo/vector-icons';
import type { AdminApi, AdminMember } from '../../lib/adminSocial';
import { errorText } from '../../lib/adminSocial';
import { Avatar, Button, Lang, Pill, Translate, colors, confirmAction, formatDate, planLabel, styles as ui } from './ui';

interface Props {
    api: AdminApi;
    language: Lang;
    t: Translate;
}

/** Registered members: search, plan and expiry, block / unblock. */
export const MembersTab: React.FC<Props> = ({ api, language, t }) => {
    const [search, setSearch] = useState('');
    const [members, setMembers] = useState<AdminMember[] | null>(null);
    const [error, setError] = useState<string | null>(null);
    const [pending, setPending] = useState<string | null>(null);
    const request = useRef(0);

    useEffect(() => {
        const id = ++request.current;
        const timer = setTimeout(() => {
            api.members(search)
                .then((rows) => { if (request.current === id) { setMembers(rows); setError(null); } })
                .catch((loadError: unknown) => { if (request.current === id) { setMembers([]); setError(errorText(loadError)); } });
        }, search ? 300 : 0);
        return () => clearTimeout(timer);
    }, [api, search]);

    const toggleBlock = async (member: AdminMember) => {
        const next = !member.isBlocked;
        const name = member.username ?? member.email ?? '';
        if (next && !confirmAction(t(`Bloquer ${name} ? Il ne pourra plus aimer, commenter ni écrire.`, `Block ${name}? They will no longer be able to like, comment or message.`))) return;
        setPending(member.id);
        setError(null);
        try {
            await api.setBlocked(member.id, next);
            setMembers((list) => list?.map((item) => item.id === member.id ? { ...item, isBlocked: next } : item) ?? null);
        } catch (blockError: unknown) {
            setError(errorText(blockError));
        } finally {
            setPending(null);
        }
    };

    const active = members?.filter((member) => member.plan !== 'none').length ?? 0;

    return (
        <View style={{ gap: 12 }}>
            <View style={styles.search}>
                <Feather name="search" size={16} color={colors.muted} />
                <TextInput
                    style={styles.searchInput}
                    value={search}
                    onChangeText={setSearch}
                    placeholder={t('Rechercher un membre (nom, e-mail)', 'Search members (name, email)')}
                    placeholderTextColor={colors.faint}
                    autoCapitalize="none"
                    autoCorrect={false}
                />
            </View>
            {members && (
                <Text style={ui.muted}>
                    {t(`${members.length} membre(s) · ${active} abonné(s) actif(s)`, `${members.length} member(s) · ${active} active subscriber(s)`)}
                </Text>
            )}
            {error && <Text accessibilityRole="alert" style={ui.error}>{error}</Text>}
            {members === null ? <ActivityIndicator color={colors.gold} /> : members.length === 0 ? (
                <Text style={ui.muted}>{search ? t('Aucun membre trouvé.', 'No member found.') : t('Aucun membre inscrit pour l’instant.', 'No registered members yet.')}</Text>
            ) : members.map((member) => {
                const expired = member.plan === 'none' && member.expiresAt;
                return (
                    <View key={member.id} style={[styles.row, member.isBlocked && { opacity: 0.7 }]}>
                        <Avatar uri={member.avatarUrl} name={member.username ?? member.email} size={44} />
                        <View style={styles.info}>
                            <View style={ui.row}>
                                <Text style={styles.name} numberOfLines={1}>{member.username ?? t('sans nom', 'no username')}</Text>
                                {member.isBlocked && <Pill label={t('BLOQUÉ', 'BLOCKED')} color={colors.danger} small />}
                            </View>
                            <Text style={styles.email} numberOfLines={1}>{member.email ?? '—'}</Text>
                            <View style={styles.meta}>
                                <Pill
                                    label={planLabel(member.plan, t)}
                                    color={member.plan === 'premium' ? colors.premium : member.plan === 'standard' ? colors.members : colors.faint}
                                    small
                                />
                                <Text style={styles.metaText}>
                                    {member.plan !== 'none'
                                        ? t(`jusqu’au ${formatDate(member.expiresAt, language)}`, `until ${formatDate(member.expiresAt, language)}`)
                                        : expired
                                            ? t(`expiré le ${formatDate(member.expiresAt, language)}`, `expired ${formatDate(member.expiresAt, language)}`)
                                            : t(`inscrit le ${formatDate(member.createdAt, language)}`, `joined ${formatDate(member.createdAt, language)}`)}
                                </Text>
                            </View>
                        </View>
                        <Button
                            label={member.isBlocked ? t('Débloquer', 'Unblock') : t('Bloquer', 'Block')}
                            icon={member.isBlocked ? 'unlock' : 'slash'}
                            kind={member.isBlocked ? 'secondary' : 'danger'}
                            onPress={() => { void toggleBlock(member); }}
                            disabled={pending === member.id}
                        />
                    </View>
                );
            })}
        </View>
    );
};

const styles = StyleSheet.create({
    search: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 8,
        paddingHorizontal: 12,
        borderRadius: 12,
        backgroundColor: colors.surface2,
        borderWidth: 1,
        borderColor: colors.border,
    },
    searchInput: {
        flex: 1,
        minWidth: 0,
        color: colors.text,
        fontSize: 16,
        paddingVertical: 10,
    },
    row: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 12,
        padding: 12,
        borderRadius: 14,
        backgroundColor: colors.surface,
        borderWidth: 1,
        borderColor: colors.border,
    },
    info: {
        flex: 1,
        minWidth: 0,
        gap: 3,
    },
    name: {
        flexShrink: 1,
        color: colors.text,
        fontSize: 14,
        fontWeight: '800',
    },
    email: {
        color: colors.muted,
        fontSize: 12,
    },
    meta: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        alignItems: 'center',
        gap: 8,
        marginTop: 2,
    },
    metaText: {
        color: colors.soft,
        fontSize: 12,
    },
});
