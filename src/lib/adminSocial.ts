// Admin (page owner) data access: posts, comments, likes, members, profile,
// messages and uploads. Every RPC here checks profiles.role = 'admin' on the
// server (see supabase/social.sql and supabase/chat.sql).
import { supabase, supabasePublishableKey, supabaseUrl } from './supabase';

export type Audience = 'public' | 'members' | 'premium';
export type MemberPlan = 'none' | 'standard' | 'premium';

export type MediaType = 'video' | 'photo';

export interface AdminPost {
    id: string;
    mediaType: MediaType;
    title: string;
    caption: string;
    visibility: Audience;
    createdAt: string;
    pinned: boolean;
    archived: boolean;
    commentsEnabled: boolean;
    objectPath: string;
    coverPath: string | null;
    videoUrl: string | null;
    /** Signed URL of a photo post's picture. */
    imageUrl: string | null;
    /** Blurred video cover, or the picture itself for a photo post. */
    coverUrl: string | null;
    likeCount: number;
    commentCount: number;
    viewCount: number;
}

export interface PostChanges {
    title?: string;
    caption?: string;
    visibility?: Audience;
    pinned?: boolean;
    archived?: boolean;
    commentsEnabled?: boolean;
}

export interface AdminComment {
    id: string;
    parentId: string | null;
    body: string;
    createdAt: string;
    hidden: boolean;
    mine: boolean;
    user: { id: string; username: string | null; avatarUrl: string | null; isAdmin: boolean };
}

export interface PostLike {
    userId: string;
    username: string | null;
    avatarUrl: string | null;
    createdAt: string;
}

export interface AdminMember {
    id: string;
    email: string | null;
    username: string | null;
    avatarUrl: string | null;
    createdAt: string;
    plan: MemberPlan;
    expiresAt: string | null;
    isBlocked: boolean;
}

export interface AdminAccount {
    id: string;
    email: string | null;
    username: string | null;
    bio: string;
    avatarUrl: string | null;
    role: string;
}

export interface ChatThread {
    userId: string;
    username: string | null;
    avatarUrl: string | null;
    plan: MemberPlan;
    lastBody: string;
    lastAt: string;
    unread: number;
}

export interface ChatMessage {
    id: string;
    body: string;
    fromAdmin: boolean;
    createdAt: string;
    readAt: string | null;
}

export interface AdminStory {
    id: string;
    mediaType: MediaType;
    visibility: Audience;
    objectPath: string;
    url: string | null;
    createdAt: string;
    viewCount: number;
}

export interface NewStoryInput {
    file: File;
    mediaType: MediaType;
    visibility: Audience;
    onProgress: (transferredBytes: number, totalBytes: number) => void;
}

export interface NewPostInput {
    mediaType: MediaType;
    /** The video, or the picture of a photo post. */
    media: File;
    /** Blurred teaser; required for videos, optional for photos. */
    cover: File | null;
    title: string;
    caption: string;
    visibility: Audience;
    onProgress: (transferredBytes: number, totalBytes: number) => void;
}

/** Everything the admin screens need. The live and demo (?demo) versions share it. */
export interface AdminApi {
    demo: boolean;
    getAccount(): Promise<AdminAccount>;
    updateProfile(username: string | null, bio: string | null, avatarUrl: string | null): Promise<AdminAccount>;
    uploadAvatar(file: File): Promise<string>;
    listPosts(): Promise<AdminPost[]>;
    createPost(input: NewPostInput): Promise<void>;
    updatePost(id: string, changes: PostChanges): Promise<void>;
    deletePost(post: AdminPost): Promise<string | null>;
    listStories(): Promise<AdminStory[]>;
    createStory(input: NewStoryInput): Promise<void>;
    deleteStory(story: AdminStory): Promise<void>;
    postLikes(id: string): Promise<PostLike[]>;
    listComments(postId: string): Promise<AdminComment[]>;
    reply(postId: string, body: string, parentId: string | null): Promise<AdminComment>;
    setCommentHidden(id: string, hidden: boolean): Promise<void>;
    deleteComment(id: string): Promise<void>;
    members(search: string): Promise<AdminMember[]>;
    memberCount(): Promise<number>;
    setBlocked(userId: string, blocked: boolean): Promise<void>;
    chatThreads(): Promise<ChatThread[]>;
    chatMessages(userId: string): Promise<ChatMessage[]>;
    chatSend(userId: string, body: string): Promise<ChatMessage>;
    chatUnread(): Promise<number>;
}

