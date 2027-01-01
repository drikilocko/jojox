import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
    ActivityIndicator,
    KeyboardAvoidingView,
    Modal,
    Platform,
    Pressable,
    ScrollView,
    StyleSheet,
    TextInput as NativeTextInput,
    TouchableOpacity,
    View,
} from 'react-native';
import { Feather, MaterialCommunityIcons } from '@expo/vector-icons';
import { LocalizedText as Text, useLanguage } from '../../context/LanguageContext';
import { useSocial } from '../../context/SocialContext';
import { useVip } from '../../context/VipContext';
import { addComment, deleteComment, listComments, SocialError, timeAgo, VideoComment } from '../../lib/social';
import { Avatar, CreatorAvatar } from './Avatar';
import { C } from './theme';
import { Skeleton } from './motion';
import { TYPE } from './type';

const MAX_LENGTH = 500;

export const CommentsSheet: React.FC<{ videoId: string; onClose: () => void }> = ({ videoId, onClose }) => {
    const { language } = useLanguage();
    const en = language === 'en';
    const { videos, creator, bumpCommentCount, canInteract } = useSocial();
    const { status, account, openAuth } = useVip();
    const video = videos.find((item) => item.id === videoId);
    const [comments, setComments] = useState<VideoComment[]>([]);
    const [loading, setLoading] = useState(true);
    const [loadError, setLoadError] = useState(false);
    const [body, setBody] = useState('');
    const [replyTo, setReplyTo] = useState<{ id: string; username: string } | null>(null);
    const [sending, setSending] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const inputRef = useRef<NativeTextInput>(null);
    const isAdmin = !!account?.isAdmin;
    const commentsOff = !!video && !video.commentsEnabled && !isAdmin;

    const load = useCallback(async () => {
        setLoading(true);
        setLoadError(false);
        try {
            setComments(await listComments(videoId));
        } catch (listError: unknown) {
            console.error('Unable to load comments.', listError);
            setLoadError(true);
        } finally {
            setLoading(false);
        }
    }, [videoId]);

    useEffect(() => {
        void load();
    }, [load]);

    // Top-level comments, each followed by its replies (oldest first, as sent by the server).
    const threads = useMemo(() => {
        const roots = comments.filter((comment) => !comment.parentId || !comments.some((item) => item.id === comment.parentId));
        return roots.map((root) => ({
            root,
            replies: comments.filter((comment) => comment.parentId === root.id),
        }));
    }, [comments]);

    const errorText = (sendError: unknown): string => {
        const code = sendError instanceof SocialError ? sendError.code : null;
        const message = sendError instanceof Error ? sendError.message.toLowerCase() : '';
        if (code === '54000') {
            return en ? 'You are commenting too fast. Wait a minute.' : 'Vous commentez trop vite. Patientez une minute.';
        }
        if (message.includes('disabled') || message.includes('désactiv') || message.includes('turned off') || message.includes('comments off')) {
            return en ? 'Comments are turned off for this post.' : 'Les commentaires sont désactivés pour cette publication.';
        }
        if (message.includes('blocked') || message.includes('bloqu')) {
            return en ? 'Your account is blocked.' : 'Votre compte est bloqué.';
        }
        return en ? 'The comment could not be sent.' : 'Le commentaire n’a pas pu être envoyé.';
    };

    const send = async () => {
        const text = body.trim();
        if (!text || sending) return;
        if (!canInteract()) return;
        setSending(true);
        setError(null);
        try {
            const comment = await addComment(videoId, text, replyTo?.id ?? null);
            setComments((current) => [...current, comment]);
            bumpCommentCount(videoId, 1);
            setBody('');
            setReplyTo(null);
        } catch (sendError: unknown) {
            console.error('Unable to add the comment.', sendError);
            setError(errorText(sendError));
        } finally {
            setSending(false);
        }
    };

    const remove = async (comment: VideoComment) => {
        const removed = comments.filter((item) => item.id === comment.id || item.parentId === comment.id);
        setComments((current) => current.filter((item) => !removed.includes(item)));
        bumpCommentCount(videoId, -removed.length);
        try {
            await deleteComment(comment.id);
        } catch (deleteError: unknown) {
            console.error('Unable to delete the comment.', deleteError);
            setComments((current) => [...current, ...removed].sort((a, b) => Date.parse(a.createdAt) - Date.parse(b.createdAt)));
            bumpCommentCount(videoId, removed.length);
            setError(en ? 'The comment could not be deleted.' : 'Le commentaire n’a pas pu être supprimé.');
        }
    };

    const startReply = (root: VideoComment, target: VideoComment) => {
        if (status !== 'signed-in') {
            onClose();
            openAuth('signin');
            return;
        }
        const username = target.user.isAdmin ? creator.username : target.user.username ?? '';
        setReplyTo({ id: root.id, username });
        if (target.id !== root.id && username) setBody(`@${username} `);
        setTimeout(() => inputRef.current?.focus(), 50);
    };

    const renderComment = (comment: VideoComment, root: VideoComment, isReply: boolean) => {
        const name = comment.user.isAdmin ? creator.username : comment.user.username ?? (en ? 'member' : 'membre');
        const canDelete = comment.mine || isAdmin;
        return (
            <View key={comment.id} style={[styles.comment, isReply && styles.reply, comment.hidden && styles.hidden]}>
                {comment.user.isAdmin
                    ? <CreatorAvatar uri={comment.user.avatarUrl ?? creator.avatarUrl} size={isReply ? 26 : 34} />
                    : <Avatar uri={comment.user.avatarUrl} name={name} size={isReply ? 26 : 34} />}
                <View style={styles.commentBody}>
                    <View style={styles.commentHead}>
                        <Text style={styles.commentUser}>{name}</Text>
                        {comment.user.isAdmin && (
                            <View style={styles.creatorBadge}>
                                <MaterialCommunityIcons name="star-four-points" size={9} color={C.onGold} />
                                <Text style={styles.creatorBadgeText}>{en ? 'Creator' : 'Créatrice'}</Text>
                            </View>
                        )}
                        <Text style={styles.commentTime}>{timeAgo(comment.createdAt, language, true)}</Text>
                        {comment.hidden && <Text style={styles.hiddenLabel}>{en ? 'Hidden' : 'Masqué'}</Text>}
                    </View>
                    <Text style={styles.commentText}>{comment.body}</Text>
                    <View style={styles.commentActions}>
                        {!commentsOff && (
                            <TouchableOpacity onPress={() => startReply(root, comment)}>
                                <Text style={styles.commentAction}>{en ? 'Reply' : 'Répondre'}</Text>
                            </TouchableOpacity>
                        )}
                        {canDelete && (
                            <TouchableOpacity onPress={() => { void remove(comment); }}>
                                <Text style={[styles.commentAction, { color: C.danger }]}>{en ? 'Delete' : 'Supprimer'}</Text>
                            </TouchableOpacity>
                        )}
                    </View>
                </View>
            </View>
        );
    };

    return (
        <Modal visible transparent animationType="slide" onRequestClose={onClose}>
            <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={styles.overlay}>
                <Pressable style={StyleSheet.absoluteFill} onPress={onClose} accessibilityLabel={en ? 'Close' : 'Fermer'} />
                <View style={styles.sheet}>
                    <View style={styles.grabber} />
                    <View style={styles.titleRow}>
                        <Text style={styles.title}>{en ? 'Comments' : 'Commentaires'}</Text>
                        <TouchableOpacity onPress={onClose} style={styles.close} accessibilityLabel={en ? 'Close' : 'Fermer'}>
                            <Feather name="x" size={20} color={C.soft} />
                        </TouchableOpacity>
                    </View>

                    <ScrollView style={styles.list} contentContainerStyle={styles.listContent} keyboardShouldPersistTaps="handled">
                        {video && !!video.caption && (
                            <View style={[styles.comment, styles.captionRow]}>
                                <CreatorAvatar uri={creator.avatarUrl} size={34} />
                                <View style={styles.commentBody}>
                                    <Text style={styles.commentText}>
                                        <Text style={styles.commentUser}>{creator.username} </Text>
                                        {video.caption}
                                    </Text>
                                    <Text style={styles.commentTime}>{timeAgo(video.createdAt, language, true)}</Text>
                                </View>
                            </View>
                        )}
                        {loading ? (
                            <View style={styles.skeletons}>
                                {[0, 1, 2].map((key) => (
                                    <View key={key} style={styles.skeletonRow}>
                                        <Skeleton width={34} height={34} radius={17} />
                                        <View style={styles.skeletonLines}>
                                            <Skeleton width={90} height={10} />
                                            <Skeleton width="70%" />
                                        </View>
                                    </View>
                                ))}
                            </View>
                        ) : loadError ? (
                            <View style={styles.empty}>
                                <Text style={styles.emptyText}>{en ? 'Unable to load the comments.' : 'Impossible de charger les commentaires.'}</Text>
                                <TouchableOpacity onPress={() => { void load(); }}>
                                    <Text style={styles.link}>{en ? 'Try again' : 'Réessayer'}</Text>
                                </TouchableOpacity>
                            </View>
                        ) : threads.length === 0 ? (
                            <View style={styles.empty}>
                                <Text style={styles.emptyTitle}>{en ? 'No comments yet' : 'Aucun commentaire'}</Text>
                                <Text style={styles.emptyText}>
                                    {commentsOff
                                        ? en ? 'Comments are turned off.' : 'Les commentaires sont désactivés.'
                                        : en ? 'Be the first to comment.' : 'Soyez le premier à commenter.'}
                                </Text>
                            </View>
                        ) : (
                            threads.map(({ root, replies }) => (
                                <View key={root.id}>
                                    {renderComment(root, root, false)}
                                    {replies.map((replyItem) => renderComment(replyItem, root, true))}
                                </View>
                            ))
                        )}
                    </ScrollView>

                    {error && <Text style={styles.error}>{error}</Text>}

                    {commentsOff ? (
                        <View style={styles.notice}>
                            <Feather name="slash" size={14} color={C.muted} />
                            <Text style={styles.noticeText}>
                                {en ? 'Comments are turned off for this post.' : 'Les commentaires sont désactivés pour cette publication.'}
                            </Text>
                        </View>
                    ) : status !== 'signed-in' ? (
                        <TouchableOpacity style={styles.notice} onPress={() => { onClose(); openAuth('signup'); }}>
                            <Text style={styles.link}>{en ? 'Create an account to comment' : 'Créez un compte pour commenter'}</Text>
                        </TouchableOpacity>
                    ) : account?.isBlocked ? (
                        <View style={styles.notice}>
                            <Feather name="alert-octagon" size={14} color={C.danger} />
                            <Text style={styles.noticeText}>{en ? 'Your account is blocked.' : 'Votre compte est bloqué.'}</Text>
                        </View>
                    ) : (
                        <View>
                            {replyTo && (
                                <View style={styles.replyBar}>
                                    <Text style={styles.replyBarText}>
                                        {en ? 'Replying to ' : 'Réponse à '}
                                        <Text style={{ fontWeight: '700', color: C.soft }}>{replyTo.username || (en ? 'member' : 'membre')}</Text>
                                    </Text>
                                    <TouchableOpacity onPress={() => { setReplyTo(null); setBody(''); }}>
                                        <Feather name="x" size={16} color={C.muted} />
                                    </TouchableOpacity>
                                </View>
                            )}
                            <View style={styles.composer}>
                                <Avatar uri={account?.avatarUrl} name={account?.username} size={32} />
                                <NativeTextInput
                                    ref={inputRef}
                                    style={styles.input}
                                    value={body}
                                    onChangeText={(text) => setBody(text.slice(0, MAX_LENGTH))}
                                    placeholder={en ? 'Add a comment…' : 'Ajouter un commentaire…'}
                                    placeholderTextColor={C.faint}
                                    multiline
                                    maxLength={MAX_LENGTH}
                                    onSubmitEditing={() => { void send(); }}
                                    blurOnSubmit={false}
                                />
                                <TouchableOpacity onPress={() => { void send(); }} disabled={!body.trim() || sending}>
                                    {sending
                                        ? <ActivityIndicator color={C.violet} size="small" />
                                        : <Text style={[styles.post, !body.trim() && styles.postDisabled]}>{en ? 'Post' : 'Publier'}</Text>}
                                </TouchableOpacity>
                            </View>
                        </View>
                    )}
                </View>
            </KeyboardAvoidingView>
        </Modal>
    );
};

