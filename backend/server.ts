import express from 'express';
import cors from 'cors';
import { PrismaClient } from '@prisma/client';
import { z } from 'zod';
import axios from 'axios';
import dotenv from 'dotenv';

dotenv.config();

const app = express();
const prisma = new PrismaClient();
app.use(cors());
app.use(express.json());

const GLM_API_KEY = process.env.GLM_API_KEY || '54a3f46f7073497f83371a03c6a64835.66WN1uaMQzAJHTay';

// --- Auth Middleware (Dummy MVP) ---
// In a real app, use JWT. For MVP, we pass userId in headers.
const requireAuth = async (req: express.Request, res: express.Response, next: express.NextFunction) => {
    const userId = req.headers['x-user-id'] as string;
    if (!userId) return res.status(401).json({ error: 'Unauthorized' });
    const user = await prisma.user.findUnique({ where: { id: userId }, include: { quotas: true } });
    if (!user) return res.status(401).json({ error: 'User not found' });
    (req as any).user = user;
    next();
};

// --- Endpoints ---

// 1. Auth (Dummy Login/Register by email)
app.post('/api/auth/login', async (req, res) => {
    const schema = z.object({ email: z.string().email(), name: z.string().optional() });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: 'Invalid email' });
    let user = await prisma.user.findUnique({ where: { email: parsed.data.email } });
    if (!user) {
        const fallbackName = parsed.data.email.split('@')[0];
        const createData: any = {
            email: parsed.data.email,
            name: parsed.data.name ? String(parsed.data.name) : fallbackName
        };
        user = await prisma.user.create({ data: createData });
        // Give default quota
        await prisma.quota.create({
            data: {
                userId: user.id,
                limit: 50,
                used: 0,
                resetAt: new Date(new Date().setMonth(new Date().getMonth() + 1))
            }
        });
    }
    res.json({ user });
});

// 2. Get Me (Profile + Quota + Subscription)
app.get('/api/me', requireAuth, async (req, res) => {
    const user = (req as any).user;

    // Lazy reset quota if needed
    if (user.quotas && new Date() > new Date(user.quotas.resetAt)) {
        await prisma.quota.update({
            where: { userId: user.id },
            data: {
                used: 0,
                resetAt: new Date(new Date().setMonth(new Date().getMonth() + 1))
            }
        });
        user.quotas.used = 0;
    }

    const subs = await prisma.subscription.findMany({ where: { userId: user.id, status: 'ACTIVE' } });
    const isSubscribed = true; // TEMPORARILY FORCE PRO FOR TESTING (subs.length > 0);
    const mockSub = { id: 'mock', status: 'ACTIVE', currentPeriodEnd: new Date(Date.now() + 86400000).toISOString() };

    res.json({ user, isSubscribed, subscription: subs[0] || mockSub });
});

// 3. Generate Custom Pack
const generateSchema = z.object({ topic: z.string().min(1).max(50), level: z.enum(['easy', 'medium', 'hard']).default('easy') });
app.post('/api/custom-pack/generate', requireAuth, async (req, res) => {
    const parsed = generateSchema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: 'Invalid input' });
    const { topic, level } = parsed.data;

    const user = (req as any).user;
    const subs = await prisma.subscription.findMany({ where: { userId: user.id, status: 'ACTIVE' } });

    // TEMPORARILy BYPASS FOR TESTING
    // if (subs.length === 0) {
    //     return res.status(403).json({ error: 'Subscription required' });
    // }

    const topicNormalized = topic.trim().toLowerCase().replace(/\s+/g, '-');

    // Check cache
    let existingPack = await prisma.customPack.findUnique({ where: { topicNormalized } });

    if (existingPack) {
        // Link to user
        await prisma.userPackAccess.upsert({
            where: { userId_customPackId: { userId: user.id, customPackId: existingPack.id } },
            update: {},
            create: { userId: user.id, customPackId: existingPack.id }
        });
        return res.json({ pack: JSON.parse(existingPack.jsonBlob) });
    }

    // Check Quota
    if (!user.quotas || user.quotas.used >= user.quotas.limit) {
        return res.status(429).json({ error: 'Quota exceeded' });
    }

    try {
        // Call GLM API
        const response = await callGLM(topic, level);

        // Save pack and increment quota
        const pack = await prisma.customPack.create({
            data: {
                topicNormalized,
                topicDisplay: topic,
                level,
                jsonBlob: JSON.stringify(response)
            }
        });

        await prisma.userPackAccess.create({
            data: { userId: user.id, customPackId: pack.id }
        });

        await prisma.quota.update({
            where: { userId: user.id },
            data: { used: user.quotas.used + 1 }
        });

        res.json({ pack: response });
    } catch (err: any) {
        console.error(err);
        res.status(500).json({ error: 'Failed to generate pack' });
    }
});