export const MAX_VIDEO_SIZE = 100 * 1024 * 1024;
export const MAX_AVATAR_SIZE = 2 * 1024 * 1024;
export const MAX_PHOTO_SOURCE_SIZE = 30 * 1024 * 1024;
export const MAX_STORY_VIDEO_SECONDS = 60;

const isRecord = (value: unknown): value is Record<string, unknown> =>
    typeof value === 'object' && value !== null && !Array.isArray(value);

export function errorText(error: unknown): string {
    if (error instanceof Error) return error.message;
    if (isRecord(error) && typeof error.message === 'string') return error.message;
    return 'Une erreur inattendue est survenue.';
}

/** PostgREST / Postgres error code (e.g. 23505 for a taken username). */
export function errorCode(error: unknown): string | null {
    return isRecord(error) && typeof error.code === 'string' ? error.code : null;
}

const str = (value: unknown): string => (typeof value === 'string' ? value : '');
const strOrNull = (value: unknown): string | null => (typeof value === 'string' ? value : null);
const num = (value: unknown): number => (typeof value === 'number' ? value : Number(value) || 0);
const audience = (value: unknown): Audience =>
    value === 'public' || value === 'premium' ? value : 'members';
const plan = (value: unknown): MemberPlan =>
    value === 'standard' || value === 'premium' ? value : 'none';
const list = (value: unknown): Record<string, unknown>[] =>
    Array.isArray(value) ? value.filter(isRecord) : [];

async function rpc(name: string, args?: Record<string, unknown>): Promise<unknown> {
    const { data, error } = await supabase.rpc(name, args);
    if (error) throw error;
    return data;
}

const toAccount = (row: unknown): AdminAccount => {
    if (!isRecord(row) || typeof row.id !== 'string') throw new Error('Réponse de compte invalide.');
    return {
        id: row.id,
        email: strOrNull(row.email),
        username: strOrNull(row.username),
        bio: str(row.bio),
        avatarUrl: strOrNull(row.avatarUrl),
        role: str(row.role),
    };
};

const toComment = (row: Record<string, unknown>): AdminComment => {
    const user = isRecord(row.user) ? row.user : {};
    return {
        id: str(row.id),
        parentId: strOrNull(row.parentId),
        body: str(row.body),
        createdAt: str(row.createdAt),
        hidden: row.hidden === true,
        mine: row.mine === true,
        user: {
            id: str(user.id),
            username: strOrNull(user.username),
            avatarUrl: strOrNull(user.avatarUrl),
            isAdmin: user.isAdmin === true,
        },
    };
};

const toMessage = (row: Record<string, unknown>): ChatMessage => ({
    id: str(row.id),
    body: str(row.body),
    fromAdmin: row.fromAdmin === true,
    createdAt: str(row.createdAt),
    readAt: strOrNull(row.readAt),
});

// ---------------------------------------------------------------------------
// Browser helpers: blurred covers and uploads with progress.
// ---------------------------------------------------------------------------

/** Draws a video frame or an image, blurred, into a WebP (or JPEG) file of at most 720 px. */
function drawBlurred(source: CanvasImageSource, width: number, height: number): Promise<File> {
    return new Promise((resolve, reject) => {
        const scale = Math.min(1, 720 / Math.max(width, height));
        const canvas = document.createElement('canvas');
        canvas.width = Math.max(1, Math.round(width * scale));
        canvas.height = Math.max(1, Math.round(height * scale));
        const context = canvas.getContext('2d');
        if (!context) {
            reject(new Error('Le navigateur ne peut pas préparer la couverture.'));
            return;
        }
        context.fillStyle = '#0b1220';
        context.fillRect(0, 0, canvas.width, canvas.height);
        context.filter = 'blur(12px)';
        if (context.filter !== 'blur(12px)') {
            reject(new Error('Ce navigateur ne prend pas en charge la création de couvertures floutées.'));
            return;
        }
        context.drawImage(source, 0, 0, canvas.width, canvas.height);
        context.filter = 'none';
        const finish = (blob: Blob | null) => {
            if (!blob) {
                reject(new Error('Impossible de créer la couverture floutée.'));
                return;
            }
            const webp = blob.type === 'image/webp';
            resolve(new File([blob], webp ? 'cover.webp' : 'cover.jpg', { type: webp ? 'image/webp' : 'image/jpeg' }));
        };
        // WebP is lighter; browsers that cannot encode it fall back to JPEG.
        canvas.toBlob((blob) => {
            if (blob && blob.type === 'image/webp') finish(blob);
            else canvas.toBlob(finish, 'image/jpeg', 0.82);
        }, 'image/webp', 0.8);
    });
}

