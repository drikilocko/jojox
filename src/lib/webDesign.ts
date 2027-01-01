// Web-only design layer, injected once at startup: the Google Fonts of the editorial look and the
// CSS motion that React Native styles cannot express. Elements opt in with `fx('name')`
// (components/social/motion), which renders a data-fx attribute.
const FONT_ID = 'jojo-fonts';
const STYLE_ID = 'jojo-motion';

const FONT_URL = 'https://fonts.googleapis.com/css2?family=Playfair+Display:ital,wght@0,500;0,600;0,700;1,500&display=swap';

const CSS = `
@keyframes jj-spin { to { transform: rotate(360deg); } }
@keyframes jj-sheen { 0% { transform: translateX(-70%); } 60%, 100% { transform: translateX(70%); } }
@keyframes jj-shimmer { from { transform: translateX(-100%); } to { transform: translateX(100%); } }
@keyframes jj-breathe {
    0%, 100% { box-shadow: 0 0 0 0 color-mix(in srgb, var(--jj-mediaGold, #ecd8a6) 45%, transparent); }
    50% { box-shadow: 0 0 0 10px transparent; }
}
@keyframes jj-fade { from { opacity: 0; transform: translateY(8px); } }
@keyframes jj-rise { from { opacity: 0; transform: translateY(26px); } }
@keyframes jj-zoom { from { transform: scale(1.08); } }

[data-fx~="spin"] { animation: jj-spin 7s linear infinite; }

[data-fx~="sheen"] { overflow: hidden; }
[data-fx~="sheen"]::after {
    content: '';
    position: absolute;
    top: 0;
    bottom: 0;
    left: -50%;
    right: -50%;
    pointer-events: none;
    background: linear-gradient(112deg, transparent 40%,
        color-mix(in srgb, var(--jj-mediaGold, #ecd8a6) 24%, transparent) 50%, transparent 60%);
    animation: jj-sheen 6s ease-in-out infinite;
}

[data-fx~="shimmer"] { position: relative; overflow: hidden; }
[data-fx~="shimmer"]::after {
    content: '';
    position: absolute;
    inset: 0;
    background: linear-gradient(90deg, transparent,
        color-mix(in srgb, var(--jj-ink, #ffffff) 7%, transparent), transparent);
    animation: jj-shimmer 1.5s linear infinite;
}

[data-fx~="breathe"] { animation: jj-breathe 2.8s ease-out infinite; }
[data-fx~="fade"] { animation: jj-fade .34s ease-out backwards; }
[data-fx~="rise1"] { animation: jj-rise .7s cubic-bezier(.2, .7, .2, 1) backwards; }
[data-fx~="rise2"] { animation: jj-rise .7s cubic-bezier(.2, .7, .2, 1) .12s backwards; }
[data-fx~="rise3"] { animation: jj-rise .7s cubic-bezier(.2, .7, .2, 1) .24s backwards; }
[data-fx~="zoom"] { animation: jj-zoom 2.4s ease-out backwards; }

[data-fx~="press"] {
    transition-property: transform, opacity, filter !important;
    transition-duration: .18s !important;
}
[data-fx~="press"]:hover { filter: brightness(1.06); }
[data-fx~="press"]:active { transform: scale(.96); }

[data-fx~="field"] { transition: border-color .2s ease; }
[data-fx~="field"]:focus-within { border-color: var(--jj-accent, #dfc48f); }

@media (prefers-reduced-motion: reduce) {
    [data-fx], [data-fx]::after { animation: none !important; transition: none !important; }
    [data-fx~="sheen"]::after, [data-fx~="shimmer"]::after { display: none; }
}
`;

export function installWebDesign(): void {
    if (typeof document === 'undefined') return;
    if (!document.getElementById(FONT_ID)) {
        const preconnect = document.createElement('link');
        preconnect.rel = 'preconnect';
        preconnect.href = 'https://fonts.gstatic.com';
        preconnect.crossOrigin = 'anonymous';
        const fonts = document.createElement('link');
        fonts.id = FONT_ID;
        fonts.rel = 'stylesheet';
        fonts.href = FONT_URL;
        document.head.append(preconnect, fonts);
    }
    if (!document.getElementById(STYLE_ID)) {
        const style = document.createElement('style');
        style.id = STYLE_ID;
        style.textContent = CSS;
        document.head.appendChild(style);
    }
}
