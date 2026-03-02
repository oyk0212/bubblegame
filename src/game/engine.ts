export interface Balloon {
    id: number;
    word: string;
    isCorrect: boolean;
    lane: number;
    x: number;
    y: number;
    color: string;
}

export interface GameData {
    id: string;
    word: string;
    emoji: string;
}

export const CATEGORIES = {
    Fruits: [
        { id: '1', word: 'Apple', emoji: '🍎' },
        { id: '2', word: 'Banana', emoji: '🍌' },
        { id: '3', word: 'Grape', emoji: '🍇' },
        { id: '4', word: 'Orange', emoji: '🍊' },
        { id: '5', word: 'Strawberry', emoji: '🍓' },
        { id: '6', word: 'Watermelon', emoji: '🍉' },
        { id: '7', word: 'Peach', emoji: '🍑' },
        { id: '8', word: 'Mango', emoji: '🥭' },
        { id: '9', word: 'Pineapple', emoji: '🍍' },
        { id: '10', word: 'Cherry', emoji: '🍒' },
        { id: '11', word: 'Lemon', emoji: '🍋' },
        { id: '12', word: 'Avocado', emoji: '🥑' },
        { id: '13', word: 'Kiwi', emoji: '🥝' },
        { id: '14', word: 'Coconut', emoji: '🥥' },
        { id: '15', word: 'Blueberry', emoji: '🫐' }
    ],
    Animals: [
        { id: '1', word: 'Cat', emoji: '🐱' },
        { id: '2', word: 'Dog', emoji: '🐶' },
        { id: '3', word: 'Tiger', emoji: '🐯' },
        { id: '4', word: 'Elephant', emoji: '🐘' },
        { id: '5', word: 'Lion', emoji: '🦁' },
        { id: '6', word: 'Bear', emoji: '🐻' },
        { id: '7', word: 'Monkey', emoji: '🐵' },
        { id: '8', word: 'Rabbit', emoji: '🐰' },
        { id: '9', word: 'Pig', emoji: '🐷' },
        { id: '10', word: 'Cow', emoji: '🐮' },
        { id: '11', word: 'Horse', emoji: '🐴' },
        { id: '12', word: 'Frog', emoji: '🐸' },
        { id: '13', word: 'Penguin', emoji: '🐧' },
        { id: '14', word: 'Snake', emoji: '🐍' },
        { id: '15', word: 'Dolphin', emoji: '🐬' }
    ],
    Hospital: [
        { id: '1', word: 'Doctor', emoji: '👨‍⚕️' },
        { id: '2', word: 'Nurse', emoji: '👩‍⚕️' },
        { id: '3', word: 'Ambulance', emoji: '🚑' },
        { id: '4', word: 'Hospital', emoji: '🏥' },
        { id: '5', word: 'Medicine', emoji: '💊' },
        { id: '6', word: 'Syringe', emoji: '💉' },
        { id: '7', word: 'Stethoscope', emoji: '🩺' },
        { id: '8', word: 'Wheelchair', emoji: '🦽' },
        { id: '9', word: 'Pill', emoji: '💊' },
        { id: '10', word: 'Bandage', emoji: '🩹' },
        { id: '11', word: 'Thermometer', emoji: '🌡️' },
        { id: '12', word: 'X-Ray', emoji: '🩻' },
        { id: '13', word: 'Mask', emoji: '😷' }
    ]
};

const COLORS = ['#FF5252', '#448AFF', '#4CAF50', '#FFEB3B', '#E040FB', '#FF9800'];

export class GameEngine {
    public balloons: Balloon[] = [];
    public score = 0;
    public stage = 1;
    public target: GameData | null = null;
    public category: keyof typeof CATEGORIES | 'Custom' | null = null;
    public customPack: any = null;
    public timeLeft = 60;
    public isGameOver = false;

    private nextId = 0;
    private lastSpawnTime = 0;
    private readonly NUM_LANES = 5;
    private laneLastSpawn = new Array(5).fill(0);
    private spawnCountSinceCorrect = 0;

    constructor() {
        this.reset();
    }

    reset() {
        this.balloons = [];
        this.score = 0;
        this.stage = 1;
        this.timeLeft = 60;
        this.isGameOver = false;
        this.target = null;
        this.category = null;
        this.customPack = null;
        this.spawnCountSinceCorrect = 0;
    }

    startCategory(categoryName: keyof typeof CATEGORIES) {
        this.category = categoryName;
        this.customPack = null;
        this.selectNextTarget();
    }

    startCustomPack(pack: any) {
        this.category = 'Custom';
        this.customPack = pack;
        this.selectNextTarget();
    }

