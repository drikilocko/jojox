import React, { useEffect, useMemo, useState } from 'react';
import {
    ActivityIndicator,
    Image,
    Modal,
    Platform,
    Pressable,
    ScrollView,
    StyleSheet,
    Switch,
    Text,
    TextInput,
    TouchableOpacity,
    View,
    useWindowDimensions,
} from 'react-native';
import { Feather } from '@expo/vector-icons';
import type { AdminAccount, AdminApi, AdminComment, AdminPost, Audience, PostChanges, PostLike } from '../../lib/adminSocial';
import { errorText } from '../../lib/adminSocial';
import {
    Avatar,
    Button,
    Lang,
    Pill,
    Translate,
    audienceColor,
    audienceLabel,
    colors,
    compactNumber,
    confirmAction,
    styles as ui,
    timeAgo,
} from './ui';
import { alpha } from './theme';

interface Props {
    post: AdminPost | null;
    api: AdminApi;
    account: AdminAccount | null;
    language: Lang;
    t: Translate;
    onClose: () => void;
    onChanged: (post: AdminPost) => void;
    onDeleted: (id: string) => void;
}

const AUDIENCES: Audience[] = ['public', 'members', 'premium'];

/** Post detail: video, edit, pin / archive / comments switches, likes and comment moderation. */
export const PostSheet: React.FC<Props> = ({ post, api, account, language, t, onClose, onChanged, onDeleted }) => {
    const { width } = useWindowDimensions();
    const wide = width >= 900;
    const phone = width < 700;
    const [title, setTitle] = useState('');
    const [caption, setCaption] = useState('');
    const [visibility, setVisibility] = useState<Audience>('members');
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [notice, setNotice] = useState<string | null>(null);
    const [comments, setComments] = useState<AdminComment[] | null>(null);
    const [likes, setLikes] = useState<PostLike[] | null>(null);
    const [showLikes, setShowLikes] = useState(false);
    const [replyTo, setReplyTo] = useState<AdminComment | null>(null);
    const [replyText, setReplyText] = useState('');
    const [sending, setSending] = useState(false);

    const postId = post?.id ?? null;
    useEffect(() => {
        if (!post) return;
        setTitle(post.title);
        setCaption(post.caption);
        setVisibility(post.visibility);
        setError(null);
        setNotice(null);
        setComments(null);
        setLikes(null);
        setShowLikes(false);
        setReplyTo(null);
        setReplyText('');
        api.listComments(post.id).then(setComments).catch((loadError: unknown) => {
            setComments([]);
            setError(errorText(loadError));
        });
        // Only reload when another post is opened.
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [postId]);

    const dirty = !!post && (title.trim() !== post.title || caption.trim() !== post.caption || visibility !== post.visibility);

    const apply = async (changes: PostChanges, message?: string) => {
        if (!post) return;
        setBusy(true);
        setError(null);
        setNotice(null);
        try {
            await api.updatePost(post.id, changes);
            onChanged({ ...post, ...changes });
            if (message) setNotice(message);
        } catch (updateError: unknown) {
            setError(errorText(updateError));
        } finally {
            setBusy(false);
        }
    };

    const saveEdits = () => {
        if (!title.trim()) {
            setError(t('Le titre ne peut pas être vide.', 'The title cannot be empty.'));
            return;
        }
        void apply({ title: title.trim(), caption: caption.trim(), visibility }, t('Modifications enregistrées.', 'Changes saved.'));
    };

    const remove = async () => {
        if (!post || !confirmAction(t(`Supprimer définitivement « ${post.title} » ?`, `Delete “${post.title}” permanently?`))) return;
        setBusy(true);
        setError(null);
        try {
            const warning = await api.deletePost(post);
            if (warning) console.warn('Post files could not be removed.', warning);
            onDeleted(post.id);
        } catch (deleteError: unknown) {
            setError(errorText(deleteError));
            setBusy(false);
        }
    };

    const openLikes = async () => {
        if (!post) return;
        setShowLikes(true);
        if (likes) return;
        try {
            setLikes(await api.postLikes(post.id));
        } catch (loadError: unknown) {
            setLikes([]);
            setError(errorText(loadError));
        }
    };

    const refreshCount = (list: AdminComment[]) => {
        if (post) onChanged({ ...post, commentCount: list.filter((comment) => !comment.hidden).length });
    };

    const sendReply = async () => {
        if (!post || !replyText.trim()) return;
        setSending(true);
        setError(null);
        try {
            const comment = await api.reply(post.id, replyText.trim(), replyTo?.id ?? null);
            const next = [...(comments ?? []), comment];
            setComments(next);
            refreshCount(next);
            setReplyText('');
            setReplyTo(null);
        } catch (sendError: unknown) {
            setError(errorText(sendError));
        } finally {
            setSending(false);
        }
    };

    const toggleHidden = async (comment: AdminComment) => {
        setError(null);
        try {
            await api.setCommentHidden(comment.id, !comment.hidden);
            const next = (comments ?? []).map((item) => item.id === comment.id ? { ...item, hidden: !comment.hidden } : item);
            setComments(next);
            refreshCount(next);
        } catch (hideError: unknown) {
            setError(errorText(hideError));
        }
    };

    const deleteComment = async (comment: AdminComment) => {
        if (!confirmAction(t('Supprimer ce commentaire ?', 'Delete this comment?'))) return;
        setError(null);
        try {
            await api.deleteComment(comment.id);
            const next = (comments ?? []).filter((item) => item.id !== comment.id && item.parentId !== comment.id);
            setComments(next);
            refreshCount(next);
        } catch (deleteError: unknown) {
            setError(errorText(deleteError));
        }
    };

    const threads = useMemo(() => {
        const list = comments ?? [];
        return list
            .filter((comment) => !comment.parentId)
            .map((root) => ({ root, replies: list.filter((comment) => comment.parentId === root.id) }));
    }, [comments]);

    if (!post) return null;

    const media = (
        <View style={[styles.media, wide ? styles.mediaWide : styles.mediaPhone]}>
            {Platform.OS === 'web' && post.videoUrl ? React.createElement('video', {
                key: post.id,
                src: post.videoUrl,
                poster: post.coverUrl || undefined,
                controls: true,
                playsInline: true,
                preload: 'metadata',
                style: { width: '100%', height: '100%', objectFit: 'contain', backgroundColor: '#000000' },
            }) : post.coverUrl ? (
                <Image source={{ uri: post.coverUrl }} style={StyleSheet.absoluteFill} resizeMode={post.mediaType === 'photo' ? 'contain' : 'cover'} />
            ) : (
                <Feather name={post.mediaType === 'photo' ? 'image' : 'film'} size={34} color="#c4b5fd" />
            )}
            {post.mediaType === 'video' && !post.videoUrl && (
                <View style={styles.noVideo}>
                    <Feather name="play-circle" size={40} color="rgba(255,255,255,0.85)" />
                </View>
            )}
        </View>
    );

    const switchRow = (
        icon: React.ComponentProps<typeof Feather>['name'],
        label: string,
        hint: string,
        value: boolean,
        onValue: (next: boolean) => void,
    ) => (
        <View style={styles.switchRow}>
            <Feather name={icon} size={17} color={colors.soft} />
            <View style={{ flex: 1 }}>
                <Text style={styles.switchLabel}>{label}</Text>
                <Text style={styles.switchHint}>{hint}</Text>
            </View>
            <Switch
                value={value}
                onValueChange={onValue}
                disabled={busy}
                trackColor={{ false: colors.switchOff, true: colors.switchOn }}
                thumbColor={value ? colors.gold : colors.switchThumb}
                {...(Platform.OS === 'web' ? { activeThumbColor: colors.gold } as object : {})}
            />
        </View>
    );

    const renderComment = (comment: AdminComment, reply: boolean) => (
        <View key={comment.id} style={[styles.comment, reply && styles.reply, comment.hidden && styles.commentHidden]}>
            <Avatar uri={comment.user.avatarUrl} name={comment.user.username} size={reply ? 28 : 34} ring={comment.user.isAdmin} />
            <View style={{ flex: 1, gap: 3 }}>
                <Text style={styles.commentBody}>
                    <Text style={styles.commentUser}>{comment.user.username ?? t('membre', 'member')} </Text>
                    {comment.body}
                </Text>
                <View style={styles.commentMeta}>
                    <Text style={styles.metaText}>{timeAgo(comment.createdAt, language)}</Text>
                    <TouchableOpacity onPress={() => setReplyTo(comment)}>
                        <Text style={styles.metaAction}>{t('Répondre', 'Reply')}</Text>
                    </TouchableOpacity>
                    {comment.hidden && <Pill label={t('MASQUÉ', 'HIDDEN')} color={colors.danger} small />}
                </View>
            </View>
            {!comment.user.isAdmin && (
                <TouchableOpacity
                    style={styles.iconButton}
                    onPress={() => { void toggleHidden(comment); }}
                    accessibilityLabel={comment.hidden ? t('Afficher', 'Unhide') : t('Masquer', 'Hide')}
                >
                    <Feather name={comment.hidden ? 'eye' : 'eye-off'} size={15} color={colors.muted} />
                </TouchableOpacity>
            )}
            <TouchableOpacity
                style={styles.iconButton}
                onPress={() => { void deleteComment(comment); }}
                accessibilityLabel={t('Supprimer le commentaire', 'Delete comment')}
            >
                <Feather name="trash-2" size={15} color={colors.danger} />
            </TouchableOpacity>
        </View>
    );

    const details = (
        <View style={{ gap: 14 }}>
            <View style={ui.row}>
                <Avatar uri={account?.avatarUrl ?? null} name={account?.username ?? 'jojo'} size={36} ring />
                <View style={{ flex: 1 }}>
                    <Text style={styles.owner}>{account?.username ?? 'jojo'}</Text>
                    <Text style={styles.metaText}>{timeAgo(post.createdAt, language)}</Text>
                </View>
                <Pill label={audienceLabel(post.visibility, t)} color={audienceColor(post.visibility)} />
            </View>

            <View style={styles.statsRow}>
                <TouchableOpacity style={styles.statBox} onPress={() => { void openLikes(); }} accessibilityRole="button">
                    <Feather name="heart" size={16} color={colors.danger} />
                    <Text style={styles.statValue}>{compactNumber(post.likeCount, language)}</Text>
                    <Text style={styles.statLabel}>{t('j’aime ›', 'likes ›')}</Text>
                </TouchableOpacity>
                <View style={styles.statBox}>
                    <Feather name="message-circle" size={16} color={colors.violetSoft} />
                    <Text style={styles.statValue}>{compactNumber(post.commentCount, language)}</Text>
                    <Text style={styles.statLabel}>{t('commentaires', 'comments')}</Text>
                </View>
                <View style={styles.statBox}>
                    <Feather name="eye" size={16} color={colors.goldSoft} />
                    <Text style={styles.statValue}>{compactNumber(post.viewCount, language)}</Text>
                    <Text style={styles.statLabel}>{t('vues', 'views')}</Text>
                </View>
            </View>

            {error && <Text accessibilityRole="alert" style={ui.error}>{error}</Text>}
            {notice && <Text style={styles.notice}>{notice}</Text>}

            <View style={styles.card}>
                {switchRow('bookmark', t('Épingler en haut du profil', 'Pin to top of profile'), t('Les publications épinglées passent en premier.', 'Pinned posts show first.'), post.pinned,
                    (next) => { void apply({ pinned: next }); })}
                {switchRow('archive', t('Archiver', 'Archive'), t('Masquée pour tout le monde sauf toi.', 'Hidden from everyone but you.'), post.archived,
                    (next) => { void apply({ archived: next }); })}
                {switchRow('message-square', t('Commentaires activés', 'Comments on'), t('Désactivés : personne ne voit ni n’ajoute de commentaire.', 'Off: nobody sees or adds comments.'), post.commentsEnabled,
                    (next) => { void apply({ commentsEnabled: next }); })}
            </View>

            <View style={styles.card}>
                <Text style={ui.label}>{t('Titre', 'Title')}</Text>
                <TextInput style={ui.input} value={title} onChangeText={setTitle} maxLength={120} placeholderTextColor={colors.faint} />
                <Text style={ui.label}>{t('Légende', 'Caption')}</Text>
                <TextInput
                    style={[ui.input, styles.captionInput]}
                    value={caption}
                    onChangeText={setCaption}
                    maxLength={2200}
                    multiline
                    textAlignVertical="top"
                    placeholder={t('Écris une légende…', 'Write a caption…')}
                    placeholderTextColor={colors.faint}
                />
                <Text style={ui.label}>{t('Audience', 'Audience')}</Text>
                <View style={styles.segment}>
                    {AUDIENCES.map((value) => (
                        <TouchableOpacity
                            key={value}
                            style={[styles.segmentItem, visibility === value && { backgroundColor: alpha(audienceColor(value), '33'), borderColor: audienceColor(value) }]}
                            onPress={() => setVisibility(value)}
                            accessibilityState={{ selected: visibility === value }}
                        >
                            <Text style={[styles.segmentText, visibility === value && { color: colors.text }]}>{audienceLabel(value, t)}</Text>
                        </TouchableOpacity>
                    ))}
                </View>
                <Button label={busy ? t('Enregistrement…', 'Saving…') : t('Enregistrer', 'Save')} icon="check" kind="primary" onPress={saveEdits} disabled={busy || !dirty} />
            </View>

            <View style={{ gap: 10 }}>
                <Text style={styles.sectionTitle}>
                    {t('Commentaires', 'Comments')}{comments ? ` · ${comments.length}` : ''}
                </Text>
                {!post.commentsEnabled && (
                    <Text style={ui.muted}>{t('Les commentaires sont désactivés : seuls toi et les anciens commentaires sont visibles ici.', 'Comments are off: only you can see them here.')}</Text>
                )}
                {comments === null ? <ActivityIndicator color={colors.gold} /> : threads.length === 0 ? (
                    <Text style={ui.muted}>{t('Aucun commentaire pour l’instant.', 'No comments yet.')}</Text>
                ) : threads.map(({ root, replies }) => (
                    <View key={root.id} style={{ gap: 8 }}>
                        {renderComment(root, false)}
                        {replies.map((item) => renderComment(item, true))}
                    </View>
                ))}
            </View>

            <Button label={t('Supprimer la publication', 'Delete post')} icon="trash-2" kind="danger" onPress={() => { void remove(); }} disabled={busy} />
        </View>
    );

    const composer = (
        <View style={styles.composer}>
            {replyTo && (
                <View style={styles.replyingTo}>
                    <Text style={styles.metaText} numberOfLines={1}>
                        {t('Réponse à', 'Replying to')} @{replyTo.user.username ?? t('membre', 'member')}
                    </Text>
                    <TouchableOpacity onPress={() => setReplyTo(null)} accessibilityLabel={t('Annuler la réponse', 'Cancel reply')}>
                        <Feather name="x" size={14} color={colors.muted} />
                    </TouchableOpacity>
                </View>
            )}
            <View style={ui.row}>
                <Avatar uri={account?.avatarUrl ?? null} name={account?.username ?? 'jojo'} size={32} />
                <TextInput
                    style={[ui.input, { flex: 1 }]}
                    value={replyText}
                    onChangeText={setReplyText}
                    maxLength={500}
                    placeholder={t('Commenter en tant que Jojo…', 'Comment as Jojo…')}
                    placeholderTextColor={colors.faint}
                    onSubmitEditing={() => { void sendReply(); }}
                />
                <TouchableOpacity onPress={() => { void sendReply(); }} disabled={sending || !replyText.trim()} accessibilityLabel={t('Publier', 'Post')}>
                    {sending ? <ActivityIndicator color={colors.gold} /> : (
                        <Text style={[styles.publish, !replyText.trim() && { opacity: 0.4 }]}>{t('Publier', 'Post')}</Text>
                    )}
                </TouchableOpacity>
            </View>
        </View>
    );

    return (
        <Modal visible transparent animationType={phone ? 'slide' : 'fade'} onRequestClose={onClose}>
            <Pressable style={[styles.backdrop, phone && styles.backdropPhone]} onPress={onClose}>
                <Pressable style={[styles.card0, wide && styles.cardWide, phone && styles.cardPhone]} onPress={() => undefined}>
                    <View style={styles.head}>
                        <Text style={styles.headTitle} numberOfLines={1}>{post.title}</Text>
                        <TouchableOpacity onPress={onClose} style={ui.close} accessibilityLabel={t('Fermer', 'Close')}>
                            <Feather name="x" size={18} color={colors.text} />
                        </TouchableOpacity>
                    </View>
                    <View style={[styles.body, wide && { flexDirection: 'row' }]}>
                        {wide && media}
                        <View style={[styles.panel, wide && { flex: 1 }]}>
                            <ScrollView contentContainerStyle={{ gap: 14, paddingBottom: 12 }} keyboardShouldPersistTaps="handled">
                                {!wide && media}
                                {details}
                            </ScrollView>
                            {composer}
                        </View>
                    </View>
                </Pressable>
            </Pressable>

            <Modal visible={showLikes} transparent animationType="fade" onRequestClose={() => setShowLikes(false)}>
                <Pressable style={styles.backdrop} onPress={() => setShowLikes(false)}>
                    <Pressable style={styles.likesCard} onPress={() => undefined}>
                        <View style={styles.head}>
                            <Text style={styles.headTitle}>{t('J’aime', 'Likes')}</Text>
                            <TouchableOpacity onPress={() => setShowLikes(false)} style={ui.close} accessibilityLabel={t('Fermer', 'Close')}>
                                <Feather name="x" size={18} color={colors.text} />
                            </TouchableOpacity>
                        </View>
                        {likes === null ? <ActivityIndicator color={colors.gold} /> : likes.length === 0 ? (
                            <Text style={ui.muted}>{t('Personne n’a encore aimé cette publication.', 'Nobody has liked this post yet.')}</Text>
                        ) : (
                            <ScrollView style={{ maxHeight: 420 }} contentContainerStyle={{ gap: 10 }}>
                                {likes.map((like) => (
                                    <View key={like.userId} style={ui.row}>
                                        <Avatar uri={like.avatarUrl} name={like.username} size={36} />
                                        <Text style={[styles.owner, { flex: 1 }]}>{like.username ?? t('membre', 'member')}</Text>
                                        <Text style={styles.metaText}>{timeAgo(like.createdAt, language)}</Text>
                                    </View>
                                ))}
                            </ScrollView>
                        )}
                    </Pressable>
                </Pressable>
            </Modal>
        </Modal>
    );
};

const styles = StyleSheet.create({
    backdrop: {
        flex: 1,
        backgroundColor: 'rgba(2, 4, 10, 0.82)',
        alignItems: 'center',
        justifyContent: 'center',
        padding: 16,
    },
    backdropPhone: {
        justifyContent: 'flex-end',
        padding: 0,
    },
    card0: {
        width: '100%',
        maxWidth: 560,
        height: '92%',
        padding: 14,
        gap: 10,
        borderRadius: 18,
        backgroundColor: colors.sheet,
        borderWidth: 1,
        borderColor: colors.border,
    },
    cardWide: {
        maxWidth: 1100,
        height: '90%',
    },
    cardPhone: {
        maxWidth: '100%',
        height: '96%',
        borderBottomLeftRadius: 0,
        borderBottomRightRadius: 0,
    },
    head: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 10,
    },
    headTitle: {
        flex: 1,
        color: colors.text,
        fontSize: 16,
        fontWeight: '800',
    },
    body: {
        flex: 1,
        minHeight: 0,
        gap: 14,
    },
    media: {
        overflow: 'hidden',
        alignItems: 'center',
        justifyContent: 'center',
        borderRadius: 12,
        backgroundColor: '#000000',
    },
    mediaWide: {
        flex: 1.1,
    },
    mediaPhone: {
        width: '100%',
        aspectRatio: 4 / 5,
        maxHeight: 460,
    },
    noVideo: {
        ...StyleSheet.absoluteFillObject,
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: 'rgba(0,0,0,0.2)',
    },
    panel: {
        flex: 1,
        minHeight: 0,
        gap: 8,
    },
    owner: {
        color: colors.text,
        fontSize: 14,
        fontWeight: '800',
    },
    statsRow: {
        flexDirection: 'row',
        gap: 8,
    },
    statBox: {
        flex: 1,
        alignItems: 'center',
        gap: 2,
        paddingVertical: 10,
        borderRadius: 12,
        backgroundColor: colors.surface2,
        borderWidth: 1,
        borderColor: colors.border,
    },
    statValue: {
        color: colors.text,
        fontSize: 17,
        fontWeight: '800',
    },
    statLabel: {
        color: colors.muted,
        fontSize: 11,
        fontWeight: '600',
    },
    notice: {
        color: colors.noticeText,
        backgroundColor: 'rgba(52, 211, 153, 0.12)',
        borderRadius: 9,
        padding: 10,
        fontSize: 13,
    },
    card: {
        gap: 10,
        padding: 12,
        borderRadius: 12,
        backgroundColor: colors.surface,
        borderWidth: 1,
        borderColor: colors.border,
    },
    switchRow: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 12,
        paddingVertical: 4,
    },
    switchLabel: {
        color: colors.text,
        fontSize: 14,
        fontWeight: '700',
    },
    switchHint: {
        color: colors.muted,
        fontSize: 12,
    },
    captionInput: {
        minHeight: 90,
    },
    segment: {
        flexDirection: 'row',
        gap: 8,
    },
    segmentItem: {
        flex: 1,
        alignItems: 'center',
        paddingVertical: 9,
        borderRadius: 10,
        borderWidth: 1,
        borderColor: colors.inputBorder,
    },
    segmentText: {
        color: colors.muted,
        fontSize: 13,
        fontWeight: '700',
    },
    sectionTitle: {
        color: colors.text,
        fontSize: 15,
        fontWeight: '800',
    },
    comment: {
        flexDirection: 'row',
        alignItems: 'flex-start',
        gap: 10,
    },
    reply: {
        marginLeft: 44,
    },
    commentHidden: {
        opacity: 0.5,
    },
    commentBody: {
        color: colors.soft,
        fontSize: 14,
        lineHeight: 20,
    },
    commentUser: {
        color: colors.text,
        fontWeight: '800',
    },
    commentMeta: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 12,
    },
    metaText: {
        color: colors.muted,
        fontSize: 12,
    },
    metaAction: {
        color: colors.soft,
        fontSize: 12,
        fontWeight: '800',
    },
    iconButton: {
        width: 30,
        height: 30,
        alignItems: 'center',
        justifyContent: 'center',
        borderRadius: 15,
    },
    composer: {
        gap: 6,
        paddingTop: 10,
        borderTopWidth: 1,
        borderTopColor: colors.border,
    },
    replyingTo: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: 8,
        paddingHorizontal: 10,
        paddingVertical: 6,
        borderRadius: 8,
        backgroundColor: colors.surface2,
    },
    publish: {
        color: colors.gold,
        fontSize: 14,
        fontWeight: '800',
    },
    likesCard: {
        width: '100%',
        maxWidth: 400,
        gap: 12,
        padding: 18,
        borderRadius: 16,
        backgroundColor: colors.sheet,
        borderWidth: 1,
        borderColor: colors.border,
    },
});
