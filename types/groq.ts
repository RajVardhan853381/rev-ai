import Groq from 'groq-sdk';

export type GroqModel =
    | 'mixtral-8x7b-32768'
    | 'llama2-70b-4096'
    | 'gemma-7b-it';

export interface GroqChatMessage {
    role: 'system' | 'user' | 'assistant';
    content: string;
}

export interface GroqChatResponse {
    id: string;
    choices: Array<{
        message: GroqChatMessage;
        finish_reason: string;
    }>;
    usage: {
        prompt_tokens: number;
        completion_tokens: number;
        total_tokens: number;
    };
}
