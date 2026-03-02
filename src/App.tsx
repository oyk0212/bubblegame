import React, { useState, useEffect } from 'react';
import CategorySelect from './components/CategorySelect';
import GameView from './components/GameView';
import { CATEGORIES } from './game/engine';
import { HandTracker } from './vision/handTracker';
import { api, AuthState } from './api';

const App: React.FC = () => {
    const [selectedCategory, setSelectedCategory] = useState<keyof typeof CATEGORIES | 'Custom' | null>(null);
    const [customPack, setCustomPack] = useState<any>(null);
    const [tracker] = useState(() => new HandTracker());
    const [auth, setAuth] = useState<AuthState | null>(null);

    useEffect(() => {
        // Preload the AI model in the background
        tracker.initialize().catch(console.error);

        // Attempt to login using previous session
        const userId = localStorage.getItem('userId');
        if (userId) {
            api.getMe().then(setAuth).catch(() => localStorage.removeItem('userId'));
        }
    }, [tracker]);

    const handleLogin = async (email: string, name?: string) => {
        try {
            await api.login(email, name);
            const authState = await api.getMe();
            setAuth(authState);
        } catch (err) {
            console.error('Login failed', err);
            alert('Login failed. Please check backend.');
        }
    };

    const handleLogout = () => {
        api.logout();
        setAuth(null);
    };

    return (
        <div className="min-h-screen bg-[#0a0f14] text-white">
            {!selectedCategory ? (
                <CategorySelect
                    onSelect={setSelectedCategory}
                    onSelectCustom={(pack) => {
                        setCustomPack(pack);
                        setSelectedCategory('Custom');
                    }}
                    auth={auth}
                    onLogin={handleLogin}
                    onLogout={handleLogout}
                    onRefreshAuth={() => api.getMe().then(setAuth)}
                />
            ) : (
                <GameView
                    category={selectedCategory === 'Custom' ? 'Custom' : selectedCategory}
                    customPack={customPack}
                    tracker={tracker}
                    onBack={() => {
                        setSelectedCategory(null);
                        setCustomPack(null);
                    }}
                />
            )}
        </div>
    );
};

export default App;
