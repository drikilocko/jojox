// Site images live in Supabase Storage (public bucket `site-media`), not in the
// repository. To change one, upload a new file to the same path in Supabase.
const SUPABASE_URL = (process.env.EXPO_PUBLIC_SUPABASE_URL || 'https://vonmgzhzokkvppxhsncj.supabase.co').replace(/\/$/, '');

const siteMedia = (path: string) => ({ uri: `${SUPABASE_URL}/storage/v1/object/public/site-media/${path}` });

export const GATE_BG_IMAGE = siteMedia('backgrounds/gate.jpg');

export const PAYMENT_BG_IMAGE = siteMedia('backgrounds/payment.jpg');

export const VIDEO_BG_IMAGE = siteMedia('backgrounds/video.jpg');
