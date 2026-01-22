// Environment Variable Validation
// Validates all required environment variables on startup using Zod

import { z } from 'zod';

const envSchema = z.object({
    // Next.js
    NODE_ENV: z.enum(['development', 'production', 'test']).default('development'),

    // Supabase
    NEXT_PUBLIC_SUPABASE_URL: z.string().url(),
    NEXT_PUBLIC_SUPABASE_ANON_KEY: z.string().min(1),

    // Groq AI
    GROQ_API_KEY: z.string().min(1),

    // Twilio
    TWILIO_ACCOUNT_SID: z.string().min(1),
    TWILIO_AUTH_TOKEN: z.string().min(1),
    TWILIO_PHONE_NUMBER: z.string().min(1),
    NEXT_PUBLIC_TWILIO_PHONE_NUMBER: z.string().min(1),

    // Google OAuth
    GOOGLE_CLIENT_ID: z.string().min(1),
    GOOGLE_CLIENT_SECRET: z.string().min(1),
    GOOGLE_REDIRECT_URI: z.string().url(),

    // Cron
    CRON_SECRET: z.string().min(1).optional(),
});

export type Env = z.infer<typeof envSchema>;

let validatedEnv: Env | null = null;

/**
 * Validate and return environment variables
 * Throws an error if validation fails
 */
export function getEnv(): Env {
    if (validatedEnv) {
        return validatedEnv;
    }

    try {
        validatedEnv = envSchema.parse(process.env);
        return validatedEnv;
    } catch (error) {
        if (error instanceof z.ZodError) {
            const missingVars = error.issues.map(
                (err) => `  - ${err.path.join('.')}: ${err.message}`
            );

            console.error('❌ Environment variable validation failed:');
            console.error(missingVars.join('\n'));
            console.error('\nPlease check your .env.local file and ensure all required variables are set.');

            throw new Error('Environment validation failed. See console for details.');
        }
        throw error;
    }
}

/**
 * Validate environment variables on module load (server-side only)
 */
if (typeof window === 'undefined') {
    try {
        getEnv();
        console.log('✅ Environment variables validated successfully');
    } catch (error) {
        // Error already logged by getEnv()
        // In production, you might want to exit the process
        if (process.env.NODE_ENV === 'production') {
            process.exit(1);
        }
    }
}
