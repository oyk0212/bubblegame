import axios from 'axios';
import dotenv from 'dotenv';
import path from 'path';

// Load .env from backend root
dotenv.config({ path: path.join(__dirname, '../.env') });

const PAYPAL_CLIENT_ID = process.env.PAYPAL_CLIENT_ID;
const PAYPAL_CLIENT_SECRET = process.env.PAYPAL_CLIENT_SECRET;
const PAYPAL_API_BASE = 'https://api-m.sandbox.paypal.com';

async function getAccessToken() {
    const auth = Buffer.from(`${PAYPAL_CLIENT_ID}:${PAYPAL_CLIENT_SECRET}`).toString('base64');
    const response = await axios.post(`${PAYPAL_API_BASE}/v1/oauth2/token`, 'grant_type=client_credentials', {
        headers: {
            'Authorization': `Basic ${auth}`,
            'Content-Type': 'application/x-www-form-urlencoded'
        }
    });
    return response.data.access_token;
}

async function createProduct(token: string) {
    const productData = {
        name: 'Balloon Pop AI Pack Subscription',
        description: 'Monthly subscription for AI generated custom word packs',
        type: 'SERVICE',
        category: 'SOFTWARE'
    };

    try {
        const response = await axios.post(`${PAYPAL_API_BASE}/v1/catalogs/products`, productData, {
            headers: {
                'Authorization': `Bearer ${token}`,
                'Content-Type': 'application/json',
                'Prefer': 'return=representation'
            }
        });
        console.log(`✅ Product created: ${response.data.id}`);
        return response.data.id;
    } catch (err: any) {
        console.error("Failed to create product", err.response?.data || err.message);
        throw err;
    }
}

async function createPlan(token: string, productId: string) {
    const planData = {
        product_id: productId,
        name: 'AI Custom Pack Pro Plan',
        description: '$1 per month for up to 50 AI-generated custom packs',
        status: 'ACTIVE',
        billing_cycles: [
            {
                frequency: {
                    interval_unit: 'MONTH',
                    interval_count: 1
                },
                tenure_type: 'REGULAR',
                sequence: 1,
                total_cycles: 0,
                pricing_scheme: {
                    fixed_price: {
                        value: '1.00',
                        currency_code: 'USD'
                    }
                }
            }
        ],
        payment_preferences: {
            auto_bill_outstanding: true,
            setup_fee: {
                value: '0.00',
                currency_code: 'USD'
            },
            setup_fee_failure_action: 'CONTINUE',
            payment_failure_threshold: 3
        }
    };

    try {
        const response = await axios.post(`${PAYPAL_API_BASE}/v1/billing/plans`, planData, {
            headers: {
                'Authorization': `Bearer ${token}`,
                'Content-Type': 'application/json',
                'Prefer': 'return=representation'
            }
        });
        console.log(`✅ Plan created: ${response.data.id}`);
        return response.data;
    } catch (err: any) {
        console.error("Failed to create plan", err.response?.data || err.message);
        throw err;
    }
}

async function run() {
    if (!PAYPAL_CLIENT_ID || !PAYPAL_CLIENT_SECRET) {
        console.error("❌ PAYPAL_CLIENT_ID and PAYPAL_CLIENT_SECRET must be set in backend/.env");
        process.exit(1);
    }

    console.log("Authenticating with PayPal Sandbox...");
    const token = await getAccessToken();

    console.log("Creating Product...");
    const productId = await createProduct(token);

    console.log("Creating Billing Plan...");
    const plan = await createPlan(token, productId);

    console.log("\n🎉 Setup Complete!");
    console.log("-----------------------------------------");
    console.log(`Copy this PLAN ID: ${plan.id}`);
    console.log("Paste it in src/components/CategorySelect.tsx where 'P-YOUR_PLAN_ID_HERE' is written.");
    console.log("Also put YOUR_PAYPAL_CLIENT_ID in the same file for the <PayPalScriptProvider>.");
    console.log("-----------------------------------------");
}

run().catch(console.error);
