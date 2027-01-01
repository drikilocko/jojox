import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, TextInput, TouchableOpacity, View, useWindowDimensions } from 'react-native';
import { Feather } from '@expo/vector-icons';
import type { AdminApi, ChatMessage, ChatThread } from '../../lib/adminSocial';
import { errorText } from '../../lib/adminSocial';
import { Avatar, Lang, Pill, Translate, colors, planLabel, styles as ui, timeAgo } from './ui';

interface Props {
    api: AdminApi;
    language: Lang;
    t: Translate;
    /** Called after each refresh with the total unread count. */
    onUnread: (count: number) => void;
}

const POLL_MS = 5000;

/** Inbox: conversations with members (last 24 h), polled every 5 s while open. */
export const MessagesTab: React.FC<Props> = ({ api, language, t, onUnread }) => {
    const { width } = useWindowDimensions();
    const split = width >= 820;
    const [threads, setThreads] = useState<ChatThread[] | null>(null);
    const [openId, setOpenId] = useState<string | null>(null);
    const [messages, setMessages] = useState<ChatMessage[] | null>(null);
    const [text, setText] = useState('');
    const [sending, setSending] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const scroller = useRef<ScrollView>(null);
    const openRef = useRef<string | null>(null);
    openRef.current = openId;

    const refresh = useCallback(async () => {
        try {
            const current = openRef.current;
            // Reading the open thread first marks it as read before the list is counted.
            if (current) {
                const rows = await api.chatMessages(current);
                if (openRef.current === current) setMessages(rows);
            }
            const list = await api.chatThreads();
            setThreads(list);
            onUnread(list.reduce((total, thread) => total + thread.unread, 0));
            setError(null);
        } catch (loadError: unknown) {
            setError(errorText(loadError));
            setThreads((list) => list ?? []);
        }
    }, [api, onUnread]);

    useEffect(() => {
        void refresh();
        const timer = setInterval(() => { void refresh(); }, POLL_MS);
        return () => clearInterval(timer);
    }, [refresh]);

    const open = (userId: string) => {
        setOpenId(userId);
        setMessages(null);
        setText('');
        openRef.current = userId;
        void refresh();
    };

    const send = async () => {
        if (!openId || !text.trim()) return;
        setSending(true);
        setError(null);
        try {
            const message = await api.chatSend(openId, text.trim());
            setMessages((list) => [...(list ?? []), message]);
            setText('');
            void refresh();
        } catch (sendError: unknown) {
            setError(errorText(sendError));
        } finally {
            setSending(false);
        }
    };

    const thread = threads?.find((item) => item.userId === openId) ?? null;

    const list = (
        <View style={[styles.list, split && styles.listSplit]}>
            {threads === null ? <ActivityIndicator color={colors.gold} /> : threads.length === 0 ? (
                <View style={styles.empty}>
                    <Feather name="message-circle" size={28} color={colors.goldSoft} />
                    <Text style={styles.emptyTitle}>{t('Aucun message', 'No messages')}</Text>
                    <Text style={[ui.muted, { textAlign: 'center' }]}>
                        {t('Les membres abonnés peuvent t’écrire. Les messages s’effacent après 24 h.', 'Subscribed members can message you. Messages are deleted after 24 h.')}
                    </Text>
                </View>
            ) : threads.map((item) => (
                <Pressable
                    key={item.userId}
                    onPress={() => open(item.userId)}
                    style={({ hovered, pressed }: { hovered?: boolean; pressed: boolean }) => [
                        styles.thread,
                        (hovered || pressed) && { backgroundColor: colors.hover },
                        item.userId === openId && styles.threadActive,
                    ]}
                >
                    <Avatar uri={item.avatarUrl} name={item.username} size={50} />
                    <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
                        <View style={ui.row}>
                            <Text style={[styles.threadName, item.unread > 0 && { fontWeight: '900' }]} numberOfLines={1}>
                                {item.username ?? t('membre', 'member')}
                            </Text>
                            <Pill label={planLabel(item.plan, t)} color={item.plan === 'premium' ? colors.premium : colors.members} small />
                        </View>
                        <View style={styles.preview}>
                            <Text style={[styles.threadLast, styles.previewText, item.unread > 0 && styles.previewUnread]} numberOfLines={1}>
                                {item.lastBody}
                            </Text>
                            <Text style={[styles.threadLast, styles.previewTime, item.unread > 0 && styles.previewUnread]} numberOfLines={1}>
                                {' · '}{timeAgo(item.lastAt, language)}
                            </Text>
                        </View>
                    </View>
                    {item.unread > 0 && (
                        <View style={styles.unread}><Text style={styles.unreadText}>{item.unread}</Text></View>
                    )}
                </Pressable>
            ))}
        </View>
    );

    const conversation = openId ? (
        <View style={[styles.conversation, split && { flex: 1 }]}>
            <View style={styles.convHead}>
                {!split && (
                    <TouchableOpacity onPress={() => { setOpenId(null); setMessages(null); }} accessibilityLabel={t('Retour', 'Back')} style={ui.close}>
                        <Feather name="arrow-left" size={18} color={colors.text} />
                    </TouchableOpacity>
                )}
                <Avatar uri={thread?.avatarUrl ?? null} name={thread?.username ?? null} size={36} />
                <View style={{ flex: 1 }}>
                    <Text style={styles.threadName}>{thread?.username ?? t('membre', 'member')}</Text>
                    {thread && <Text style={styles.threadLast}>{planLabel(thread.plan, t)}</Text>}
                </View>
            </View>
            <View style={styles.note}>
                <Feather name="clock" size={12} color={colors.goldSoft} />
                <Text style={styles.noteText}>{t('Les messages s’effacent après 24 h.', 'Messages are deleted after 24 h.')}</Text>
            </View>
            <ScrollView
                ref={scroller}
                style={styles.bubbles}
                contentContainerStyle={{ gap: 6, paddingVertical: 8 }}
                onContentSizeChange={() => scroller.current?.scrollToEnd({ animated: false })}
            >
                {messages === null ? <ActivityIndicator color={colors.gold} /> : messages.map((message) => (
                    <View key={message.id} style={[styles.bubbleRow, message.fromAdmin && { justifyContent: 'flex-end' }]}>
                        <View style={[styles.bubble, message.fromAdmin ? styles.bubbleMine : styles.bubbleTheirs]}>
                            <Text style={[styles.bubbleText, message.fromAdmin && { color: colors.onGold }]}>{message.body}</Text>
                            <Text style={[styles.bubbleTime, message.fromAdmin && { color: colors.onGoldDim }]}>
                                {timeAgo(message.createdAt, language)}
                                {message.fromAdmin && message.readAt ? ` · ${t('Vu', 'Seen')}` : ''}
                            </Text>
                        </View>
                    </View>
                ))}
            </ScrollView>
            <View style={styles.composer}>
                <TextInput
                    style={[ui.input, { flex: 1 }]}
                    value={text}
                    onChangeText={setText}
                    maxLength={1000}
                    placeholder={t('Écrire un message…', 'Write a message…')}
                    placeholderTextColor={colors.faint}
                    onSubmitEditing={() => { void send(); }}
                />
                <TouchableOpacity
                    style={[styles.send, (!text.trim() || sending) && { opacity: 0.45 }]}
                    onPress={() => { void send(); }}
                    disabled={!text.trim() || sending}
                    accessibilityLabel={t('Envoyer', 'Send')}
                >
                    {sending ? <ActivityIndicator color={colors.onGold} /> : <Feather name="send" size={17} color={colors.onGold} />}
                </TouchableOpacity>
            </View>
        </View>
    ) : split ? (
        <View style={[styles.conversation, styles.placeholder, { flex: 1 }]}>
            <Feather name="send" size={30} color={colors.goldSoft} />
            <Text style={styles.emptyTitle}>{t('Tes messages', 'Your messages')}</Text>
            <Text style={ui.muted}>{t('Choisis une conversation pour répondre.', 'Pick a conversation to reply.')}</Text>
        </View>
    ) : null;

    return (
        <View style={{ gap: 10 }}>
            {error && <Text accessibilityRole="alert" style={ui.error}>{error}</Text>}
            <View style={[styles.wrap, split && styles.wrapSplit]}>
                {(split || !openId) && list}
                {conversation}
            </View>
        </View>
    );
};