const styles = StyleSheet.create({
    overlay: {
        flex: 1,
        justifyContent: 'flex-end',
        alignItems: 'center',
        backgroundColor: 'rgba(0, 0, 0, 0.55)',
    },
    sheet: {
        width: '100%',
        maxWidth: 560,
        maxHeight: '82%',
        minHeight: '55%',
        backgroundColor: C.surface,
        borderTopLeftRadius: 26,
        borderTopRightRadius: 26,
        borderWidth: 1,
        borderColor: C.border,
        paddingBottom: 8,
    },
    grabber: {
        alignSelf: 'center',
        width: 40,
        height: 4,
        borderRadius: 2,
        backgroundColor: C.borderStrong,
        marginTop: 8,
    },
    titleRow: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        paddingVertical: 10,
        borderBottomWidth: StyleSheet.hairlineWidth,
        borderBottomColor: C.border,
    },
    title: {
        ...TYPE.heading,
        color: C.strong,
    },
    close: {
        position: 'absolute',
        right: 12,
        padding: 4,
    },
    list: {
        flex: 1,
    },
    listContent: {
        paddingVertical: 8,
    },
    captionRow: {
        borderBottomWidth: StyleSheet.hairlineWidth,
        borderBottomColor: C.border,
        paddingBottom: 12,
        marginBottom: 4,
    },
    comment: {
        flexDirection: 'row',
        gap: 10,
        paddingHorizontal: 14,
        paddingVertical: 8,
    },
    reply: {
        paddingLeft: 58,
    },
    hidden: {
        opacity: 0.5,
    },
    commentBody: {
        flex: 1,
        gap: 3,
    },
    commentHead: {
        flexDirection: 'row',
        alignItems: 'center',
        flexWrap: 'wrap',
        gap: 6,
    },
    commentUser: {
        color: C.text,
        fontSize: 13,
        fontWeight: '700',
    },
    creatorBadge: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 3,
        paddingHorizontal: 6,
        paddingVertical: 1,
        borderRadius: 999,
        backgroundColor: C.gold,
    },
    creatorBadgeText: {
        color: C.onGold,
        fontSize: 10,
        fontWeight: '800',
    },
    commentTime: {
        color: C.faint,
        fontSize: 12,
    },
    hiddenLabel: {
        color: C.danger,
        fontSize: 11,
        fontWeight: '700',
    },
    commentText: {
        color: C.soft,
        fontSize: 14,
        lineHeight: 20,
    },
    commentActions: {
        flexDirection: 'row',
        gap: 16,
        marginTop: 2,
    },
    commentAction: {
        color: C.muted,
        fontSize: 12,
        fontWeight: '700',
    },
    skeletons: { gap: 18, padding: 14 },
    skeletonRow: { flexDirection: 'row', gap: 10 },
    skeletonLines: { flex: 1, gap: 8, justifyContent: 'center' },
    empty: {
        alignItems: 'center',
        paddingVertical: 36,
        gap: 6,
    },
    emptyTitle: {
        ...TYPE.title,
        color: C.text,
    },
    emptyText: {
        color: C.muted,
        fontSize: 14,
        textAlign: 'center',
    },
    link: {
        color: C.violet,
        fontSize: 14,
        fontWeight: '700',
    },
    error: {
        color: C.danger,
        fontSize: 13,
        paddingHorizontal: 14,
        paddingVertical: 6,
    },
    notice: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 8,
        padding: 16,
        borderTopWidth: StyleSheet.hairlineWidth,
        borderTopColor: C.border,
    },
    noticeText: {
        color: C.muted,
        fontSize: 13,
        flexShrink: 1,
    },
    replyBar: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        paddingHorizontal: 14,
        paddingVertical: 8,
        backgroundColor: C.raised,
    },
    replyBarText: {
        color: C.muted,
        fontSize: 13,
    },
    composer: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 10,
        paddingHorizontal: 12,
        paddingTop: 10,
        borderTopWidth: StyleSheet.hairlineWidth,
        borderTopColor: C.border,
    },
    input: {
        flex: 1,
        fontFamily: 'Montserrat_400Regular',
        color: C.text,
        fontSize: 16,
        maxHeight: 96,
        paddingVertical: 8,
        paddingHorizontal: 12,
        borderRadius: 20,
        borderWidth: 1,
        borderColor: C.border,
        backgroundColor: C.bg,
    },
    post: {
        color: C.violet,
        fontSize: 15,
        fontWeight: '800',
    },
    postDisabled: {
        opacity: 0.4,
    },
});
