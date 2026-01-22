// AI Service Type Definitions for REV AI

import type { ConversationRole } from './database';

// ============================================================================
// CONVERSATION TYPES
// ============================================================================

export interface ConversationMessage {
    role: ConversationRole;
    content: string;
}

// ============================================================================
// AI RESPONSE TYPES
// ============================================================================

export interface BookingIntent {
    intent: 'BOOK';
    name: string;
    service: string;
    time: string; // ISO 8601 string
}

export type AIResponse =
    | { type: 'text'; content: string }
    | { type: 'booking'; data: BookingIntent };

// ============================================================================
// ERROR TYPES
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
// CONFIGURATION TYPES
// ============================================================================

export interface AIServiceConfig {
    maxRetries?: number;
    retryDelayMs?: number;
    model?: string;
}
