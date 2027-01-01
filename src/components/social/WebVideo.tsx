import React, { useEffect, useRef } from 'react';
import { Image, StyleSheet, View } from 'react-native';
import { C, isWeb } from './theme';

interface WebVideoProps {
    src: string | null;
    poster: string | null;
    /** Plays while true, pauses otherwise. */
    playing: boolean;
    muted: boolean;
    fit?: 'cover' | 'contain';
    loop?: boolean;
    onPlay?: () => void;
    onEnded?: () => void;
    onProgress?: (ratio: number) => void;
}

/**
 * A <video> element on the web (the app runs there); elsewhere the cover only.
 * Taps are handled by the parent, on top of it.
 */
export const WebVideo: React.FC<WebVideoProps> = ({
    src, poster, playing, muted, fit = 'cover', loop = true, onPlay, onEnded, onProgress,
}) => {
    const ref = useRef<HTMLVideoElement | null>(null);

    useEffect(() => {
        const element = ref.current;
        if (!element) return;
        element.muted = muted;
        if (playing) {
            const attempt = element.play();
            // Browsers refuse sound without a gesture: fall back to muted playback.
            attempt?.catch(() => {
                element.muted = true;
                element.play().catch(() => undefined);
            });
        } else {
            element.pause();
        }
    }, [playing, muted, src]);

    if (!isWeb || !src) {
        return (
            <View style={[StyleSheet.absoluteFill, styles.fallback]}>
                {poster ? <Image source={{ uri: poster }} style={StyleSheet.absoluteFill} resizeMode={fit} /> : null}
            </View>
        );
    }

    return React.createElement('video', {
        ref,
        src,
        poster: poster ?? undefined,
        playsInline: true,
        loop,
        muted,
        preload: 'metadata',
        onPlay,
        onEnded,
        onTimeUpdate: onProgress
            ? (event: { currentTarget: HTMLVideoElement }) => {
                const { currentTime, duration } = event.currentTarget;
                if (duration > 0) onProgress(currentTime / duration);
            }
            : undefined,
        controls: false,
        disablePictureInPicture: true,
        controlsList: 'nodownload noplaybackrate',
        onContextMenu: (event: { preventDefault: () => void }) => event.preventDefault(),
        style: {
            position: 'absolute',
            inset: 0,
            width: '100%',
            height: '100%',
            objectFit: fit,
            backgroundColor: '#000',
        },
    });
};

const styles = StyleSheet.create({
    fallback: {
        backgroundColor: C.raised,
    },
});
