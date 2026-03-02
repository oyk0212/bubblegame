// Simple API client for backend
const API_URL = '/api';

export interface User {
    id: string;
    email: string;
    name: string;
}

export interface Quota {
    used: number;
    limit: number;
    resetAt: string;
}

export interface Subscription {
    id: string;
    status: string;
    currentPeriodEnd: string;
}

export interface AuthState {
    user: User | null;
    isSubscribed: boolean;
    quota: Quota | null;
    subscription: Subscription | null;
}

const getHeaders = () => {
    const userId = localStorage.getItem('userId');
    return {
        'Content-Type': 'application/json',
        'Bypass-Tunnel-Reminder': 'true',
        ...(userId ? { 'x-user-id': userId } : {})
    };
};

export const api = {
    login: async (email: string, name?: string) => {
        const res = await fetch(`${API_URL}/auth/login`, {
            method: 'POST',
            headers: getHeaders(),
            body: JSON.stringify({ email, name })
        });
        if (!res.ok) throw new Error('Login failed');
        const data = await res.json();
        localStorage.setItem('userId', data.user.id);
        return data.user;
    },

    logout: () => {
        localStorage.removeItem('userId');
    },

    getMe: async (): Promise<AuthState> => {
        const res = await fetch(`${API_URL}/me`, { headers: getHeaders() });
        if (!res.ok) throw new Error('Not logged in');
        const data = await res.json();
        return {
            user: data.user,
            isSubscribed: data.isSubscribed,
            subscription: data.subscription,
            quota: data.user.quotas || null
        };
    },

    generatePack: async (topic: string, level: string = 'easy') => {
        const res = await fetch(`${API_URL}/custom-pack/generate`, {
            method: 'POST',
            headers: getHeaders(),
            body: JSON.stringify({ topic, level })
        });
        const data = await res.json();
        if (!res.ok) {
            throw new Error(data.error || 'Failed to generate');
        }
        return data.pack;
    }
};
