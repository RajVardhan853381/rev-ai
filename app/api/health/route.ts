// Health Check API Route
// Verifies all service connections (Database, Groq, Twilio)

import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';
import Groq from 'groq-sdk';

export async function GET(request: NextRequest) {
    const services = {
        database: { status: 'unknown', message: '' },
        groq: { status: 'unknown', message: '' },
        twilio: { status: 'unknown', message: '' },
        environment: { status: 'unknown', message: '' },
    };

    // 1. Check Environment Variables
    try {
        const requiredVars = [
            'NEXT_PUBLIC_SUPABASE_URL',
            'NEXT_PUBLIC_SUPABASE_ANON_KEY',
            'GROQ_API_KEY',
            'TWILIO_ACCOUNT_SID',
            'TWILIO_AUTH_TOKEN',
            'TWILIO_PHONE_NUMBER',
        ];

        const missingVars = requiredVars.filter((v) => !process.env[v]);

        if (missingVars.length > 0) {
            services.environment.status = 'error';
            services.environment.message = `Missing: ${missingVars.join(', ')}`;
        } else {
            services.environment.status = 'ok';
            services.environment.message = 'All required variables set';
        }
    } catch (error) {
        services.environment.status = 'error';
        services.environment.message = error instanceof Error ? error.message : 'Unknown error';
    }

    // 2. Check Database Connection
    try {
        const supabase = createClient(
            process.env.NEXT_PUBLIC_SUPABASE_URL!,
            process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
        );

        const { data, error } = await supabase.from('settings').select('id').limit(1);

        if (error) {
            services.database.status = 'error';
            services.database.message = error.message;
        } else {
            services.database.status = 'ok';
            services.database.message = 'Connected';
        }
    } catch (error) {
        services.database.status = 'error';
        services.database.message = error instanceof Error ? error.message : 'Connection failed';
    }

    // 3. Check Groq API
    try {
        if (!process.env.GROQ_API_KEY) {
            throw new Error('GROQ_API_KEY not set');
        }

        const groq = new Groq({ apiKey: process.env.GROQ_API_KEY });

        // Make a minimal API call to verify connection
        const completion = await groq.chat.completions.create({
            model: 'mixtral-8x7b-32768',
            messages: [{ role: 'user', content: 'Hi' }],
            max_tokens: 5,
        });

        if (completion.choices[0]?.message?.content) {
            services.groq.status = 'ok';
            services.groq.message = 'API responding';
        } else {
            services.groq.status = 'error';
            services.groq.message = 'No response from API';
        }
    } catch (error) {
        services.groq.status = 'error';
        services.groq.message = error instanceof Error ? error.message : 'API call failed';
    }

    // 4. Check Twilio
    try {
        if (!process.env.TWILIO_ACCOUNT_SID || !process.env.TWILIO_AUTH_TOKEN) {
            throw new Error('Twilio credentials not set');
        }

        // Import Twilio SDK
        const twilio = await import('twilio');
        const client = twilio.default(
            process.env.TWILIO_ACCOUNT_SID,
            process.env.TWILIO_AUTH_TOKEN
        );

        // Verify credentials by fetching account info
        const account = await client.api.accounts(process.env.TWILIO_ACCOUNT_SID).fetch();

        if (account.sid) {
            services.twilio.status = 'ok';
            services.twilio.message = `Account: ${account.friendlyName || account.sid}`;
        } else {
            services.twilio.status = 'error';
            services.twilio.message = 'Invalid account';
        }
    } catch (error) {
        services.twilio.status = 'error';
        services.twilio.message = error instanceof Error ? error.message : 'Auth failed';
    }

    // Overall status
    const allOk = Object.values(services).every((s) => s.status === 'ok');
    const hasError = Object.values(services).some((s) => s.status === 'error');

    return NextResponse.json(
        {
            status: allOk ? 'healthy' : hasError ? 'unhealthy' : 'degraded',
            timestamp: new Date().toISOString(),
            services,
        },
        {
            status: allOk ? 200 : 503,
        }
    );
}
