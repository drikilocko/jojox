// In-memory admin API for the local demo (http://localhost:8081/admin?demo=fr).
// No network calls; changes last until the page reloads.
import type {
    AdminAccount,
    AdminApi,
    AdminComment,
    AdminMember,
    AdminPost,
    AdminStory,
    ChatMessage,
    ChatThread,
    PostLike,
} from '../../lib/adminSocial';

const HOUR = 3600 * 1000;
const DAY = 24 * HOUR;
const ago = (ms: number) => new Date(Date.now() - ms).toISOString();
const later = (ms: number) => new Date(Date.now() + ms).toISOString();
const wait = (ms = 250) => new Promise((resolve) => setTimeout(resolve, ms));
let sequence = 1000;
const nextId = (prefix: string) => `${prefix}-${++sequence}`;

// Base64: react-native-web re-encodes utf8 data URIs, which leaves the images blank.
const svgUri = (svg: string) => 'data:image/svg+xml;base64,' + btoa(unescape(encodeURIComponent(svg)));

/** Soft gradient artwork so the grid looks real without any network access. */
const cover = (from: string, to: string, label: string) =>
    svgUri(
        `<svg xmlns="http://www.w3.org/2000/svg" width="360" height="480" viewBox="0 0 360 480">`
        + `<defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${from}"/>`
        + `<stop offset="1" stop-color="${to}"/></linearGradient></defs>`
        + `<rect width="360" height="480" fill="url(#g)"/>`
        + `<circle cx="270" cy="120" r="90" fill="#ffffff" opacity="0.12"/>`
        + `<circle cx="80" cy="390" r="120" fill="#000000" opacity="0.18"/>`
        + `<text x="28" y="440" font-family="Arial" font-size="30" font-weight="700" fill="#ffffff" opacity="0.85">${label}</text>`
        + `</svg>`,
    );

const avatar = (letter: string, color: string) =>
    svgUri(
        `<svg xmlns="http://www.w3.org/2000/svg" width="96" height="96"><rect width="96" height="96" fill="${color}"/>`
        + `<text x="48" y="62" text-anchor="middle" font-family="Arial" font-size="42" font-weight="700" fill="#ffffff">${letter}</text></svg>`,
    );

const JOJO_ID = 'demo-admin';

