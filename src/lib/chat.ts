// Private messages with Jojo (DM). Messages are deleted by the server after 24 hours.
import { supabase, getErrorMessage } from './supabase';
import { isDemoGuest, isDemoMode, demoParam } from './demo';
import { SocialError } from './social';

export type ChatBlockReason = 'signin' | 'subscribe' | 'blocked';

export interface ChatMessage {
    id: string;
    body: string;
    fromAdmin: boolean;
    createdAt: string;
    readAt: string | null;
}

export interface ChatState {
    canChat: boolean;
    reason: ChatBlockReason | null;
    messages: ChatMessage[];
}

export const CHAT_MAX_LENGTH = 1000;
export const CHAT_POLL_MS = 5000;
export const CHAT_UNREAD_POLL_MS = 30000;

const isRecord = (value: unknown): value is Record<string, unknown> =>
    typeof value === 'object' && value !== null && !Array.isArray(value);

const parseMessage = (value: unknown): ChatMessage | null => {
    if (!isRecord(value) || typeof value.id !== 'string' || typeof value.body !== 'string') return null;
    return {
        id: value.id,
        body: value.body,
        fromAdmin: value.fromAdmin === true,
        createdAt: typeof value.createdAt === 'string' ? value.createdAt : new Date().toISOString(),
        readAt: typeof value.readAt === 'string' && value.readAt ? value.readAt : null,
    };
};

const reasonOf = (value: unknown): ChatBlockReason | null =>
    value === 'signin' || value === 'subscribe' || value === 'blocked' ? value : null;

const fail = (error: unknown): never => {
    const code = isRecord(error) && typeof error.code === 'string' ? error.code : null;
    throw new SocialError(getErrorMessage(error), code);
};

// ---------------------------------------------------------------- demo

const minutesAgo = (minutes: number) => new Date(Date.now() - minutes * 60000).toISOString();
let demoMessages: ChatMessage[] | null = null;
const demoStore = (): ChatMessage[] => (demoMessages ??= [
    { id: 'm1', body: 'Coucou 💜 merci pour ton abonnement !', fromAdmin: true, createdAt: minutesAgo(180), readAt: minutesAgo(170) },
    { id: 'm2', body: 'Merci Jojo ! J’adore tes vidéos 😍', fromAdmin: false, createdAt: minutesAgo(160), readAt: minutesAgo(150) },
    { id: 'm3', body: 'Une nouvelle vidéo arrive ce soir, reste connectée 😉', fromAdmin: true, createdAt: minutesAgo(12), readAt: null },
]);
const demoReason = (): ChatBlockReason | null =>
    isDemoGuest() ? 'signin'
        : demoParam('blocked') === '1' ? 'blocked'
            : demoParam('plan') === 'none' ? 'subscribe' : null;

// ---------------------------------------------------------------- API

export async function loadChat(): Promise<ChatState> {
    if (isDemoMode()) {
        const reason = demoReason();
        return { canChat: reason === null, reason, messages: reason ? [] : [...demoStore()] };
    }
    const { data, error } = await supabase.rpc('chat_my_messages');
    if (error) fail(error);
    if (!isRecord(data)) throw new SocialError('Invalid chat data.');
    const messages = Array.isArray(data.messages)
        ? data.messages.map(parseMessage).filter((message): message is ChatMessage => message !== null)
        : [];
    return { canChat: data.canChat === true, reason: reasonOf(data.reason), messages };
}

export async function sendChatMessage(body: string): Promise<ChatMessage> {
    if (isDemoMode()) {
        const message: ChatMessage = { id: `m-${Date.now()}`, body, fromAdmin: false, createdAt: new Date().toISOString(), readAt: null };
        demoStore().push(message);
        return message;
    }
    const { data, error } = await supabase.rpc('chat_send', { p_body: body });
    if (error) fail(error);
    const message = parseMessage(data);
    if (!message) throw new SocialError('Invalid response.');
    return message;
}

export async function chatUnreadCount(): Promise<number> {
    if (isDemoMode()) {
        return demoReason() ? 0 : demoStore().filter((message) => message.fromAdmin && !message.readAt).length;
    }
    const { data, error } = await supabase.rpc('chat_unread_count');
    if (error) fail(error);
    return typeof data === 'number' ? data : Number(data) || 0;
}

/** In demo mode opening the conversation marks Jojo's messages as read (the server does it in chat_my_messages). */
export const markDemoChatRead = () => {
    if (!isDemoMode()) return;
    const now = new Date().toISOString();
    demoStore().forEach((message) => {
        if (message.fromAdmin && !message.readAt) message.readAt = now;
    });
};
