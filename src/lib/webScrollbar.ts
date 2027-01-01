// Slim, discreet scrollbars on web: no white track, just a small rounded
// dash that fades in while scrolling or hovering.
const STYLE_ID = 'jojo-slim-scrollbar';

const CSS = `
* {
    scrollbar-width: thin;
    scrollbar-color: var(--jj-scroll, rgba(255, 255, 255, 0.22)) transparent;
}
*::-webkit-scrollbar {
    width: 4px;
    height: 4px;
    background: transparent;
}
*::-webkit-scrollbar-track,
*::-webkit-scrollbar-corner {
    background: transparent;
}
*::-webkit-scrollbar-thumb {
    background: var(--jj-scroll, rgba(255, 255, 255, 0.16));
    border-radius: 999px;
    min-height: 24px;
}
*:hover::-webkit-scrollbar-thumb {
    background: var(--jj-scroll-hover, rgba(255, 255, 255, 0.3));
}
*::-webkit-scrollbar-thumb:active {
    background: var(--jj-scroll-active, rgba(255, 255, 255, 0.45));
}
*::-webkit-scrollbar-button {
    display: none;
    width: 0;
    height: 0;
}
`;

export function installWebScrollbar(): void {
    if (typeof document === 'undefined' || document.getElementById(STYLE_ID)) return;
    const style = document.createElement('style');
    style.id = STYLE_ID;
    style.textContent = CSS;
    document.head.appendChild(style);
}