/**
 * Blurred cover from a video frame. Covers are blurred before upload because
 * they are sent to visitors who cannot watch the video.
 * `atRatio` picks the frame (0 = first frame, 0.5 = middle).
 */
export function createBlurredVideoCover(source: File, atRatio = 0): Promise<File> {
    return new Promise((resolve, reject) => {
        const video = document.createElement('video');
        const sourceUrl = URL.createObjectURL(source);
        let settled = false;
        const timeout = window.setTimeout(() => fail('Impossible de créer l’aperçu de cette vidéo.'), 30000);
        const cleanup = () => {
            window.clearTimeout(timeout);
            video.onloadeddata = null;
            video.onseeked = null;
            video.onerror = null;
            video.removeAttribute('src');
            video.load();
            URL.revokeObjectURL(sourceUrl);
        };
        const fail = (message: string) => {
            if (settled) return;
            settled = true;
            cleanup();
            reject(new Error(message));
        };
        const capture = () => {
            if (settled) return;
            if (!video.videoWidth || !video.videoHeight) {
                fail('La vidéo ne contient aucune image exploitable pour sa couverture.');
                return;
            }
            drawBlurred(video, video.videoWidth, video.videoHeight)
                .then((file) => {
                    if (settled) return;
                    settled = true;
                    cleanup();
                    resolve(file);
                })
                .catch((error: unknown) => fail(errorText(error)));
        };
        video.onloadeddata = () => {
            const target = Number.isFinite(video.duration) ? video.duration * Math.min(0.95, Math.max(0, atRatio)) : 0;
            if (target > 0.05) {
                video.onseeked = capture;
                video.currentTime = target;
            } else {
                capture();
            }
        };
        video.onerror = () => fail('Le navigateur ne peut pas lire cette vidéo pour créer sa couverture.');
        video.preload = 'auto';
        video.muted = true;
        video.playsInline = true;
        video.src = sourceUrl;
        video.load();
    });
}

/** Blurred cover from a picture chosen by the admin. */
export function createBlurredImageCover(source: File): Promise<File> {
    return new Promise((resolve, reject) => {
        const image = new Image();
        const url = URL.createObjectURL(source);
        image.onload = () => {
            drawBlurred(image, image.naturalWidth, image.naturalHeight)
                .then(resolve, reject)
                .finally(() => URL.revokeObjectURL(url));
        };
        image.onerror = () => {
            URL.revokeObjectURL(url);
            reject(new Error('Cette image ne peut pas être lue.'));
        };
        image.src = url;
    });
}

/** Square 512 px WebP/JPEG avatar (keeps uploads well under the 2 MB bucket limit). */
export function prepareAvatar(source: File): Promise<File> {
    return new Promise((resolve, reject) => {
        const image = new Image();
        const url = URL.createObjectURL(source);
        image.onload = () => {
            URL.revokeObjectURL(url);
            const side = Math.min(image.naturalWidth, image.naturalHeight);
            const canvas = document.createElement('canvas');
            canvas.width = 512;
            canvas.height = 512;
            const context = canvas.getContext('2d');
            if (!context || !side) {
                reject(new Error('Cette image ne peut pas être utilisée.'));
                return;
            }
            context.drawImage(
                image,
                (image.naturalWidth - side) / 2,
                (image.naturalHeight - side) / 2,
                side,
                side,
                0,
                0,
                512,
                512,
            );
            const finish = (blob: Blob | null) => {
                if (!blob) {
                    reject(new Error('Impossible de préparer la photo de profil.'));
                    return;
                }
                const webp = blob.type === 'image/webp';
                resolve(new File([blob], webp ? 'avatar.webp' : 'avatar.jpg', { type: webp ? 'image/webp' : 'image/jpeg' }));
            };
            canvas.toBlob((blob) => {
                if (blob && blob.type === 'image/webp') finish(blob);
                else canvas.toBlob(finish, 'image/jpeg', 0.86);
            }, 'image/webp', 0.86);
        };
        image.onerror = () => {
            URL.revokeObjectURL(url);
            reject(new Error('Cette image ne peut pas être lue.'));
        };
        image.src = url;
    });
}

