import { Platform } from 'react-native';

// On phones the browser zooms in when a text field gets focus (iOS Safari does
// it for any field under 16px). This keeps the page at its normal scale and
// scrolls the field to the middle of the visible area instead, above the
// keyboard.

const VIEWPORT = 'width=device-width, initial-scale=1, maximum-scale=1, viewport-fit=cover';
const KEYBOARD_DELAY_MS = 320;

const isTextField = (el: Element | null): el is HTMLElement => {
    if (!el) return false;
    if (el.tagName === 'TEXTAREA') return true;
    if (el.tagName !== 'INPUT') return false;
    const type = ((el as HTMLInputElement).type || 'text').toLowerCase();
    return !['button', 'checkbox', 'radio', 'range', 'file', 'submit', 'reset', 'color', 'image', 'hidden'].includes(type);
};

const centerOnScreen = (el: HTMLElement) => {
    if (document.activeElement !== el) return;
    el.scrollIntoView({ block: 'center', inline: 'nearest', behavior: 'smooth' });
};

export const installWebInputFocus = () => {
    if (Platform.OS !== 'web' || typeof document === 'undefined') return;

    let meta = document.querySelector<HTMLMetaElement>('meta[name="viewport"]');
    if (!meta) {
        meta = document.createElement('meta');
        meta.name = 'viewport';
        document.head.appendChild(meta);
    }
    meta.content = VIEWPORT;

    let timer: ReturnType<typeof setTimeout> | undefined;
    const schedule = (el: HTMLElement) => {
        if (timer) clearTimeout(timer);
        timer = setTimeout(() => centerOnScreen(el), KEYBOARD_DELAY_MS);
    };

    document.addEventListener('focusin', (event) => {
        const target = event.target as Element | null;
        if (isTextField(target)) schedule(target);
    });

    // The keyboard opening shrinks the visual viewport: re-center the field.
    window.visualViewport?.addEventListener('resize', () => {
        const active = document.activeElement;
        if (isTextField(active)) schedule(active);
    });
};
