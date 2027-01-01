import { Platform } from 'react-native';

/** Opens the browser file picker. Resolves null when nothing was chosen or off the web. */
export function pickFile(accept: string): Promise<File | null> {
    if (Platform.OS !== 'web' || typeof document === 'undefined') return Promise.resolve(null);
    return new Promise((resolve) => {
        const input = document.createElement('input');
        input.type = 'file';
        input.accept = accept;
        input.onchange = () => resolve(input.files?.[0] ?? null);
        input.click();
    });
}
