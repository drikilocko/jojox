// A refresh re-signs every media URL, which would make players and images reload.
// For 30 minutes (signed URLs last one hour) the first URL of a file is kept.
const KEEP_MS = 30 * 60 * 1000;
const seen = new Map<string, { url: string; at: number }>();

export const stableUrl = (url: string | null): string | null => {
    if (!url || !url.startsWith('http')) return url;
    const path = url.split('?')[0];
    const known = seen.get(path);
    if (known && Date.now() - known.at < KEEP_MS) return known.url;
    seen.set(path, { url, at: Date.now() });
    return url;
};