export function createDemoAdminApi(): AdminApi {
    let account: AdminAccount = {
        id: JOJO_ID,
        email: 'jojo@gmail.com',
        username: 'jojo',
        bio: 'Bienvenue dans mon espace privé ✨ Nouvelles vidéos chaque semaine.',
        avatarUrl: avatar('J', '#b45309'),
        role: 'admin',
    };

    const members: AdminMember[] = [
        { id: 'm1', email: 'awa@example.com', username: 'awa.k', avatarUrl: avatar('A', '#7c3aed'), createdAt: ago(40 * DAY), plan: 'premium', expiresAt: later(21 * DAY), isBlocked: false },
        { id: 'm2', email: 'kofi@example.com', username: 'kofi_228', avatarUrl: avatar('K', '#0f766e'), createdAt: ago(25 * DAY), plan: 'standard', expiresAt: later(9 * DAY), isBlocked: false },
        { id: 'm3', email: 'mariam@example.com', username: 'mariam.d', avatarUrl: null, createdAt: ago(12 * DAY), plan: 'none', expiresAt: ago(2 * DAY), isBlocked: false },
        { id: 'm4', email: 'yao@example.com', username: 'yao.officiel', avatarUrl: avatar('Y', '#be123c'), createdAt: ago(6 * DAY), plan: 'standard', expiresAt: later(24 * DAY), isBlocked: false },
        { id: 'm5', email: 'spam@example.com', username: 'promo_bot', avatarUrl: null, createdAt: ago(3 * DAY), plan: 'none', expiresAt: null, isBlocked: true },
        { id: 'm6', email: 'fatou@example.com', username: null, avatarUrl: null, createdAt: ago(5 * HOUR), plan: 'none', expiresAt: null, isBlocked: false },
    ];

    const post = (
        id: string,
        title: string,
        caption: string,
        visibility: AdminPost['visibility'],
        age: number,
        colors: [string, string],
        extra: Partial<AdminPost> = {},
    ): AdminPost => ({
        id,
        mediaType: 'video',
        imageUrl: null,
        title,
        caption,
        visibility,
        createdAt: ago(age),
        pinned: false,
        archived: false,
        commentsEnabled: true,
        objectPath: `${id}/video.mp4`,
        coverPath: `${id}/video.mp4.cover.webp`,
        videoUrl: null,
        coverUrl: cover(colors[0], colors[1], title),
        likeCount: 0,
        commentCount: 0,
        viewCount: 0,
        ...extra,
    });

    const photoArt = cover('#db2777', '#312e81', 'Photo');

    let posts: AdminPost[] = [
        post('p8', 'Portrait', 'Nouvelle photo 📸', 'members', 1 * DAY, ['#db2777', '#312e81'], { mediaType: 'photo', coverUrl: photoArt, imageUrl: photoArt, objectPath: 'p8/photo.jpg', likeCount: 73, viewCount: 205 }),
        post('p1', 'Bienvenue', 'Ma toute première vidéo pour vous 💛 Abonnez-vous pour ne rien rater.', 'public', 30 * DAY, ['#f59e0b', '#7c2d12'], { pinned: true, likeCount: 128, viewCount: 940 }),
        post('p2', 'Coulisses', 'Les coulisses du tournage de la semaine.', 'members', 2 * DAY, ['#7c3aed', '#1e1b4b'], { likeCount: 54, viewCount: 310 }),
        post('p3', 'Exclusif', 'Réservé à mes membres Premium. Merci pour votre soutien !', 'premium', 4 * DAY, ['#be123c', '#1f0a12'], { likeCount: 37, viewCount: 122 }),
        post('p4', 'Session live', 'Replay de la session live de dimanche.', 'members', 7 * DAY, ['#0f766e', '#042f2e'], { likeCount: 61, viewCount: 280, commentsEnabled: false }),
        post('p5', 'Bonus', 'Petit bonus pour bien commencer la semaine.', 'public', 9 * DAY, ['#2563eb', '#0b1220'], { likeCount: 92, viewCount: 700 }),
        post('p6', 'Questions', 'Je réponds à vos questions en commentaire 👇', 'members', 12 * DAY, ['#ca8a04', '#1c1917'], { likeCount: 45, viewCount: 260 }),
        post('p7', 'Ancienne vidéo', 'Une ancienne vidéo mise de côté.', 'public', 60 * DAY, ['#475569', '#0f172a'], { archived: true, likeCount: 12, viewCount: 95 }),
    ];

    const story = (id: string, visibility: AdminStory['visibility'], age: number, colors: [string, string], viewCount: number): AdminStory => ({
        id,
        mediaType: 'photo',
        visibility,
        objectPath: `stories/${id}/photo.jpg`,
        url: cover(colors[0], colors[1], 'Story'),
        createdAt: ago(age),
        viewCount,
    });
    let stories: AdminStory[] = [
        story('s1', 'public', 6 * HOUR, ['#f59e0b', '#7c2d12'], 214),
        story('s2', 'premium', 2 * HOUR, ['#be123c', '#1f0a12'], 31),
    ];

    const comments: Record<string, AdminComment[]> = {};
    const user = (member: AdminMember) => ({ id: member.id, username: member.username, avatarUrl: member.avatarUrl, isAdmin: false });
    const jojo = () => ({ id: JOJO_ID, username: account.username, avatarUrl: account.avatarUrl, isAdmin: true });
    const addSeed = (postId: string, author: AdminMember | null, body: string, age: number, parentId: string | null = null, hidden = false) => {
        const comment: AdminComment = {
            id: nextId('c'),
            parentId,
            body,
            createdAt: ago(age),
            hidden,
            mine: author === null,
            user: author ? user(author) : jojo(),
        };
        (comments[postId] = comments[postId] ?? []).push(comment);
        return comment;
    };
    const first = addSeed('p1', members[0], 'Trop hâte de voir la suite !! 🔥', 20 * DAY);
    addSeed('p1', null, 'Merci Awa 💛 ça arrive très vite', 19 * DAY, first.id);
    addSeed('p1', members[1], 'Magnifique vidéo', 10 * DAY);
    addSeed('p1', members[4], 'Gagnez de l’argent facilement, cliquez ici !!!', 3 * DAY, null, true);
    addSeed('p2', members[3], 'On veut plus de coulisses 😍', 1 * DAY);
    addSeed('p2', members[1], 'Top', 20 * HOUR);
    addSeed('p6', members[0], 'Tu tournes avec quel téléphone ?', 5 * DAY);
    addSeed('p6', members[3], 'Prochaine vidéo quand ?', 2 * DAY);

    const likes = (postId: string): PostLike[] => {
        const total = posts.find((item) => item.id === postId)?.likeCount ?? 0;
        return members.slice(0, Math.min(members.length, total)).map((member, index) => ({
            userId: member.id,
            username: member.username,
            avatarUrl: member.avatarUrl,
            createdAt: ago((index + 1) * 7 * HOUR),
        }));
    };

    const messages: Record<string, ChatMessage[]> = {
        m1: [
            { id: nextId('d'), body: 'Coucou Jojo ! J’adore ta dernière vidéo 😍', fromAdmin: false, createdAt: ago(5 * HOUR), readAt: ago(4 * HOUR) },
            { id: nextId('d'), body: 'Merci beaucoup Awa 💛', fromAdmin: true, createdAt: ago(4 * HOUR), readAt: ago(3 * HOUR) },
            { id: nextId('d'), body: 'Tu fais une vidéo sur ta routine ?', fromAdmin: false, createdAt: ago(12 * 60 * 1000), readAt: null },
        ],
        m2: [
            { id: nextId('d'), body: 'Salut, mon paiement est passé ?', fromAdmin: false, createdAt: ago(2 * HOUR), readAt: null },
            { id: nextId('d'), body: 'Merci !', fromAdmin: false, createdAt: ago(110 * 60 * 1000), readAt: null },
        ],
        m4: [
            { id: nextId('d'), body: 'Bonne soirée Jojo', fromAdmin: false, createdAt: ago(20 * HOUR), readAt: ago(19 * HOUR) },
            { id: nextId('d'), body: 'Bonne soirée à toi aussi 🙏', fromAdmin: true, createdAt: ago(19 * HOUR), readAt: ago(18 * HOUR) },
        ],
    };

    const recount = (postId: string) => {
        posts = posts.map((item) => item.id === postId
            ? { ...item, commentCount: (comments[postId] ?? []).filter((comment) => !comment.hidden).length }
            : item);
    };
    posts.forEach((item) => recount(item.id));

    const order = (list: AdminPost[]) =>
        [...list].sort((a, b) => Number(b.pinned) - Number(a.pinned) || b.createdAt.localeCompare(a.createdAt));

    return {
        demo: true,
        async getAccount() { await wait(); return { ...account }; },
        async updateProfile(username, bio, avatarUrl) {
            await wait();
            if (username !== null) {
                const clean = username.trim().toLowerCase();
                if (!/^[a-z0-9._]{3,30}$/.test(clean)) throw new Error('Username must be 3 to 30 characters: lowercase letters, digits, dots and underscores');
                if (members.some((member) => member.username === clean)) throw Object.assign(new Error('This username is already taken'), { code: '23505' });
                account = { ...account, username: clean };
            }
            if (bio !== null) account = { ...account, bio: bio.trim().slice(0, 150) };
            if (avatarUrl !== null) account = { ...account, avatarUrl: avatarUrl || null };
            return { ...account };
        },
        async uploadAvatar(file) {
            await wait(400);
            return URL.createObjectURL(file);
        },
        async listPosts() { await wait(); return order(posts); },
        async createPost({ mediaType, media, cover: coverFile, title, caption, visibility, onProgress }) {
            const total = media.size + (coverFile?.size ?? 0);
            for (let step = 1; step <= 10; step++) {
                await wait(120);
                onProgress((total * step) / 10, total);
            }
            const url = URL.createObjectURL(media);
            const photo = mediaType === 'photo';
            posts = [{
                ...post(nextId('p'), title, caption, visibility, 0, ['#f59e0b', '#312e81']),
                mediaType,
                coverUrl: photo || !coverFile ? url : URL.createObjectURL(coverFile),
                videoUrl: photo ? null : url,
                imageUrl: photo ? url : null,
            }, ...posts];
        },
        async listStories() { await wait(); return [...stories]; },
        async createStory({ file, mediaType, visibility, onProgress }) {
            for (let step = 1; step <= 5; step++) {
                await wait(120);
                onProgress((file.size * step) / 5, file.size);
            }
            stories = [...stories, { ...story(nextId('s'), visibility, 0, ['#f59e0b', '#312e81'], 0), mediaType, url: URL.createObjectURL(file) }];
        },
        async deleteStory(target) {
            await wait();
            stories = stories.filter((item) => item.id !== target.id);
        },
        async updatePost(id, changes) {
            await wait();
            posts = posts.map((item) => item.id === id ? {
                ...item,
                ...(changes.title !== undefined ? { title: changes.title } : {}),
                ...(changes.caption !== undefined ? { caption: changes.caption } : {}),
                ...(changes.visibility !== undefined ? { visibility: changes.visibility } : {}),
                ...(changes.pinned !== undefined ? { pinned: changes.pinned } : {}),
                ...(changes.archived !== undefined ? { archived: changes.archived } : {}),
                ...(changes.commentsEnabled !== undefined ? { commentsEnabled: changes.commentsEnabled } : {}),
            } : item);
        },
        async deletePost(target) {
            await wait();
            posts = posts.filter((item) => item.id !== target.id);
            return null;
        },
        async postLikes(id) { await wait(); return likes(id); },
        async listComments(postId) { await wait(); return [...(comments[postId] ?? [])]; },
        async reply(postId, body, parentId) {
            await wait();
            const rootId = parentId
                ? (comments[postId] ?? []).find((comment) => comment.id === parentId)?.parentId ?? parentId
                : null;
            const comment = addSeed(postId, null, body.trim(), 0, rootId);
            recount(postId);
            return comment;
        },
        async setCommentHidden(id, hidden) {
            await wait();
            for (const postId of Object.keys(comments)) {
                comments[postId] = comments[postId].map((comment) => comment.id === id ? { ...comment, hidden } : comment);
                recount(postId);
            }
        },
        async deleteComment(id) {
            await wait();
            for (const postId of Object.keys(comments)) {
                comments[postId] = comments[postId].filter((comment) => comment.id !== id && comment.parentId !== id);
                recount(postId);
            }
        },
        async members(search) {
            await wait();
            const needle = search.trim().toLowerCase();
            return members.filter((member) => !needle
                || (member.email ?? '').toLowerCase().includes(needle)
                || (member.username ?? '').includes(needle));
        },
        async memberCount() { return members.length; },
        async setBlocked(userId, blocked) {
            await wait();
            const member = members.find((item) => item.id === userId);
            if (member) member.isBlocked = blocked;
        },
        async chatThreads() {
            await wait(150);
            const threads: ChatThread[] = Object.entries(messages).flatMap(([userId, list]) => {
                const member = members.find((item) => item.id === userId);
                const last = list[list.length - 1];
                if (!member || !last) return [];
                return [{
                    userId,
                    username: member.username,
                    avatarUrl: member.avatarUrl,
                    plan: member.plan,
                    lastBody: last.body,
                    lastAt: last.createdAt,
                    unread: list.filter((message) => !message.fromAdmin && !message.readAt).length,
                }];
            });
            return threads.sort((a, b) => b.lastAt.localeCompare(a.lastAt));
        },
        async chatMessages(userId) {
            await wait(150);
            const now = new Date().toISOString();
            messages[userId] = (messages[userId] ?? []).map((message) =>
                !message.fromAdmin && !message.readAt ? { ...message, readAt: now } : message);
            return [...messages[userId]];
        },
        async chatSend(userId, body) {
            await wait(150);
            const message: ChatMessage = { id: nextId('d'), body: body.trim(), fromAdmin: true, createdAt: new Date().toISOString(), readAt: null };
            messages[userId] = [...(messages[userId] ?? []), message];
            return message;
        },
        async chatUnread() {
            return Object.values(messages).reduce(
                (total, list) => total + list.filter((message) => !message.fromAdmin && !message.readAt).length, 0);
        },
    };
}
