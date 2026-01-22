// AI Service for REV AI
// Handles conversation management with Groq AI and booking intent detection

import Groq from 'groq-sdk';
import { supabase } from '@/lib/supabase';
import type {
    ConversationMessage,
    AIResponse,
    BookingIntent,
    AIServiceError as AIServiceErrorType,
    AIServiceConfig
} from '@/types/ai';

// ============================================================================
// ERROR HANDLING
// ============================================================================

export class AIServiceError extends Error {
    constructor(
        message: string,
        public readonly code: 'GROQ_API_ERROR' | 'RETRY_EXHAUSTED' | 'INVALID_RESPONSE' | 'SETTINGS_ERROR',
        public readonly originalError?: unknown
    ) {
        super(message);
        this.name = 'AIServiceError';
    }
}

// ============================================================================
// GROQ CLIENT INITIALIZATION
// ============================================================================

let groqClient: Groq | null = null;

function getGroqClient(): Groq {
    if (!groqClient) {
        if (!process.env.GROQ_API_KEY) {
            throw new AIServiceError(
                'Missing GROQ_API_KEY environment variable',
                'GROQ_API_ERROR'
            );
        }
        groqClient = new Groq({
            apiKey: process.env.GROQ_API_KEY,
        });
    }
    return groqClient;
}

// ============================================================================
// CONFIGURATION
// ============================================================================

const DEFAULT_CONFIG: Required<AIServiceConfig> = {
    maxRetries: 3,
    retryDelayMs: 1000,
    model: 'mixtral-8x7b-32768',
};

// ============================================================================
// SYSTEM PROMPT GENERATION
// ============================================================================

async function generateSystemPrompt(): Promise<string> {
    try {
        // Fetch business settings from database
        const { data: settings, error } = await supabase
            .from('settings')
            .select('business_name, system_prompt, timezone')
            .single<Partial<{ business_name: string; system_prompt: string; timezone: string; }>>();

        if (error) {
            console.error('Error fetching settings:', error);
            throw new AIServiceError(
                'Failed to fetch business settings',
                'SETTINGS_ERROR',
                error
            );
        }

        const businessName = settings?.business_name || 'Your Business';
        const timezone = settings?.timezone || 'UTC';
        const customPrompt = settings?.system_prompt;

        // Get current time in the business timezone
        const currentTime = new Date().toLocaleString('en-US', {
            timeZone: timezone,
            year: 'numeric',
            month: 'long',
            day: 'numeric',
            hour: '2-digit',
            minute: '2-digit',
            hour12: true,
            timeZoneName: 'short',
        });

        // Build system prompt
        const systemPrompt = `${customPrompt || `You are a friendly, professional scheduler for ${businessName}.`}

CURRENT CONTEXT:
- Business: ${businessName}
- Current Time: ${currentTime}
- Timezone: ${timezone}

YOUR TASK:
You need to collect the following information from the user:
1. Name (their full name)
2. Service Interest (what service they want)
3. Desired Time (when they want to book)

CRITICAL OUTPUT RULES:
1. When having a general conversation or collecting information, respond in PLAIN TEXT only.
2. ONLY when the user has explicitly confirmed a specific time for booking, output a JSON object in this EXACT format:
   {
     "intent": "BOOK",
     "name": "Customer Name",
     "service": "Service Name",
     "time": "ISO_8601_DATETIME_STRING"
   }

IMPORTANT:
- Be conversational and friendly when chatting
- Ask follow-up questions to collect all required information
- Confirm details before outputting the booking JSON
- The "time" field MUST be a valid ISO 8601 datetime string
- Do NOT output JSON until you have all three pieces of information AND the user has confirmed

EXAMPLES:

User: "Hi, I'd like to book an appointment"
You: "Hello! I'd be happy to help you schedule an appointment with ${businessName}. May I have your name please?"

User: "It's John Doe"
You: "Great to meet you, John! What service are you interested in?"

User: "I need a consultation"
You: "Perfect! When would you like to schedule your consultation?"

User: "Tomorrow at 2pm would be great"
You: "Let me confirm - you'd like to book a consultation for tomorrow at 2:00 PM. Is that correct?"

User: "Yes, that works"
You: {"intent": "BOOK", "name": "John Doe", "service": "consultation", "time": "2026-01-23T14:00:00.000Z"}`;

        return systemPrompt;
    } catch (error) {
        if (error instanceof AIServiceError) {
            throw error;
        }
        throw new AIServiceError(
            'Failed to generate system prompt',
            'SETTINGS_ERROR',
            error
        );
    }
}

// ============================================================================
// RETRY UTILITY
// ============================================================================

async function withRetry<T>(
    fn: () => Promise<T>,
    maxRetries: number = DEFAULT_CONFIG.maxRetries,
    delayMs: number = DEFAULT_CONFIG.retryDelayMs
): Promise<T> {
    let lastError: unknown;

    for (let attempt = 0; attempt <= maxRetries; attempt++) {
        try {
            return await fn();
        } catch (error) {
            lastError = error;

            if (attempt < maxRetries) {
                // Exponential backoff
                const delay = delayMs * Math.pow(2, attempt);
                console.warn(`Attempt ${attempt + 1} failed, retrying in ${delay}ms...`, error);
                await new Promise(resolve => setTimeout(resolve, delay));
            }
        }
    }

    throw new AIServiceError(
        `Failed after ${maxRetries + 1} attempts`,
        'RETRY_EXHAUSTED',
        lastError
    );
}

