import React, { useState } from 'react';
import { CATEGORIES } from '../game/engine';
import { AuthState, api } from '../api';
import { PayPalScriptProvider, PayPalButtons } from "@paypal/react-paypal-js";

interface CategorySelectProps {
    onSelect: (category: keyof typeof CATEGORIES | 'Custom') => void;
    onSelectCustom?: (pack: any) => void;
    auth?: AuthState | null;
    onLogin?: (email: string, name?: string) => Promise<void>;
    onLogout?: () => void;
    onRefreshAuth?: () => Promise<void>;
}

const CategorySelect: React.FC<CategorySelectProps> = ({
    onSelect, onSelectCustom, auth, onLogin, onLogout, onRefreshAuth
}) => {
    const [email, setEmail] = useState('');
    const [name, setName] = useState('');
    const [customTopic, setCustomTopic] = useState('');
    const [isGenerating, setIsGenerating] = useState(false);
    const [isLoggingIn, setIsLoggingIn] = useState(false);

    const handleLogin = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!email.trim() || !onLogin) return;
        setIsLoggingIn(true);
        try {
            await onLogin(email, name);
        } finally {
            setIsLoggingIn(false);
        }
    };

    const handleGenerate = async () => {
        if (!customTopic.trim() || !onSelectCustom) return;
        setIsGenerating(true);
        try {
            const pack = await api.generatePack(customTopic, 'easy');
            onSelectCustom(pack);
        } catch (error: any) {
            console.error("Failed to generate pack:", error);
            // Show alert without crashing
            alert(error.response?.data?.error || "Failed to generate pack. Check console.");
        } finally {
            setIsGenerating(false);
        }
    };

    return (
        <div className="flex flex-col items-center justify-center min-h-screen p-6 bg-[#0a0f14] py-12">
            <div className="max-w-md w-full bg-slate-900/50 backdrop-blur-xl p-8 rounded-[2rem] border border-slate-700/50 shadow-2xl">
                <div className="text-center mb-8">
                    <h1 className="text-4xl font-black bg-gradient-to-br from-blue-400 to-emerald-400 bg-clip-text text-transparent mb-2">
                        Balloon Pop
                    </h1>
                    <p className="text-slate-400 font-medium tracking-tight uppercase text-xs">
                        Select an English Category
                    </p>
                </div>

                {/* Authentication Section */}
                <div className="mb-8 p-4 bg-slate-800/60 rounded-xl border border-slate-700/50">
                    {!auth ? (
                        <form onSubmit={handleLogin} className="flex flex-col gap-3">
                            <h3 className="text-sm font-bold text-white mb-1">Login / Register</h3>
                            <input
                                type="email"
                                placeholder="Email address"
                                className="w-full bg-slate-900 border border-slate-700 rounded-lg px-4 py-2 text-white text-sm focus:outline-none focus:border-blue-500"
                                value={email}
                                onChange={e => setEmail(e.target.value)}
                                required
                            />
                            <input
                                type="text"
                                placeholder="Name (optional)"
                                className="w-full bg-slate-900 border border-slate-700 rounded-lg px-4 py-2 text-white text-sm focus:outline-none focus:border-blue-500"
                                value={name}
                                onChange={e => setName(e.target.value)}
                            />
                            <button
                                type="submit"
                                disabled={isLoggingIn}
                                className="w-full bg-blue-600 hover:bg-blue-500 text-white font-bold py-2 rounded-lg text-sm transition-colors"
                            >
                                {isLoggingIn ? 'Logging in...' : 'Sign In'}
                            </button>
                        </form>
                    ) : (
                        <div className="flex flex-col gap-2">
                            <div className="flex justify-between items-center">
                                <span className="text-sm font-bold text-emerald-400">Hi, {auth.user.name || auth.user.email}</span>
                                <button onClick={onLogout} className="text-xs text-slate-400 hover:text-white underline">Logout</button>
                            </div>
                            <div className="text-xs text-slate-300">
                                <span className="font-semibold">Subscription:</span> {auth.subscription ? auth.subscription.status : 'Free Plan'}
                            </div>
                            <div className="text-xs text-slate-300">
                                <span className="font-semibold">Quota:</span> {auth.quota ? Math.max(0, 50 - auth.quota.used) : 50} / 50 left
                            </div>
                            {!auth.subscription && (
                                <div className="mt-2 w-full">
                                    <PayPalScriptProvider options={{
                                        clientId: "ASTyK08YbhQWXRvd3SiMS0ImOqOVAL0LX0LH8-d2n1jusKTRZuOvqkTZD7rjYMPieJnt5GfqLJM2eWIb",
                                        components: "buttons",
                                        intent: "subscription",
                                        vault: true
                                    }}>
                                        <PayPalButtons
                                            createSubscription={(data, actions) => {
                                                // Replace with real PLAN ID after setting it up
                                                return actions.subscription.create({
                                                    plan_id: "P-7FA01860AT1138309NGSUWRI",
                                                    custom_id: auth.user.id
                                                });
                                            }}
                                            onApprove={async (data, actions) => {
                                                alert("Subscription successful! Plan activated.");
                                                // The backend webhook will handle the DB update, 
                                                // but we can refresh local auth state here:
                                                if (onRefreshAuth) onRefreshAuth();
                                            }}
                                            style={{ layout: "horizontal", color: "gold", shape: "pill", label: "subscribe" }}
                                        />
                                    </PayPalScriptProvider>
                                    <p className="text-[10px] text-slate-500 text-center mt-1">Upgrade to PRO ($1/mo) for AI capabilities</p>
                                </div>
                            )}
                        </div>
                    )}
                </div>

                {/* Predefined Categories */}
                <div className="flex flex-col gap-3 mb-8">
                    <h3 className="text-sm font-bold text-slate-400 uppercase tracking-widest pl-1">Standard (Free)</h3>
                    {(Object.keys(CATEGORIES) as Array<keyof typeof CATEGORIES>).map((cat) => (
                        <button
                            key={cat}
                            onClick={() => onSelect(cat)}
                            className="group relative flex items-center justify-between p-4 bg-slate-800/40 hover:bg-blue-600/20 rounded-xl border border-slate-700 hover:border-blue-500/50 transition-all duration-300"
                        >
                            <div className="flex items-center gap-4">
                                <span className="text-2xl filter drop-shadow-md group-hover:scale-110 transition-transform duration-300">
                                    {cat === 'Fruits' ? '🍎' : cat === 'Animals' ? '🐱' : '👩‍⚕️'}
                                </span>
                                <span className="text-lg font-bold text-white group-hover:text-blue-200">
                                    {cat}
                                </span>
                            </div>
                        </button>
                    ))}
                </div>

                {/* Custom AI Category */}
                <div className="flex flex-col gap-3">
                    <h3 className="text-sm font-bold text-amber-500 uppercase tracking-widest pl-1 flex items-center gap-2">
                        <span>✨</span> Custom Pack (AI)
                    </h3>
                    <div className="p-4 bg-slate-800/40 rounded-xl border border-slate-700 flex flex-col gap-3">
                        <input
                            type="text"
                            placeholder="e.g. Space, K-pop, Dinosaurs"
                            className="w-full bg-slate-900 border border-slate-700 rounded-lg px-4 py-3 text-white focus:outline-none focus:border-amber-500"
                            value={customTopic}
                            onChange={e => setCustomTopic(e.target.value)}
                            disabled={!auth?.subscription || isGenerating}
                        />
                        <button
                            onClick={handleGenerate}
                            disabled={!auth?.subscription || isGenerating || !customTopic.trim()}
                            className="w-full bg-amber-600 hover:bg-amber-500 disabled:bg-slate-700 disabled:text-slate-500 text-white font-bold py-3 rounded-lg transition-colors flex justify-center items-center gap-2"
                        >
                            {isGenerating ? (
                                <>
                                    <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                                    Generating...
                                </>
                            ) : (
                                auth?.subscription ? 'Generate & Play' : 'Requires PRO'
                            )}
                        </button>
                    </div>
                </div>

                <p className="mt-8 text-center text-slate-500 text-xs font-medium">
                    Use your hands to pop balloons and learn English!
                </p>
            </div>
        </div>
    );
};

export default CategorySelect;
