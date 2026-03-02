import React, { useEffect, useRef, useState } from 'react';
import { GameEngine, CATEGORIES } from '../game/engine';
import { HandTracker, HandState } from '../vision/handTracker';

interface GameViewProps {
    category: keyof typeof CATEGORIES | 'Custom';
    customPack?: any;
    tracker: HandTracker;
    onBack: () => void;
}

const GameView: React.FC<GameViewProps> = ({ category, customPack, tracker, onBack }) => {
    const canvasRef = useRef<HTMLCanvasElement>(null);
    const videoRef = useRef<HTMLVideoElement>(null);
    const [engine] = useState(() => new GameEngine());
    const [loading, setLoading] = useState(true);
    const [score, setScore] = useState(0);
    const [stage, setStage] = useState(1);
    const [timeLeft, setTimeLeft] = useState(60);
    const [isGameOver, setIsGameOver] = useState(false);
    const [error, setError] = useState<string | null>(null);

    const requestRef = useRef<number | undefined>(undefined);
    const lastTimeRef = useRef<number | undefined>(undefined);
    const lastRenderedRef = useRef({ score: 0, stage: 1, timeLeft: 60, isGameOver: false });

    useEffect(() => {
        let active = true;

        const setup = async () => {
            try {
                await tracker.initialize();
                if (videoRef.current) {
                    const stream = await navigator.mediaDevices.getUserMedia({
                        video: {
                            facingMode: "user",
                            width: { ideal: 640 },
                            height: { ideal: 480 }
                        }
                    });
                    videoRef.current.srcObject = stream;
                    tracker.setVideo(videoRef.current);

                    videoRef.current.onloadedmetadata = () => {
                        if (active) {
                            setLoading(false);
                            if (category === 'Custom') {
                                engine.startCustomPack(customPack);
                            } else {
                                engine.startCategory(category);
                            }
                            requestRef.current = requestAnimationFrame(gameLoop);
                        }
                    };
                }
            } catch (err) {
                setError("Camera permission or initialization failed.");
                console.error(err);
            }
        };

        setup();

        return () => {
            active = false;
            if (requestRef.current) cancelAnimationFrame(requestRef.current);
            if (videoRef.current?.srcObject) {
                const stream = videoRef.current.srcObject as MediaStream;
                stream.getTracks().forEach(track => track.stop());
            }
        };
    }, [category]);

    const gameLoop = (time: number) => {
        if (lastTimeRef.current !== undefined && !engine.isGameOver) {
            const deltaTime = time - lastTimeRef.current;

            const handState = tracker.update();
            engine.update(deltaTime);

            // Hit testing
            // Removed pinch requirement to allow pure touch popping
            if (handState.cursor) {
                // Invert X because the video is mirrored horizontally
                const hitX = (1 - handState.cursor.x);
                const hitY = handState.cursor.y;
                engine.balloons.forEach(balloon => {
                    const dx = balloon.x - hitX;
                    const dy = (balloon.y / 100) - hitY;
                    const dist = Math.sqrt(dx * dx + dy * dy);
                    if (dist < 0.10) { // Increased hit radius for easier popping
                        engine.popBalloon(balloon.id);
                    }
                });
            }

            draw(handState);
        }

        // Optimize React rendering by only calling setState when values change
        const currentTl = Math.ceil(engine.timeLeft);
        if (engine.score !== lastRenderedRef.current.score) {
            setScore(engine.score);
            lastRenderedRef.current.score = engine.score;
        }
        if (engine.stage !== lastRenderedRef.current.stage) {
            setStage(engine.stage);
            lastRenderedRef.current.stage = engine.stage;
        }
        if (currentTl !== lastRenderedRef.current.timeLeft) {
            setTimeLeft(currentTl);
            lastRenderedRef.current.timeLeft = currentTl;
        }
        if (engine.isGameOver !== lastRenderedRef.current.isGameOver) {
            setIsGameOver(engine.isGameOver);
            lastRenderedRef.current.isGameOver = engine.isGameOver;
        }

        lastTimeRef.current = time;
        requestRef.current = requestAnimationFrame(gameLoop);
    };

    const draw = (handState: HandState) => {
        const canvas = canvasRef.current;
        if (!canvas) return;
        const ctx = canvas.getContext('2d');
        if (!ctx) return;

        ctx.clearRect(0, 0, canvas.width, canvas.height);

        // Draw video background
        if (videoRef.current) {
            ctx.save();
            ctx.scale(-1, 1); // Mirror
            ctx.translate(-canvas.width, 0);
            ctx.globalAlpha = 0.4;
            ctx.drawImage(videoRef.current, 0, 0, canvas.width, canvas.height);
            ctx.restore();
        }

        // Draw balloons
        engine.balloons.forEach(b => {
            const x = b.x * canvas.width;
            const y = (b.y / 100) * canvas.height;

            // Balloon body
            ctx.beginPath();
            ctx.fillStyle = b.color;
            ctx.ellipse(x, y, 65, 50, 0, 0, Math.PI * 2);
            ctx.fill();

            // Reflection
            ctx.beginPath();
            ctx.fillStyle = 'rgba(255, 255, 255, 0.3)';
            ctx.ellipse(x - 20, y - 20, 15, 15, Math.PI / 4, 0, Math.PI * 2);
            ctx.fill();

            // String
            ctx.beginPath();
            ctx.strokeStyle = '#fff';
            ctx.moveTo(x, y + 50);
            ctx.quadraticCurveTo(x + 5, y + 65, x, y + 80);
            ctx.stroke();

            // Word
            ctx.fillStyle = '#fff';
            ctx.shadowColor = 'rgba(0,0,0,0.5)';
            ctx.shadowBlur = 4;
            ctx.font = 'bold 18px Spline Sans';
            ctx.textAlign = 'center';
            ctx.fillText(b.word, x, y + 5);
            ctx.shadowBlur = 0;
        });

        // Draw Hand Cursor
        if (handState.cursor && !engine.isGameOver) {
            // Invert X for rendering
            const x = (1 - handState.cursor.x) * canvas.width;
            const y = handState.cursor.y * canvas.height;

            // Draw a Pin icon instead of a circle
            ctx.font = '50px sans-serif';
            ctx.textAlign = 'center';
            ctx.textBaseline = 'bottom';
            // Offset the pin emoji so its pointy tip aligns with the tracking coordinate
            ctx.fillText('📍', x + 5, y + 45);

            // Provide a visual ring effect to denote the hit area
            ctx.beginPath();
            ctx.arc(x, y, 30, 0, Math.PI * 2);
            ctx.strokeStyle = 'rgba(239, 68, 68, 0.6)'; // Reddish ring to match the pin vibe
            ctx.lineWidth = 2;
            ctx.stroke();
        }
    };

    // Format timer
    const formatTime = (seconds: number) => {
        const m = Math.floor(seconds / 60);
        const s = seconds % 60;
        return `${m}:${s.toString().padStart(2, '0')}`;
    };

    return (
        <div className="relative w-full h-screen bg-[#0a0f14] overflow-hidden">
            <video ref={videoRef} className="hidden" playsInline muted autoPlay />
            <canvas
                ref={canvasRef}
                width={window.innerWidth}
                height={window.innerHeight}
                className="absolute inset-0 w-full h-full"
            />

            {/* HUD */}
            <div className={`absolute top-0 inset-x-0 p-6 flex justify-between items-start z-20 pointer-events-none transition-opacity duration-500 ${isGameOver ? 'opacity-0' : 'opacity-100'}`}>
                <button
                    onClick={onBack}
                    className="pointer-events-auto flex items-center gap-2 px-5 py-3 bg-slate-900/80 backdrop-blur-md border border-slate-700 rounded-2xl text-white hover:bg-slate-800 transition-all font-bold shadow-lg"
                >
                    <span>Back</span>
                </button>

                <div className="flex flex-col items-end gap-3">
                    <div className={`px-6 py-2 bg-slate-900/80 backdrop-blur-md border rounded-2xl flex items-center gap-3 transition-colors ${timeLeft <= 10 ? 'border-red-500/80 shadow-[0_0_15px_rgba(239,68,68,0.5)]' : 'border-slate-700'}`}>
                        <span className={`text-3xl font-black tabular-nums tracking-tight ${timeLeft <= 10 ? 'text-red-400 animate-pulse' : 'text-slate-100'}`}>
                            {formatTime(timeLeft)}
                        </span>
                    </div>

                    <div className="flex gap-2">
                        <div className="px-5 py-2 bg-slate-900/80 backdrop-blur-md border border-slate-700 rounded-2xl text-white flex flex-col items-end">
                            <span className="text-slate-400 text-[10px] font-bold tracking-widest uppercase mb-0.5">Stage</span>
                            <span className="text-xl font-black text-emerald-400 leading-none">{stage}</span>
                        </div>
                        <div className="px-5 py-2 bg-slate-900/80 backdrop-blur-md border border-slate-700 rounded-2xl text-white flex flex-col items-end">
                            <span className="text-slate-400 text-[10px] font-bold tracking-widest uppercase mb-0.5">Score</span>
                            <div className="flex items-baseline gap-1">
                                <span className="text-xl font-black text-blue-400 leading-none">{score}</span>
                                <span className="text-slate-500 text-sm font-bold">/ {stage * 50}</span>
                            </div>
                        </div>
                    </div>
                </div>
            </div>

            {/* Target Image HUD */}
            {engine.target && !isGameOver && (
                <div className="absolute bottom-10 left-1/2 -translate-x-1/2 flex flex-col items-center gap-4 z-20 pointer-events-none">
                    <div className="bg-slate-900/90 backdrop-blur-xl p-8 rounded-[2.5rem] border-2 border-blue-500/50 shadow-[0_0_50px_rgba(59,130,246,0.2)] animate-pulse">
                        <div className="text-7xl mb-1 filter drop-shadow-lg">{engine.target.emoji}</div>
                    </div>
                </div>
            )}

            {/* Game Over Modal */}
            {isGameOver && (
                <div className="absolute inset-0 flex items-center justify-center bg-[#0a0f14]/80 backdrop-blur-lg z-50 p-6 animate-in fade-in duration-500">
                    <div className="bg-slate-900 border border-slate-700 p-12 rounded-[2.5rem] text-center max-w-sm w-full shadow-2xl relative overflow-hidden">
                        {/* Decorative background elements */}
                        <div className="absolute -top-24 -right-24 w-48 h-48 bg-blue-500/20 rounded-full blur-3xl"></div>
                        <div className="absolute -bottom-24 -left-24 w-48 h-48 bg-purple-500/20 rounded-full blur-3xl"></div>

                        <h2 className="text-5xl font-black text-white mb-2 relative z-10">Time's Up!</h2>
                        <p className="text-slate-400 font-medium mb-8 relative z-10">You did a great job.</p>

                        <div className="bg-slate-800/50 rounded-2xl p-6 mb-8 border border-slate-700/50 relative z-10">
                            <div className="text-slate-400 text-sm font-bold tracking-widest uppercase mb-1">Final Score</div>
                            <div className="text-6xl font-black text-blue-400 mb-4">{score}</div>

                            <div className="text-slate-400 text-sm font-bold tracking-widest uppercase mb-1">Stages Cleared</div>
                            <div className="text-3xl font-black text-emerald-400">{stage - 1}</div>
                        </div>

                        <div className="space-y-4 relative z-10">
                            <button
                                onClick={() => {
                                    engine.reset();
                                    if (category === 'Custom') {
                                        engine.startCustomPack(customPack);
                                    } else {
                                        engine.startCategory(category);
                                    }
                                    lastRenderedRef.current = { score: 0, stage: 1, timeLeft: 60, isGameOver: false };
                                    setScore(0);
                                    setStage(1);
                                    setTimeLeft(60);
                                    setIsGameOver(false);
                                }}
                                className="w-full py-4 bg-blue-600 text-white rounded-2xl font-bold hover:bg-blue-500 transition-all flex items-center justify-center gap-2 shadow-lg shadow-blue-500/25"
                            >
                                Play Again
                            </button>
                            <button
                                onClick={onBack}
                                className="w-full py-4 bg-slate-800 text-white rounded-2xl font-bold hover:bg-slate-700 transition-all flex items-center justify-center gap-2 border border-slate-700"
                            >
                                Home Menu
                            </button>
                        </div>
                    </div>
                </div>
            )}

            {loading && !error && (
                <div className="absolute inset-0 flex items-center justify-center bg-[#0a0f14]/80 backdrop-blur-lg z-50">
                    <div className="text-center">
                        <div className="w-16 h-16 border-4 border-blue-500 border-t-transparent rounded-full animate-spin mx-auto mb-6" />
                        <h2 className="text-2xl font-bold text-white mb-2">Loading AI Model</h2>
                        <p className="text-slate-400">Please wait while we prepare your hand tracking...</p>
                    </div>
                </div>
            )}

            {error && (
                <div className="absolute inset-0 flex items-center justify-center bg-[#0a0f14]/90 z-50 p-6">
                    <div className="bg-red-900/20 border border-red-500/50 p-10 rounded-3xl text-center max-w-sm">
                        <h2 className="text-2xl font-bold text-white mb-3">Camera Access Needed</h2>
                        <p className="text-slate-400 mb-8">{error}</p>
                        <button onClick={() => window.location.reload()} className="w-full py-4 bg-red-600 text-white rounded-2xl font-bold hover:bg-red-500 transition-all">
                            Try Again
                        </button>
                    </div>
                </div>
            )}
        </div>
    );
};

export default GameView;
