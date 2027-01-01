// Adults only (18+). The refusal is remembered per browser; demo mode stores nothing.
import { Platform } from 'react-native';
import { isDemoMode } from './demo';

export const MIN_AGE = 18;

const DENIED_KEY = '@jojo/age-denied';
/** Set when "No" was answered on arrival: the whole site is then closed, not only sign-up. */
const DENIED_SITE_KEY = '@jojo/age-denied-site';
const OK_KEY = '@jojo/age-ok';

const storage = (): Storage | null =>
    !isDemoMode() && Platform.OS === 'web' && typeof window !== 'undefined' ? window.localStorage : null;

const read = (key: string): boolean => {
    try {
        return storage()?.getItem(key) === '1';
    } catch {
        return false;
    }
};

const write = (key: string) => {
    try {
        storage()?.setItem(key, '1');
    } catch (error: unknown) {
        console.error('Unable to save the age answer.', error);
    }
};

export const isAgeDenied = (): boolean => read(DENIED_KEY);
export const isSiteDenied = (): boolean => read(DENIED_KEY) && read(DENIED_SITE_KEY);
export const isAgeConfirmed = (): boolean => read(OK_KEY);
export const confirmAge = () => write(OK_KEY);
export const denyAge = (wholeSite: boolean) => {
    write(DENIED_KEY);
    if (wholeSite) write(DENIED_SITE_KEY);
};

/** 'YYYY-MM-DD' when the three parts form a real past date, else null. */
export const isoBirthdate = (day: string, month: string, year: string): string | null => {
    const [d, m, y] = [Number(day), Number(month), Number(year)];
    if (!d || !m || y < 1900) return null;
    const date = new Date(y, m - 1, d);
    if (date.getFullYear() !== y || date.getMonth() !== m - 1 || date.getDate() !== d || date.getTime() > Date.now()) return null;
    return `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
};

export const ageOn = (birthdate: string, today = new Date()): number => {
    const [y, m, d] = birthdate.split('-').map(Number);
    const beforeBirthday = today.getMonth() + 1 < m || (today.getMonth() + 1 === m && today.getDate() < d);
    return today.getFullYear() - y - (beforeBirthday ? 1 : 0);
};
