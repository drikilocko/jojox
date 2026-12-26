// Second, independent keepalive for the Supabase free tier (the first one is
// .github/workflows/keepalive.yml). Vercel Cron calls this once a day (see
// vercel.json). It runs a real database query and checks that the payment
// and video functions answer. It uses only the public key the app ships with.

const TIMEOUT_MS = 20000;

const check = async (name, url, init, isOk) => {
    const started = Date.now();
    try {
        const response = await fetch(url, { ...init, signal: AbortSignal.timeout(TIMEOUT_MS) });
        const text = await response.text();
        const ok = response.ok && isOk(text);
        return { name, ok, status: response.status, ms: Date.now() - started };
    } catch (error) {
        return { name, ok: false, error: String(error && error.message ? error.message : error), ms: Date.now() - started };
    }
};

module.exports = async (req, res) => {
    // Vercel Cron sends "Authorization: Bearer <CRON_SECRET>" when that
    // variable is set on the project; refuse other callers in that case.
    const secret = process.env.CRON_SECRET;
    if (secret && req.headers.authorization !== `Bearer ${secret}`) {
        res.status(401).json({ ok: false });
        return;
    }

    const base = process.env.EXPO_PUBLIC_SUPABASE_URL || process.env.SUPABASE_URL;
    const key = process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY || process.env.SUPABASE_PUBLISHABLE_KEY;
    if (!base || !key) {
        res.status(500).json({ ok: false, error: 'Supabase URL or publishable key missing in Vercel env.' });
        return;
    }

    const post = (body) => ({
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
    });

    const results = await Promise.all([
        check('database', `${base}/rest/v1/vip_videos?select=id&limit=1`, { headers: { apikey: key } }, (t) => t.startsWith('[')),
        check('payment', `${base}/functions/v1/saspay-checkout`, post({ action: 'list-countries' }), (t) => t.includes('"countries":[{')),
        check('videos', `${base}/functions/v1/video-library`, post({ action: 'public' }), (t) => t.includes('"videos":')),
    ]);

    const ok = results.every((r) => r.ok);
    if (!ok) console.error('Keepalive check failed', JSON.stringify(results));
    res.setHeader('Cache-Control', 'no-store');
    res.status(ok ? 200 : 503).json({ ok, at: new Date().toISOString(), results });
};
