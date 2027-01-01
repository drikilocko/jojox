// ?demo only: makes the member feed (Accueil, Reels, stories, comments) read the demo
// admin data, so publishing, editing, archiving and deleting show there at once.
import type { AdminApi, AdminComment } from '../../lib/adminSocial';
import { demoApi } from '../../lib/demo';
import type { VideoComment } from '../../lib/social';

export function connectDemoFeed(api: AdminApi): void {
    const liked = new Set<string>();
    const saved = new Set<string>();
    const toComment = ({ hidden, ...comment }: AdminComment): VideoComment => comment;
    const toggle = (set: Set<string>, id: string): boolean => {
        if (set.delete(id)) return false;
        set.add(id);
        return true;
    };

    const overrides: Partial<typeof demoApi> = {
        async loadFeed() {
            const [account, posts, stories] = await Promise.all([api.getAccount(), api.listPosts(), api.listStories()]);
            return {
                plan: 'premium',
                isAdmin: true,
                creator: { username: account.username ?? 'jojo', displayName: 'Jojo', avatarUrl: account.avatarUrl, bio: account.bio },
                videos: posts.map((post) => ({
                    id: post.id,
                    mediaType: post.mediaType,
                    imageUrl: post.imageUrl,
                    title: post.title,
                    caption: post.caption,
                    visibility: post.visibility,
                    createdAt: post.createdAt,
                    pinned: post.pinned,
                    archived: post.archived,
                    commentsEnabled: post.commentsEnabled,
                    locked: false,
                    videoUrl: post.videoUrl,
                    coverUrl: post.coverUrl,
                    likeCount: post.likeCount + (liked.has(post.id) ? 1 : 0),
                    commentCount: post.commentCount,
                    viewCount: post.viewCount,
                    likedByMe: liked.has(post.id),
                    savedByMe: saved.has(post.id),
                })),
                stories: stories.map((story) => ({
                    id: story.id,
                    mediaType: story.mediaType,
                    url: story.url,
                    createdAt: story.createdAt,
                    visibility: story.visibility,
                    locked: false,
                    seen: false,
                })),
            };
        },
        async toggleLike(id) {
            const on = toggle(liked, id);
            const post = (await api.listPosts()).find((item) => item.id === id);
            return { liked: on, likeCount: (post?.likeCount ?? 0) + (on ? 1 : 0) };
        },
        async toggleSave(id) {
            return { saved: toggle(saved, id) };
        },
        async savedIds() {
            return [...saved];
        },
        async likedIds() {
            return [...liked];
        },
        async listComments(id) {
            return (await api.listComments(id)).filter((comment) => !comment.hidden).map(toComment);
        },
        async addComment(id, body, parentId) {
            return toComment(await api.reply(id, body, parentId));
        },
        async deleteComment(id) {
            await api.deleteComment(id);
            return undefined;
        },
    };
    Object.assign(demoApi, overrides);
}
