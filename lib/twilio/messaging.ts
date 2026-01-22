// Twilio Messaging Utilities
// Handles sending messages via Twilio

import { twilioClient, twilioPhoneNumber } from '@/lib/twilio';

/**
 * Send a WhatsApp message via Twilio
 * @param to - Recipient phone number (E.164 format)
 * @param message - Message content
 * @returns Message SID
 */
export async function sendWhatsAppMessage(
    to: string,
    message: string
): Promise<string> {
    if (!twilioPhoneNumber) {
        throw new Error('TWILIO_PHONE_NUMBER not configured');
    }

    const result = await twilioClient.messages.create({
        from: `whatsapp:${twilioPhoneNumber}`,
        to: `whatsapp:${to}`,
        body: message,
    });

    return result.sid;
}

/**
 * Send an SMS message via Twilio
 * @param to - Recipient phone number (E.164 format)
 * @param message - Message content
 * @returns Message SID
 */
export async function sendSMS(
    to: string,
    message: string
): Promise<string> {
    if (!twilioPhoneNumber) {
        throw new Error('TWILIO_PHONE_NUMBER not configured');
    }

    const result = await twilioClient.messages.create({
        from: twilioPhoneNumber,
        to,
        body: message,
    });

    return result.sid;
}

/**
 * Create TwiML response for Twilio webhook
 * @param message - Response message
 * @returns TwiML XML string
 */
export function createTwiMLResponse(message: string): string {
    return `<?xml version="1.0" encoding="UTF-8"?>
<Response>
  <Message>${escapeXml(message)}</Message>
</Response>`;
}

/**
 * Escape XML special characters
 */
function escapeXml(unsafe: string): string {
    return unsafe.replace(/[<>&'"]/g, (c) => {
        switch (c) {
            case '<': return '&lt;';
            case '>': return '&gt;';
            case '&': return '&amp;';
            case "'": return '&apos;';
            case '"': return '&quot;';
            default: return c;
        }
    });
}