/**
 * The picture that is uploaded: at most 2048 px, re-encoded so that the camera
 * metadata (GPS position included) never leaves the phone.
 */
export function preparePhoto(source: File): Promise<File> {
    return new Promise((resolve, reject) => {
        const image = new Image();
        const url = URL.createObjectURL(source);
        image.onload = () => {
            URL.revokeObjectURL(url);
            const scale = Math.min(1, 2048 / Math.max(image.naturalWidth, image.naturalHeight));
            const canvas = document.createElement('canvas');
            canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
            canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
            const context = canvas.getContext('2d');
            if (!context || !image.naturalWidth) {
                reject(new Error('Cette image ne peut pas être utilisée.'));
                return;
            }
            context.fillStyle = '#000000';
            context.fillRect(0, 0, canvas.width, canvas.height);
            context.drawImage(image, 0, 0, canvas.width, canvas.height);
            canvas.toBlob((blob) => {
                if (blob) resolve(new File([blob], 'photo.jpg', { type: 'image/jpeg' }));
                else reject(new Error('Impossible de préparer la photo.'));
            }, 'image/jpeg', 0.88);
        };
        image.onerror = () => {
            URL.revokeObjectURL(url);
            reject(new Error('Cette image ne peut pas être lue.'));
        };
        image.src = url;
    });
}

/** Length of a video in seconds, or null when the browser cannot tell. */
export function videoDuration(source: File): Promise<number | null> {
    return new Promise((resolve) => {
        const video = document.createElement('video');
        const url = URL.createObjectURL(source);
        const done = (value: number | null) => {
            window.clearTimeout(timeout);
            video.onloadedmetadata = null;
            video.onerror = null;
            URL.revokeObjectURL(url);
            resolve(value);
        };
        const timeout = window.setTimeout(() => done(null), 8000);
        video.onloadedmetadata = () => done(Number.isFinite(video.duration) ? video.duration : null);
        video.onerror = () => done(null);
        video.preload = 'metadata';
        video.src = url;
    });
}

