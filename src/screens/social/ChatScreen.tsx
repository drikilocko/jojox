// Private conversation with Jojo. The server deletes messages after 24 hours.
import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
    ActivityIndicator,
    KeyboardAvoidingView,
    Modal,
    Platform,
    ScrollView,
    StyleSheet,
    TextInput,
    TouchableOpacity,
    View,
} from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { Feather, MaterialCommunityIcons } from '@expo/vector-icons';
import { LocalizedText as Text, useLanguage } from '../../context/LanguageContext';
import { useSocial } from '../../context/SocialContext';
import { useVip } from '../../context/VipContext';
import {
    CHAT_MAX_LENGTH,
    CHAT_POLL_MS,
    ChatMessage,
    ChatState,
    loadChat,
    markDemoChatRead,
    sendChatMessage,
} from '../../lib/chat';
import { SocialError } from '../../lib/social';
import { CreatorAvatar } from '../../components/social/Avatar';
import { A, C } from '../../components/social/theme';
import { fx } from '../../components/social/motion';
import { TYPE } from '../../components/social/type';

const timeOf = (iso: string, language: 'fr' | 'en') =>
    new Date(iso).toLocaleTimeString(language === 'en' ? 'en-US' : 'fr-FR', { hour: '2-digit', minute: '2-digit' });

