import axios from 'axios';
import dotenv from 'dotenv';
dotenv.config();

const GLM_API_KEY = process.env.GLM_API_KEY || '54a3f46f7073497f83371a03c6a64835.66WN1uaMQzAJHTay';

async function test() {
    const prompt = `Generate a JSON object for a vocabulary learning game pack.
Topic: "공룡"
Level: "easy"
Rules:
- 15 items in the pack.
- Each item must have "word", "distractors", "hint", "tags", and "emoji".
- Strictly return only valid JSON without markdown wrapping.`;

    try {
        console.log("Calling API...");
        const res = await axios.post('https://open.bigmodel.cn/api/paas/v4/chat/completions', {
            model: 'glm-4.5-air',
            messages: [{ role: 'user', content: prompt }]
        }, {
            timeout: 15000,
            headers: {
                'Authorization': `Bearer ${GLM_API_KEY}`,
                'Content-Type': 'application/json'
            }
        });
        console.log("Success:", res.data.choices[0].message.content);
    } catch (e: any) {
        console.error("Error:", e.message);
        if (e.response) {
            console.error("Response data:", e.response.data);
        }
    }
}
test();