// ============================================================================
// MAIN AI SERVICE FUNCTION
// ============================================================================

/**
 * Generate an AI response based on conversation history
 * 
 * @param history - Array of previous conversation messages
 * @param currentMessage - The current user message
 * @param config - Optional configuration overrides
 * @param leadId - Optional lead ID for logging
 * @returns AI response (either text or booking intent)
 */
export async function generateResponse(
    history: ConversationMessage[],
    currentMessage: string,
    config: AIServiceConfig = {},
    leadId?: string
): Promise<AIResponse> {
    const finalConfig = { ...DEFAULT_CONFIG, ...config };

    try {
        // Generate system prompt with current context
        const systemPrompt = await generateSystemPrompt();

        // Build messages array for Groq API
        const messages: Array<{ role: 'system' | 'user' | 'assistant'; content: string }> = [
            { role: 'system', content: systemPrompt },
            ...history.map(msg => ({
                role: msg.role as 'user' | 'assistant',
                content: msg.content,
            })),
            { role: 'user', content: currentMessage },
        ];

        // Call Groq API with retry logic
        const response = await withRetry(
            async () => {
                const client = getGroqClient();
                return await client.chat.completions.create({
                    model: finalConfig.model,
                    messages,
                    temperature: 0.7,
                    max_tokens: 1024,
                });
            },
            finalConfig.maxRetries,
            finalConfig.retryDelayMs
        );

        const assistantMessage = response.choices[0]?.message?.content;

        if (!assistantMessage) {
            throw new AIServiceError(
                'No response content from AI',
                'INVALID_RESPONSE'
            );
        }

        // Try to parse as JSON for booking intent
        const trimmed = assistantMessage.trim();
        let aiResponse: AIResponse;

        if (trimmed.startsWith('{') && trimmed.includes('"intent"')) {
            try {
                const parsed = JSON.parse(trimmed) as BookingIntent;

                // Validate booking intent structure
                if (
                    parsed.intent === 'BOOK' &&
                    typeof parsed.name === 'string' &&
                    typeof parsed.service === 'string' &&
                    typeof parsed.time === 'string'
                ) {
                    aiResponse = {
                        type: 'booking',
                        data: parsed,
                    };
                } else {
                    aiResponse = {
                        type: 'text',
                        content: assistantMessage,
                    };
                }
            } catch (parseError) {
                // Not valid JSON, treat as text
                console.warn('Failed to parse potential booking JSON:', parseError);
                aiResponse = {
                    type: 'text',
                    content: assistantMessage,
                };
            }
        } else {
            // Return as plain text response
            aiResponse = {
                type: 'text',
                content: assistantMessage,
            };
        }

        // Log AI decision to database for debugging
        await logAIDecision(
            leadId || null,
            history,
            currentMessage,
            aiResponse,
            finalConfig.model
        );

        return aiResponse;

    } catch (error) {
        // Re-throw AIServiceError instances
        if (error instanceof AIServiceError) {
            throw error;
        }

        // Wrap other errors
        console.error('AI service error:', error);
        throw new AIServiceError(
            'Failed to generate AI response',
            'GROQ_API_ERROR',
            error
        );
    }
}

/**
 * Log AI decision to database for debugging
 */
async function logAIDecision(
    leadId: string | null,
    inputHistory: ConversationMessage[],
    inputMessage: string,
    output: AIResponse,
    model: string
): Promise<void> {
    try {
        // Use createClient to avoid type inference issues
        const { createClient } = await import('@supabase/supabase-js');
        const untypedSupabase = createClient(
            process.env.NEXT_PUBLIC_SUPABASE_URL!,
            process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
        );

        await untypedSupabase.from('ai_logs').insert({
            lead_id: leadId,
            input_history: inputHistory as unknown as Record<string, unknown>,
            input_message: inputMessage,
            output_type: output.type,
            output_content: output.type === 'text' ? output.content : JSON.stringify(output.data),
            model,
        });
    } catch (error) {
        // Don't fail the request if logging fails
        console.error('Failed to log AI decision:', error);
    }
}

// ============================================================================
// HELPER FUNCTIONS
// ============================================================================

/**
 * Check if the AI service is properly configured
 */
export function isConfigured(): boolean {
    return !!process.env.GROQ_API_KEY;
}

/**
 * Validate a booking intent object
 */
export function isValidBookingIntent(data: unknown): data is BookingIntent {
    if (typeof data !== 'object' || data === null) return false;

    const obj = data as Record<string, unknown>;

    return (
        obj.intent === 'BOOK' &&
        typeof obj.name === 'string' &&
        typeof obj.service === 'string' &&
        typeof obj.time === 'string' &&
        !isNaN(Date.parse(obj.time)) // Validate ISO date string
    );
}