const styles = StyleSheet.create({
    wrap: {
        gap: 12,
    },
    wrapSplit: {
        flexDirection: 'row',
        height: 560,
        borderRadius: 16,
        borderWidth: 1,
        borderColor: colors.border,
        overflow: 'hidden',
        gap: 0,
    },
    list: {
        gap: 2,
    },
    listSplit: {
        width: 330,
        borderRightWidth: 1,
        borderRightColor: colors.border,
        paddingVertical: 6,
    },
    thread: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 12,
        paddingHorizontal: 12,
        paddingVertical: 10,
        borderRadius: 12,
    },
    threadActive: {
        backgroundColor: colors.goldWash,
    },
    threadName: {
        flexShrink: 1,
        color: colors.text,
        fontSize: 14,
        fontWeight: '700',
    },
    threadLast: {
        color: colors.muted,
        fontSize: 13,
    },
    preview: {
        flexDirection: 'row',
        minWidth: 0,
    },
    previewText: {
        flexShrink: 1,
        minWidth: 0,
    },
    previewTime: {
        flexShrink: 0,
    },
    previewUnread: {
        color: colors.text,
        fontWeight: '700',
    },
    unread: {
        minWidth: 22,
        height: 22,
        paddingHorizontal: 6,
        borderRadius: 11,
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: colors.gold,
    },
    unreadText: {
        color: colors.onGold,
        fontSize: 12,
        fontWeight: '900',
    },
    empty: {
        alignItems: 'center',
        gap: 8,
        padding: 28,
    },
    emptyTitle: {
        color: colors.text,
        fontSize: 16,
        fontWeight: '800',
    },
    conversation: {
        minHeight: 480,
        gap: 8,
        padding: 12,
        backgroundColor: colors.surface,
        borderRadius: 16,
    },
    placeholder: {
        alignItems: 'center',
        justifyContent: 'center',
        borderRadius: 0,
    },
    convHead: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 10,
        paddingBottom: 8,
        borderBottomWidth: 1,
        borderBottomColor: colors.border,
    },
    note: {
        flexDirection: 'row',
        alignItems: 'center',
        alignSelf: 'center',
        gap: 6,
        paddingHorizontal: 10,
        paddingVertical: 4,
        borderRadius: 999,
        backgroundColor: colors.goldTint,
    },
    noteText: {
        color: colors.goldSoft,
        fontSize: 12,
        fontWeight: '600',
    },
    bubbles: {
        flex: 1,
        minHeight: 260,
    },
    bubbleRow: {
        flexDirection: 'row',
    },
    bubble: {
        maxWidth: '78%',
        gap: 3,
        paddingHorizontal: 13,
        paddingVertical: 8,
        borderRadius: 18,
    },
    bubbleMine: {
        backgroundColor: colors.gold,
        borderBottomRightRadius: 5,
    },
    bubbleTheirs: {
        backgroundColor: colors.surface2,
        borderBottomLeftRadius: 5,
    },
    bubbleText: {
        color: colors.text,
        fontSize: 15,
        lineHeight: 20,
    },
    bubbleTime: {
        color: colors.muted,
        fontSize: 10,
        alignSelf: 'flex-end',
    },
    composer: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 8,
    },
    send: {
        width: 44,
        height: 44,
        borderRadius: 22,
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: colors.gold,
    },
});