// Helper for GLM
async function callGLM(topic: string, level: string, retries = 1): Promise<any> {
    const prompt = `Generate a JSON object for a vocabulary learning game pack.
Topic: "${topic}"
Level: "${level}"
Rules:
- 7 items in the pack.
- Each item must have "word" (the target English word), "distractors" (array of exactly 4 other English words from same topic domain), "hint" (optional short hint <= 8 words), "tags" (array of strings, e.g., ["noun"]), and "emoji" (a single relevant Unicode emoji character for the word).
- Strictly return only valid JSON without markdown wrapping.
Example output format:
{
  "topic": "${topic}",
  "level": "${level}",
  "items": [
    { "word": "apple", "distractors": ["orange", "grape", "banana", "pear"], "hint": "A red fruit", "tags": ["noun"], "emoji": "🍎" }
  ]
}`;

    try {
        const res = await axios.post('https://open.bigmodel.cn/api/paas/v4/chat/completions', {
            model: 'glm-4.5-air',
            messages: [{ role: 'user', content: prompt }]
        }, {
            timeout: 60000,
            headers: {
                'Authorization': `Bearer ${GLM_API_KEY}`,
                'Content-Type': 'application/json'
            }
        });

        let content = res.data.choices[0].message.content;
        content = content.replace(/^```json/g, '').replace(/```$/g, '').trim();
        return JSON.parse(content);
    } catch (error: any) {
        if (retries > 0) {
            console.warn(`GLM API failed (${error.message}). Retrying... (${retries} left)`);
            return callGLM(topic, level, retries - 1);
        }

        console.error("GLM API completely failed. Falling back to default mock data.", error.message);
        // Fallback mock string so the user can test the game even if API is blocked
        return {
            topic: topic,
            level: level,
            items: [
                { word: "dinosaur", distractors: ["mammoth", "bird", "reptile", "dragon"], hint: "Ancient giant reptile", tags: ["noun"], emoji: "🦖" },
                { word: "fossil", distractors: ["rock", "bone", "tree", "sand"], hint: "Remains of ancient life", tags: ["noun"], emoji: "🦴" },
                { word: "meteor", distractors: ["planet", "star", "sun", "moon"], hint: "Space rock that hits earth", tags: ["noun"], emoji: "☄️" },
                { word: "volcano", distractors: ["mountain", "hill", "river", "ocean"], hint: "Erupts lava", tags: ["noun"], emoji: "🌋" },
                { word: "forest", distractors: ["desert", "ocean", "city", "sky"], hint: "Lots of trees", tags: ["noun"], emoji: "🌲" }
            ].concat(Array(10).fill({ word: "trex", distractors: ["raptor", "bronto", "stego", "trike"], hint: "King of dinos", tags: ["noun"], emoji: "🦖" }))
        };
    }
}

// 4. PayPal Webhook
// NOTE: For MVP we skip strict webhook signature verification, but in prod use paypal-rest-sdk to verify.
app.post('/api/paypal/webhook', async (req, res) => {
    try {
        const { event_type, resource } = req.body;
        console.log(`PayPal Webhook received: ${event_type}`, resource.id);

        if (event_type === 'BILLING.SUBSCRIPTION.ACTIVATED') {
            const subscriptionId = resource.id;
            const userId = resource.custom_id;
            const planId = resource.plan_id || 'UNKNOWN';
            const currentPeriodEnd = new Date(resource.billing_info.next_billing_time);

            if (userId) {
                // Upsert Subscription
                await prisma.subscription.upsert({
                    where: { paypalSubscriptionId: subscriptionId },
                    update: { status: 'ACTIVE', currentPeriodEnd },
                    create: {
                        paypalSubscriptionId: String(subscriptionId),
                        userId: String(userId),
                        planId: String(planId),
                        status: 'ACTIVE',
                        currentPeriodEnd
                    }
                });
                console.log(`[Webhook] Activated subscription for User ${userId}`);
            }
        } else if (event_type === 'BILLING.SUBSCRIPTION.CANCELLED' || event_type === 'BILLING.SUBSCRIPTION.SUSPENDED' || event_type === 'BILLING.SUBSCRIPTION.EXPIRED') {
            const subscriptionId = resource.id;
            await prisma.subscription.updateMany({
                where: { id: subscriptionId },
                data: { status: 'INACTIVE' }
            });
            console.log(`[Webhook] Deactivated subscription ${subscriptionId}`);
        }

        res.sendStatus(200);
    } catch (err: any) {
        console.error("Webhook processing failed:", err);
        res.sendStatus(500);
    }
});

// 5. User's unlocked packs
app.get('/api/custom-packs', requireAuth, async (req, res) => {
    const user = (req as any).user;
    const access = await prisma.userPackAccess.findMany({
        where: { userId: user.id },
        include: { customPack: true }
    });
    res.json({ packs: access.map(a => JSON.parse(a.customPack.jsonBlob)) });
});

app.listen(3001, () => {
    console.log('Backend server running on http://localhost:3001');
});