    selectNextTarget() {
        if (!this.category) return;

        if (this.category === 'Custom' && this.customPack) {
            const items = this.customPack.items;
            const chosen = items[Math.floor(Math.random() * items.length)];
            this.target = {
                id: chosen.word,
                word: chosen.word,
                emoji: chosen.emoji || '✨'
            };
        } else {
            const items = CATEGORIES[this.category as keyof typeof CATEGORIES];
            this.target = items[Math.floor(Math.random() * items.length)];
        }

        // Text-to-speech for the new target word
        if ('speechSynthesis' in window) {
            window.speechSynthesis.cancel();
            const utterance = new SpeechSynthesisUtterance(this.target.word);
            utterance.lang = 'en-US';
            utterance.rate = 0.9;
            window.speechSynthesis.speak(utterance);
        }
    }

    update(deltaTime: number) {
        if (this.isGameOver) return;

        this.timeLeft -= deltaTime / 1000;
        if (this.timeLeft <= 0) {
            this.timeLeft = 0;
            this.isGameOver = true;
            return;
        }

        // Reduced base speed from 0.8 to 0.4
        const speed = (0.4 + this.stage * 0.05) * (deltaTime / 16.6);

        // Update existing balloons
        this.balloons = this.balloons.filter(b => {
            b.y -= speed;
            return b.y > -100; // Keep slightly off screen
        });

        // Spawn new balloons
        const now = Date.now();
        // Increased base spawn delay from 1500 to 2500
        if (now - this.lastSpawnTime > 2500 / Math.sqrt(this.stage)) {
            this.spawnBalloon();
            this.lastSpawnTime = now;
        }
    }

    spawnBalloon() {
        if (!this.category || !this.target) return;

        // Pick a lane that hasn't spawned recently
        const availableLanes = [];
        const now = Date.now();
        for (let i = 0; i < this.NUM_LANES; i++) {
            if (now - this.laneLastSpawn[i] > 2000) {
                availableLanes.push(i);
            }
        }

        if (availableLanes.length === 0) return;
        const lane = availableLanes[Math.floor(Math.random() * availableLanes.length)];
        this.laneLastSpawn[lane] = now;

        let isCorrect = Math.random() > 0.7; // 30% chance for correct word

        this.spawnCountSinceCorrect++;
        if (this.spawnCountSinceCorrect >= 4) {
            isCorrect = true;
        }

        if (isCorrect) {
            this.spawnCountSinceCorrect = 0;
        }

        let word = '';

        if (isCorrect) {
            word = this.target.word;
        } else {
            if (this.category === 'Custom' && this.customPack) {
                const targetItem = this.customPack.items.find((i: any) => i.word === this.target?.word);
                if (targetItem && targetItem.distractors.length > 0) {
                    word = targetItem.distractors[Math.floor(Math.random() * targetItem.distractors.length)];
                } else {
                    word = "Random"; // Fallback
                }
            } else {
                const items = CATEGORIES[this.category as keyof typeof CATEGORIES];
                const distractors = items.filter(i => i.word !== this.target?.word);
                word = distractors[Math.floor(Math.random() * distractors.length)].word;
            }
        }

        this.balloons.push({
            id: this.nextId++,
            word,
            isCorrect,
            lane,
            x: (lane + 0.5) * (1 / this.NUM_LANES),
            y: 110, // Start below screen
            color: COLORS[Math.floor(Math.random() * COLORS.length)]
        });
    }

    popBalloon(id: number): boolean {
        if (this.isGameOver) return false;

        const index = this.balloons.findIndex(b => b.id === id);
        if (index === -1) return false;

        const balloon = this.balloons[index];
        this.balloons.splice(index, 1);

        if (balloon.isCorrect) {
            this.score += 10;
            // Decrease bonus time as stage increases (min 1 second)
            const popBonus = Math.max(1, 5 - (this.stage - 1) * 0.5);
            this.timeLeft += popBonus;

            // Advance stage every 50 points
            if (this.score >= this.stage * 50) {
                this.stage++;
                // Decrease stage clear bonus as stage increases (min 5 seconds)
                const stageBonus = Math.max(5, 20 - (this.stage - 1) * 2);
                this.timeLeft += stageBonus;
            }

            this.selectNextTarget();
            return true;
        } else {
            // Increase penalty as stage increases (e.g., stage 1: -2, stage 2: -4, stage 3: -6)
            const penalty = 2 + (this.stage - 1) * 2;
            this.score = Math.max(0, this.score - penalty);
            return false;
        }
    }
}