export const ChatScreen: React.FC<{ onClose: () => void }> = ({ onClose }) => {
    const { language } = useLanguage();
    const en = language === 'en';
    const { creator, refreshUnread } = useSocial();
    const { openAuth, openPayment } = useVip();
    const [chat, setChat] = useState<ChatState | null>(null);
    const [loadError, setLoadError] = useState(false);
    const [body, setBody] = useState('');
    const [sending, setSending] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const scrollRef = useRef<ScrollView>(null);
    const lastCount = useRef(0);

    const load = useCallback(async () => {
        try {
            const next = await loadChat();
            setChat(next);
            setLoadError(false);
            markDemoChatRead();
            refreshUnread();
        } catch (chatError: unknown) {
            console.error('Unable to load the conversation.', chatError);
            setLoadError(true);
        }
    }, [refreshUnread]);

    useEffect(() => {
        void load();
        const timer = setInterval(() => { void load(); }, CHAT_POLL_MS);
        return () => clearInterval(timer);
    }, [load]);

    const messages = chat?.messages ?? [];
    useEffect(() => {
        if (messages.length !== lastCount.current) {
            lastCount.current = messages.length;
            setTimeout(() => scrollRef.current?.scrollToEnd({ animated: true }), 50);
        }
    }, [messages.length]);

    const send = async () => {
        const text = body.trim();
        if (!text || sending) return;
        setSending(true);
        setError(null);
        try {
            const message = await sendChatMessage(text);
            setChat((current) => current && { ...current, messages: [...current.messages, message] });
            setBody('');
        } catch (sendError: unknown) {
            console.error('Unable to send the message.', sendError);
            setError(sendError instanceof SocialError && sendError.code === '54000'
                ? en ? 'You are sending messages too fast. Wait a moment.' : 'Vous envoyez des messages trop vite. Patientez un instant.'
                : en ? 'The message could not be sent.' : 'Le message n’a pas pu être envoyé.');
        } finally {
            setSending(false);
        }
    };

    const lastMine = [...messages].reverse().find((message) => !message.fromAdmin);

    const renderMessage = (message: ChatMessage, index: number) => {
        const mine = !message.fromAdmin;
        const previous = messages[index - 1];
        const grouped = previous && previous.fromAdmin === message.fromAdmin
            && Date.parse(message.createdAt) - Date.parse(previous.createdAt) < 5 * 60000;
        return (
            <View key={message.id} {...fx('fade')} style={[styles.messageRow, mine ? styles.rowMine : styles.rowTheirs, !grouped && { marginTop: 10 }]}>
                {!mine && (
                    <View style={styles.bubbleAvatar}>
                        {!grouped && <CreatorAvatar uri={creator.avatarUrl} size={26} />}
                    </View>
                )}
                <View style={styles.bubbleColumn}>
                    {mine ? (
                        <LinearGradient colors={[C.accent, C.accentDeep]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={[styles.bubble, styles.bubbleMine]}>
                            <Text style={styles.bubbleTextMine}>{message.body}</Text>
                        </LinearGradient>
                    ) : (
                        <View style={[styles.bubble, styles.bubbleTheirs]}>
                            <Text style={styles.bubbleText}>{message.body}</Text>
                        </View>
                    )}
                    <Text style={[styles.meta, mine && { textAlign: 'right' }]}>
                        {timeOf(message.createdAt, language)}
                        {mine && message.id === lastMine?.id && message.readAt ? (en ? ' · Seen' : ' · Vu') : ''}
                    </Text>
                </View>
            </View>
        );
    };

    const blocked = chat && !chat.canChat ? chat.reason ?? 'subscribe' : null;

    return (
        <Modal visible animationType="slide" onRequestClose={onClose}>
            <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={styles.page}>
                <View style={styles.header}>
                    <TouchableOpacity onPress={onClose} style={styles.back} accessibilityLabel={en ? 'Back' : 'Retour'}>
                        <Feather name="arrow-left" size={24} color={C.text} />
                    </TouchableOpacity>
                    <CreatorAvatar uri={creator.avatarUrl} size={36} ring="story" />
                    <View style={{ flex: 1 }}>
                        <View style={styles.nameRow}>
                            <Text style={styles.name}>{creator.displayName}</Text>
                            <MaterialCommunityIcons name="check-decagram" size={14} color={C.gold} />
                        </View>
                        <Text style={styles.handle}>{creator.username}</Text>
                    </View>
                </View>

                <View style={styles.ephemeral}>
                    <Feather name="clock" size={13} color={C.gold} />
                    <Text style={styles.ephemeralText}>
                        {en ? 'Messages disappear after 24 hours' : 'Les messages s’effacent automatiquement après 24 h'}
                    </Text>
                </View>

                <ScrollView ref={scrollRef} style={styles.list} contentContainerStyle={styles.listContent}>
                    {!chat && !loadError && <ActivityIndicator color={C.violet} style={{ marginTop: 40 }} />}
                    {loadError && !chat && (
                        <View style={styles.center}>
                            <Text style={styles.muted}>{en ? 'Unable to load the conversation.' : 'Impossible de charger la conversation.'}</Text>
                            <TouchableOpacity onPress={() => { void load(); }}>
                                <Text style={styles.link}>{en ? 'Try again' : 'Réessayer'}</Text>
                            </TouchableOpacity>
                        </View>
                    )}
                    {chat && (
                        <View style={styles.intro}>
                            <CreatorAvatar uri={creator.avatarUrl} size={76} />
                            <Text style={styles.introName}>{creator.displayName}</Text>
                            <Text style={styles.muted}>{creator.username} · {en ? 'Creator' : 'Créatrice'}</Text>
                        </View>
                    )}
                    {chat && !blocked && messages.length === 0 && (
                        <Text style={[styles.muted, { textAlign: 'center', marginTop: 8 }]}>
                            {en ? `Say hi to ${creator.displayName} 👋` : `Dites bonjour à ${creator.displayName} 👋`}
                        </Text>
                    )}
                    {messages.map(renderMessage)}
                </ScrollView>

                {blocked ? (
                    <View style={styles.gate}>
                        <Text style={styles.gateText}>
                            {blocked === 'signin'
                                ? en ? 'Sign in to message Jojo.' : 'Connectez-vous pour écrire à Jojo.'
                                : blocked === 'blocked'
                                    ? en ? 'Your account is blocked: messages are unavailable.' : 'Votre compte est bloqué : la messagerie est indisponible.'
                                    : en ? 'Private messages are for members with an active subscription.' : 'Les messages privés sont réservés aux membres abonnés.'}
                        </Text>
                        {blocked !== 'blocked' && (
                            <TouchableOpacity
                                activeOpacity={0.88}
                                onPress={() => {
                                    onClose();
                                    if (blocked === 'signin') openAuth('signin');
                                    else openPayment('standard');
                                }}
                            >
                                <LinearGradient colors={[C.accent, C.accentDeep]} style={styles.gateButton}>
                                    <Text style={styles.gateButtonText}>
                                        {blocked === 'signin' ? (en ? 'Sign in' : 'Se connecter') : (en ? 'Subscribe' : 'S’abonner')}
                                    </Text>
                                </LinearGradient>
                            </TouchableOpacity>
                        )}
                    </View>
                ) : chat ? (
                    <View>
                        {error && <Text style={styles.error}>{error}</Text>}
                        <View style={styles.composer}>
                            <TextInput
                                style={styles.input}
                                value={body}
                                onChangeText={(text) => setBody(text.slice(0, CHAT_MAX_LENGTH))}
                                placeholder={en ? 'Message…' : 'Votre message…'}
                                placeholderTextColor={C.faint}
                                multiline
                                maxLength={CHAT_MAX_LENGTH}
                                onSubmitEditing={() => { void send(); }}
                                blurOnSubmit={false}
                            />
                            <TouchableOpacity
                                {...fx('press')}
                                onPress={() => { void send(); }}
                                disabled={!body.trim() || sending}
                                style={[styles.sendButton, (!body.trim() || sending) && { opacity: 0.45 }]}
                                accessibilityLabel={en ? 'Send' : 'Envoyer'}
                            >
                                {sending
                                    ? <ActivityIndicator color={C.onAccent} size="small" />
                                    : <Feather name="send" size={18} color={C.onAccent} />}
                            </TouchableOpacity>
                        </View>
                    </View>
                ) : null}
            </KeyboardAvoidingView>
        </Modal>
    );
};

const styles = StyleSheet.create({
    page: {
        flex: 1,
        backgroundColor: C.bg,
    },
    header: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 10,
        paddingHorizontal: 8,
        paddingVertical: 8,
        borderBottomWidth: StyleSheet.hairlineWidth,
        borderBottomColor: C.border,
    },
    back: {
        padding: 6,
    },
    nameRow: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 4,
    },
    name: {
        ...TYPE.heading,
        fontSize: 17,
        color: C.strong,
    },
    handle: {
        color: C.muted,
        fontSize: 12,
    },
    ephemeral: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 6,
        paddingVertical: 7,
        backgroundColor: A('gold', 8),
        borderBottomWidth: StyleSheet.hairlineWidth,
        borderBottomColor: A('gold', 20),
    },
    ephemeralText: {
        color: C.gold,
        fontSize: 12,
        fontWeight: '600',
    },
    list: {
        flex: 1,
    },
    listContent: {
        width: '100%',
        maxWidth: 680,
        alignSelf: 'center',
        padding: 12,
        paddingBottom: 20,
    },
    center: {
        alignItems: 'center',
        gap: 8,
        marginTop: 40,
    },
    intro: {
        alignItems: 'center',
        gap: 4,
        paddingVertical: 20,
    },
    introName: {
        ...TYPE.title,
        color: C.strong,
        marginTop: 8,
    },
    muted: {
        color: C.muted,
        fontSize: 13,
    },
    link: {
        color: C.violet,
        fontSize: 14,
        fontWeight: '700',
    },
    messageRow: {
        flexDirection: 'row',
        alignItems: 'flex-end',
        marginTop: 2,
    },
    rowMine: {
        justifyContent: 'flex-end',
    },
    rowTheirs: {
        justifyContent: 'flex-start',
    },
    bubbleAvatar: {
        width: 30,
        marginRight: 6,
        marginBottom: 18,
    },
    bubbleColumn: {
        maxWidth: '78%',
    },
    bubble: {
        paddingHorizontal: 14,
        paddingVertical: 9,
        borderRadius: 20,
    },
    bubbleMine: {
        borderBottomRightRadius: 6,
    },
    bubbleTheirs: {
        backgroundColor: C.surface,
        borderWidth: 1,
        borderColor: C.border,
        borderBottomLeftRadius: 6,
    },
    bubbleText: {
        color: C.text,
        fontSize: 15,
        lineHeight: 21,
    },
    bubbleTextMine: {
        color: C.onAccent,
        fontSize: 15,
        lineHeight: 21,
        fontWeight: '500',
    },
    meta: {
        color: C.faint,
        fontSize: 11,
        marginTop: 3,
        marginHorizontal: 6,
    },
    gate: {
        alignItems: 'center',
        gap: 12,
        padding: 18,
        borderTopWidth: StyleSheet.hairlineWidth,
        borderTopColor: C.border,
    },
    gateText: {
        color: C.soft,
        fontSize: 14,
        textAlign: 'center',
    },
    gateButton: {
        paddingHorizontal: 26,
        paddingVertical: 12,
        borderRadius: 999,
    },
    gateButtonText: {
        color: C.onAccent,
        fontSize: 15,
        fontWeight: '700',
    },
    error: {
        color: C.danger,
        fontSize: 13,
        paddingHorizontal: 14,
        paddingTop: 6,
    },
    composer: {
        flexDirection: 'row',
        alignItems: 'flex-end',
        gap: 8,
        padding: 10,
        borderTopWidth: StyleSheet.hairlineWidth,
        borderTopColor: C.border,
        width: '100%',
        maxWidth: 680,
        alignSelf: 'center',
    },
    input: {
        flex: 1,
        color: C.text,
        fontSize: 16,
        fontFamily: 'Montserrat_400Regular',
        maxHeight: 110,
        minHeight: 44,
        paddingHorizontal: 16,
        paddingVertical: 11,
        borderRadius: 22,
        borderWidth: 1,
        borderColor: C.border,
        backgroundColor: C.surface,
    },
    sendButton: {
        width: 44,
        height: 44,
        borderRadius: 22,
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: C.accent,
    },
});
