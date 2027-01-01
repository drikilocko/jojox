// Video feed. Deployed with --no-verify-jwt: the optional user token is
// verified here (GET /auth/v1/user). Action "feed" (alias "public", used by
// the keepalive) returns {plan, isAdmin, videos:[...]}, pinned first then
// newest. Locked videos get no video URL and a generic title; their cover is
// still sent (blurred in the app). Archived posts and view counts are only
// returned to the admin. Photo posts have imageUrl instead of videoUrl. The
// response also lists the stories of the last 24 h (oldest first) and removes
// the files of expired or deleted stories in the background.

const corsHeaders = {
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

const jsonResponse = (body: Record<string, unknown>, status: number) =>
    new Response(JSON.stringify(body), {
        status,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });

const isRecord = (value: unknown): value is Record<string, unknown> =>
    typeof value === 'object' && value !== null && !Array.isArray(value);

const getSupabaseHeaders = (serviceRoleKey: string) => ({
    apikey: serviceRoleKey,
    Authorization: `Bearer ${serviceRoleKey}`,
    'Content-Type': 'application/json',
});

async function createSignedUrl(
    supabaseUrl: string,
    headers: ReturnType<typeof getSupabaseHeaders>,
    objectPath: string,
    expiresIn = 3600,
): Promise<string> {
    const encodedPath = objectPath.split('/').map(encodeURIComponent).join('/');
    const response = await fetch(
        `${supabaseUrl}/storage/v1/object/sign/vip-videos/${encodedPath}`,
        {
            method: 'POST',
            headers,
            body: JSON.stringify({ expiresIn }),
        },
    );
    if (!response.ok) throw new Error('Unable to sign a video library object.');

    const data: unknown = await response.json();
    if (!isRecord(data) || typeof data.signedURL !== 'string') {
        throw new Error('Invalid signed storage response.');
    }

    const signedPath = data.signedURL;
    if (signedPath.startsWith('http')) return signedPath;
    if (signedPath.startsWith('/storage/v1/')) return `${supabaseUrl}${signedPath}`;
    return `${supabaseUrl}/storage/v1${signedPath.startsWith('/') ? signedPath : `/${signedPath}`}`;
}

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** The signed-in user's id, or null (no token, publishable key, or invalid token). */
async function resolveUserId(request: Request, supabaseUrl: string, serviceRoleKey: string): Promise<string | null> {
    const header = request.headers.get('authorization') ?? '';
    const token = header.toLowerCase().startsWith('bearer ') ? header.slice(7).trim() : '';
    if (!token || token.startsWith('sb_') || token.split('.').length !== 3) return null;
    const apikey = request.headers.get('apikey') || Deno.env.get('SUPABASE_ANON_KEY') || serviceRoleKey;
    try {
        const response = await fetch(`${supabaseUrl}/auth/v1/user`, {
            headers: { apikey, Authorization: `Bearer ${token}` },
        });
        if (!response.ok) return null;
        const user: unknown = await response.json();
        return isRecord(user) && typeof user.id === 'string' && UUID_PATTERN.test(user.id) ? user.id : null;
    } catch {
        console.error('Unable to verify the user token for the video feed.');
        return null;
    }
}

const lockedTitle = (visibility: string) =>
    visibility === 'premium' ? 'Contenu Premium' : 'Contenu réservé aux membres';

const DAY_MS = 24 * 3600 * 1000;

const callRpc = (supabaseUrl: string, headers: ReturnType<typeof getSupabaseHeaders>, name: string, body: Record<string, unknown>) =>
    fetch(`${supabaseUrl}/rest/v1/rpc/${name}`, { method: 'POST', headers, body: JSON.stringify(body) });

/** Stories the caller may know about; an error never breaks the post feed. */
async function loadStories(supabaseUrl: string, headers: ReturnType<typeof getSupabaseHeaders>, userId: string | null) {
    try {
        const response = await callRpc(supabaseUrl, headers, 'vip_stories_for', { p_user_id: userId });
        if (!response.ok) throw new Error(`HTTP ${response.status}`);
        const rows: unknown = await response.json();
        if (!Array.isArray(rows)) throw new Error('Invalid response.');

        const stories = await Promise.all(rows.map(async (story) => {
            if (
                !isRecord(story)
                || typeof story.id !== 'string'
                || typeof story.objectPath !== 'string'
                || typeof story.createdAt !== 'string'
            ) return null;
            // A signed URL never outlives the story.
            const remaining = Math.floor((Date.parse(story.createdAt) + DAY_MS - Date.now()) / 1000);
            if (!(remaining > 0)) return null;
            const locked = story.canSee !== true;
            let url: string | null = null;
            if (!locked) {
                try {
                    url = await createSignedUrl(supabaseUrl, headers, story.objectPath, Math.min(3600, remaining));
                } catch {
                    console.error('Unable to sign a story file.');
                    return null;
                }
            }
            return {
                id: story.id,
                mediaType: story.mediaType === 'video' ? 'video' : 'photo',
                url,
                createdAt: story.createdAt,
                visibility: story.visibility,
                locked,
                seen: story.seen === true,
            };
        }));
        return stories.filter((story) => story !== null);
    } catch (error) {
        console.error('Unable to load the stories.', error);
        return [];
    }
}

/** Deletes expired stories, then removes the queued files through the Storage API. */
async function purgeStories(supabaseUrl: string, headers: ReturnType<typeof getSupabaseHeaders>) {
    try {
        const purge = await callRpc(supabaseUrl, headers, 'purge_old_stories', {});
        if (!purge.ok) return;
        const queued = await fetch(`${supabaseUrl}/rest/v1/vip_story_trash?select=object_path&limit=50`, { headers });
        if (!queued.ok) return;
        const rows: unknown = await queued.json();
        const paths = Array.isArray(rows)
            ? rows.flatMap((row) => isRecord(row) && typeof row.object_path === 'string' && row.object_path.startsWith('stories/')
                ? [row.object_path]
                : [])
            : [];
        if (paths.length === 0) return;
        const removal = await fetch(`${supabaseUrl}/storage/v1/object/vip-videos`, {
            method: 'DELETE',
            headers,
            body: JSON.stringify({ prefixes: paths }),
        });
        if (!removal.ok) {
            console.error('Unable to remove story files.', removal.status);
            return;
        }
        // Story paths only contain [A-Za-z0-9._/-] (checked by admin_create_story).
        const filter = encodeURIComponent(`(${paths.map((path) => `"${path}"`).join(',')})`);
        await fetch(`${supabaseUrl}/rest/v1/vip_story_trash?object_path=in.${filter}`, { method: 'DELETE', headers });
    } catch (error) {
        console.error('Unable to purge old stories.', error);
    }
}

Deno.serve(async (request) => {
    if (request.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
    if (request.method !== 'POST') return jsonResponse({ error: 'Method not allowed.' }, 405);

    const supabaseUrl = Deno.env.get('SUPABASE_URL')?.replace(/\/$/, '');
    const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
    if (!supabaseUrl || !serviceRoleKey) {
        return jsonResponse({ error: 'Video service is not configured.' }, 503);
    }

    let payload: unknown;
    try {
        payload = await request.json();
    } catch {
        return jsonResponse({ error: 'Invalid request body.' }, 400);
    }
    if (!isRecord(payload) || (payload.action !== 'feed' && payload.action !== 'public')) {
        return jsonResponse({ error: 'Invalid video access request.' }, 400);
    }

    const userId = await resolveUserId(request, supabaseUrl, serviceRoleKey);
    const headers = getSupabaseHeaders(serviceRoleKey);
    const feedResponse = await fetch(`${supabaseUrl}/rest/v1/rpc/vip_feed_for`, {
        method: 'POST',
        headers,
        body: JSON.stringify({ p_user_id: userId }),
    });
    if (!feedResponse.ok) {
        console.error('Unable to load the video feed.', feedResponse.status);
        return jsonResponse({ error: 'Unable to load videos.' }, 503);
    }

    const feed: unknown = await feedResponse.json();
    if (!isRecord(feed) || !Array.isArray(feed.videos)) {
        return jsonResponse({ error: 'Invalid video library response.' }, 502);
    }
    const isAdmin = feed.isAdmin === true;
    const plan = feed.plan === 'premium' || feed.plan === 'standard' ? feed.plan : 'none';

    const result = [];
    for (const video of feed.videos) {
        if (
            !isRecord(video)
            || typeof video.id !== 'string'
            || typeof video.title !== 'string'
            || typeof video.caption !== 'string'
            || typeof video.objectPath !== 'string'
            || (video.coverPath !== null && typeof video.coverPath !== 'string')
            || (video.visibility !== 'public' && video.visibility !== 'members' && video.visibility !== 'premium')
            || typeof video.createdAt !== 'string'
        ) {
            return jsonResponse({ error: 'Invalid video metadata.' }, 502);
        }

        const locked = video.canSee !== true;
        const photo = video.mediaType === 'photo';
        let coverUrl: string | null = null;
        let videoUrl: string | null = null;
        let imageUrl: string | null = null;
        try {
            if (typeof video.coverPath === 'string') {
                coverUrl = await createSignedUrl(supabaseUrl, headers, video.coverPath);
            }
            if (!locked) {
                const mediaUrl = await createSignedUrl(supabaseUrl, headers, video.objectPath);
                if (photo) {
                    // The sharp picture replaces the blurred teaser.
                    imageUrl = mediaUrl;
                    coverUrl = mediaUrl;
                } else {
                    videoUrl = mediaUrl;
                }
            }
        } catch {
            console.error('Unable to prepare a video library object.');
            return jsonResponse({ error: 'Unable to prepare a video for playback.' }, 503);
        }

        result.push({
            id: video.id,
            mediaType: photo ? 'photo' : 'video',
            title: locked ? lockedTitle(video.visibility) : video.title,
            caption: locked ? '' : video.caption,
            visibility: video.visibility,
            createdAt: video.createdAt,
            pinned: video.pinned === true,
            ...(isAdmin ? { archived: video.archived === true } : {}),
            commentsEnabled: video.commentsEnabled !== false,
            locked,
            videoUrl,
            coverUrl,
            imageUrl,
            likeCount: Number(video.likeCount) || 0,
            commentCount: Number(video.commentCount) || 0,
            viewCount: isAdmin ? Number(video.viewCount) || 0 : null,
            likedByMe: video.likedByMe === true,
            savedByMe: video.savedByMe === true,
        });
    }

    const stories = await loadStories(supabaseUrl, headers, userId);
    const purge = purgeStories(supabaseUrl, headers);
    const runtime = (globalThis as { EdgeRuntime?: { waitUntil(task: Promise<unknown>): void } }).EdgeRuntime;
    if (runtime) runtime.waitUntil(purge);
    else await purge;

    // "videos" stays before "stories": the keepalive looks for "videos":[.
    return jsonResponse({ plan, isAdmin, videos: result, stories }, 200);
});