const uniqueFolder = () => `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
const safeFileName = (name: string) => name.replace(/[^a-zA-Z0-9._-]/g, '_').replace(/\.{2,}/g, '.').slice(-100) || 'media';

/** Removes just-uploaded files after a failure and returns the message to show. */
async function cleanupUpload(uploaded: string[], error: unknown): Promise<Error> {
    let message = errorText(error);
    if (uploaded.length > 0) {
        const { error: cleanupError } = await supabase.storage.from('vip-videos').remove(uploaded);
        if (cleanupError) {
            console.error('Unable to remove orphaned upload files.', cleanupError);
            message += ' Les fichiers temporaires n’ont pas pu être supprimés.';
        }
    }
    return new Error(message);
}

async function uploadWithProgress(
    bucket: string,
    file: Blob,
    objectPath: string,
    onProgress: (transferredBytes: number, totalBytes: number) => void,
    upsert = false,
): Promise<void> {
    const { data, error } = await supabase.auth.getSession();
    if (error) throw error;
    if (!data.session) throw new Error('La session administrateur a expiré. Reconnecte-toi.');

    const encodedPath = objectPath.split('/').map(encodeURIComponent).join('/');
    await new Promise<void>((resolve, reject) => {
        const request = new XMLHttpRequest();
        request.open('POST', `${supabaseUrl}/storage/v1/object/${bucket}/${encodedPath}`);
        request.setRequestHeader('apikey', supabasePublishableKey);
        request.setRequestHeader('Authorization', `Bearer ${data.session.access_token}`);
        request.setRequestHeader('Content-Type', file.type);
        request.setRequestHeader('cache-control', 'max-age=3600');
        request.setRequestHeader('x-upsert', upsert ? 'true' : 'false');
        request.upload.onprogress = (event) => {
            onProgress(event.loaded, event.lengthComputable ? event.total : file.size);
        };
        request.onload = () => {
            if (request.status >= 200 && request.status < 300) {
                onProgress(file.size, file.size);
                resolve();
                return;
            }
            let message = `Échec de l’envoi (HTTP ${request.status}).`;
            try {
                const response: unknown = JSON.parse(request.responseText);
                if (isRecord(response) && typeof response.message === 'string') message = response.message;
                else if (isRecord(response) && typeof response.error === 'string') message = response.error;
            } catch {
                // Keep the HTTP error when the storage response is not JSON.
            }
            reject(new Error(message));
        };
        request.onerror = () => reject(new Error('Connexion interrompue pendant l’envoi.'));
        request.onabort = () => reject(new Error('Envoi annulé.'));
        request.send(file);
    });
}

async function signPost(row: Record<string, unknown>): Promise<AdminPost> {
    const mediaType: MediaType = row.mediaType === 'photo' ? 'photo' : 'video';
    const photo = mediaType === 'photo';
    const objectPath = str(row.objectPath);
    const coverPath = strOrNull(row.coverPath);
    const bucket = supabase.storage.from('vip-videos');
    const [media, cover] = await Promise.all([
        objectPath ? bucket.createSignedUrl(objectPath, 60 * 60) : Promise.resolve({ data: null, error: null }),
        coverPath && !photo ? bucket.createSignedUrl(coverPath, 60 * 60) : Promise.resolve({ data: null, error: null }),
    ]);
    return {
        id: str(row.id),
        mediaType,
        title: str(row.title),
        caption: str(row.caption),
        visibility: audience(row.visibility),
        createdAt: str(row.createdAt),
        pinned: row.pinned === true,
        archived: row.archived === true,
        commentsEnabled: row.commentsEnabled !== false,
        objectPath,
        coverPath,
        videoUrl: photo ? null : media.data?.signedUrl ?? null,
        imageUrl: photo ? media.data?.signedUrl ?? null : null,
        coverUrl: (photo ? media.data?.signedUrl : cover.data?.signedUrl) ?? null,
        likeCount: num(row.likeCount),
        commentCount: num(row.commentCount),
        viewCount: num(row.viewCount),
    };
}

// ---------------------------------------------------------------------------
// Live API (Supabase).
// ---------------------------------------------------------------------------
export const liveAdminApi: AdminApi = {
    demo: false,

    async getAccount() {
        return toAccount(await rpc('get_my_account'));
    },

    async updateProfile(username, bio, avatarUrl) {
        return toAccount(await rpc('update_my_profile', { p_username: username, p_bio: bio, p_avatar_url: avatarUrl }));
    },

    async uploadAvatar(file) {
        if (file.size > MAX_AVATAR_SIZE) throw new Error('La photo dépasse 2 Mo.');
        const { data, error } = await supabase.auth.getUser();
        if (error) throw error;
        if (!data.user) throw new Error('La session administrateur a expiré. Reconnecte-toi.');
        const extension = file.type === 'image/webp' ? 'webp' : file.type === 'image/png' ? 'png' : 'jpg';
        const path = `${data.user.id}/avatar-${Date.now()}.${extension}`;
        await uploadWithProgress('avatars', file, path, () => undefined);
        return supabase.storage.from('avatars').getPublicUrl(path).data.publicUrl;
    },

    async listPosts() {
        const feed = await rpc('admin_posts');
        const rows = isRecord(feed) ? list(feed.videos) : [];
        return Promise.all(rows.map(signPost));
    },

    async createPost({ mediaType, media, cover, title, caption, visibility, onProgress }) {
        const totalBytes = media.size + (cover?.size ?? 0);
        const objectPath = `${uniqueFolder()}/${safeFileName(media.name)}`;
        const coverPath = cover ? `${objectPath}.cover.${cover.type === 'image/webp' ? 'webp' : 'jpg'}` : null;
        const uploaded: string[] = [];
        try {
            await uploadWithProgress('vip-videos', media, objectPath, (sent) => onProgress(sent, totalBytes));
            uploaded.push(objectPath);
            if (cover && coverPath) {
                await uploadWithProgress('vip-videos', cover, coverPath, (sent) => onProgress(media.size + sent, totalBytes));
                uploaded.push(coverPath);
            }
            const { error } = await supabase.from('vip_videos').insert({
                media_type: mediaType,
                title,
                description: caption,
                object_path: objectPath,
                cover_path: coverPath,
                visibility,
            });
            if (error) throw error;
        } catch (error: unknown) {
            throw await cleanupUpload(uploaded, error);
        }
    },

    async listStories() {
        const bucket = supabase.storage.from('vip-videos');
        return Promise.all(list(await rpc('admin_stories')).map(async (row): Promise<AdminStory> => {
            const objectPath = str(row.objectPath);
            const signed = await bucket.createSignedUrl(objectPath, 60 * 60);
            return {
                id: str(row.id),
                mediaType: row.mediaType === 'video' ? 'video' : 'photo',
                visibility: audience(row.visibility),
                objectPath,
                url: signed.data?.signedUrl ?? null,
                createdAt: str(row.createdAt),
                viewCount: num(row.viewCount),
            };
        }));
    },

    async createStory({ file, mediaType, visibility, onProgress }) {
        const objectPath = `stories/${uniqueFolder()}/${safeFileName(file.name)}`;
        const uploaded: string[] = [];
        try {
            await uploadWithProgress('vip-videos', file, objectPath, onProgress);
            uploaded.push(objectPath);
            await rpc('admin_create_story', { p_object_path: objectPath, p_media_type: mediaType, p_visibility: visibility });
        } catch (error: unknown) {
            throw await cleanupUpload(uploaded, error);
        }
    },

    async deleteStory(story) {
        await rpc('admin_delete_story', { p_id: story.id });
        // If this fails, the video-library function removes the queued file later.
        const { error } = await supabase.storage.from('vip-videos').remove([story.objectPath]);
        if (error) console.warn('Story file could not be removed yet.', error);
    },

    async updatePost(id, changes) {
        await rpc('admin_update_post', {
            p_id: id,
            p_title: changes.title ?? null,
            p_caption: changes.caption ?? null,
            p_visibility: changes.visibility ?? null,
            p_pinned: changes.pinned ?? null,
            p_archived: changes.archived ?? null,
            p_comments_enabled: changes.commentsEnabled ?? null,
        });
    },

    /** Deletes the post; returns a warning when its files could not be removed. */
    async deletePost(post) {
        const { error } = await supabase.from('vip_videos').delete().eq('id', post.id);
        if (error) throw error;
        const { error: storageError } = await supabase.storage
            .from('vip-videos')
            .remove([post.objectPath, ...(post.coverPath ? [post.coverPath] : [])]);
        return storageError ? storageError.message : null;
    },

    async postLikes(id) {
        return list(await rpc('admin_post_likes', { p_id: id })).map((row) => ({
            userId: str(row.userId),
            username: strOrNull(row.username),
            avatarUrl: strOrNull(row.avatarUrl),
            createdAt: str(row.createdAt),
        }));
    },

    async listComments(postId) {
        return list(await rpc('list_comments', { p_video_id: postId })).map(toComment);
    },

    async reply(postId, body, parentId) {
        const row = await rpc('add_comment', { p_video_id: postId, p_body: body, p_parent_id: parentId });
        if (!isRecord(row)) throw new Error('Réponse de commentaire invalide.');
        return toComment(row);
    },

    async setCommentHidden(id, hidden) {
        await rpc('admin_set_comment_hidden', { p_id: id, p_hidden: hidden });
    },

    async deleteComment(id) {
        await rpc('delete_comment', { p_id: id });
    },

    async members(search) {
        return list(await rpc('admin_members', { p_search: search })).map((row) => ({
            id: str(row.id),
            email: strOrNull(row.email),
            username: strOrNull(row.username),
            avatarUrl: strOrNull(row.avatarUrl),
            createdAt: str(row.createdAt),
            plan: plan(row.plan),
            expiresAt: strOrNull(row.expiresAt),
            isBlocked: row.isBlocked === true,
        }));
    },

    async memberCount() {
        const stats = await rpc('vip_admin_stats');
        return isRecord(stats) ? num(stats.members) : 0;
    },

    async setBlocked(userId, blocked) {
        await rpc('admin_set_blocked', { p_user_id: userId, p_blocked: blocked });
    },

    async chatThreads() {
        return list(await rpc('admin_chat_threads')).map((row) => ({
            userId: str(row.userId),
            username: strOrNull(row.username),
            avatarUrl: strOrNull(row.avatarUrl),
            plan: plan(row.plan),
            lastBody: str(row.lastBody),
            lastAt: str(row.lastAt),
            unread: num(row.unread),
        }));
    },

    async chatMessages(userId) {
        return list(await rpc('admin_chat_messages', { p_user_id: userId })).map(toMessage);
    },

    async chatSend(userId, body) {
        const row = await rpc('admin_chat_send', { p_user_id: userId, p_body: body });
        if (!isRecord(row)) throw new Error('Réponse de message invalide.');
        return toMessage(row);
    },

    async chatUnread() {
        return num(await rpc('chat_unread_count'));
    },
};
