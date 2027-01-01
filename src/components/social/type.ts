// Type scale of the user app: a display serif for headlines, Montserrat (set by LocalizedText
// from the font weight) for everything else.
import { Platform, TextStyle } from 'react-native';

export const SERIF: string | undefined = Platform.OS === 'web'
    ? "'Playfair Display', 'Iowan Old Style', 'Palatino Linotype', Georgia, serif"
    : undefined;

const serif = (size: number, lineHeight: number, fontWeight: TextStyle['fontWeight'] = '600'): TextStyle =>
    ({ fontFamily: SERIF, fontSize: size, lineHeight, fontWeight });

export const TYPE = {
    hero: serif(40, 46),
    display: serif(30, 37),
    title: serif(22, 29),
    heading: serif(18, 24),
    body: { fontSize: 15, lineHeight: 22, fontWeight: '400' } as TextStyle,
    caption: { fontSize: 12, lineHeight: 17, fontWeight: '500' } as TextStyle,
    /** Small spaced capitals above a title. */
    eyebrow: { fontSize: 11, lineHeight: 15, fontWeight: '600', letterSpacing: 2.4, textTransform: 'uppercase' } as TextStyle,
};
