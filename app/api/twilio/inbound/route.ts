// Twilio Inbound Webhook Handler
// Handles incoming messages from Twilio (SMS/WhatsApp)

import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';
import { supabase } from '@/lib/supabase';
import { generateResponse } from '@/lib/ai/groq';
import { checkAvailability, createBooking } from '@/lib/google/calendar';
import { validateTwilioSignature } from '@/lib/twilio/validator';
import { createTwiMLResponse, sendWhatsAppMessage } from '@/lib/twilio/messaging';
import { rateLimitMiddleware } from '@/lib/middleware/ratelimit';
import type { ConversationMessage } from '@/types/ai';
import type { Lead, LeadInsert, ConversationInsert, AppointmentInsert } from '@/types/database';

// ============================================================================
// UNTYPED SUPABASE CLIENT (to avoid type inference issues)
// ============================================================================

const untypedSupabase = createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
);

// ============================================================================
// MAIN WEBHOOK HANDLER
// ============================================================================

export async function POST(request: NextRequest) {
    try {
        // 0. RATE LIMITING (30 requests per minute)
        const rateLimitResponse = rateLimitMiddleware(request, {
            maxRequests: 30,
            windowMs: 60000,
        });
        if (rateLimitResponse) {
            return rateLimitResponse;
        }

        // 1. VALIDATE TWILIO SIGNATURE
        const authToken = process.env.TWILIO_AUTH_TOKEN;
        if (!authToken) {
            return NextResponse.json(
                { error: 'Twilio not configured' },
                { status: 500 }
            );
        }

        const signature = request.headers.get('x-twilio-signature') || '';
        const url = request.url;

        // Parse form data
        const formData = await request.formData();
        const params: Record<string, string> = {};
        formData.forEach((value, key) => {
            params[key] = value.toString();
        });

        // Validate signature (skip in development)
        if (process.env.NODE_ENV === 'production') {
            const isValid = validateTwilioSignature(authToken, signature, url, params);
            if (!isValid) {
                return NextResponse.json(
                    { error: 'Invalid signature' },
                    { status: 403 }
                );
            }
        }

        // Extract message data
        const from = params.From?.replace('whatsapp:', ''); // Remove whatsapp: prefix
        const body = params.Body;

        if (!from || !body) {
            return NextResponse.json(
                { error: 'Missing required fields' },
                { status: 400 }
            );
        }

        // 2. IDENTIFY OR CREATE LEAD
        let lead = await findOrCreateLead(from);

        // 3. FETCH CONVERSATION HISTORY
        const history = await fetchConversationHistory(lead.id);

        // 4. PROCESS WITH AI
        const aiResponse = await generateResponse(history, body, {}, lead.id);

        // 5. HANDLE RESPONSE
        if (aiResponse.type === 'text') {
            // Simple text response
            await Promise.all([
                saveConversation(lead.id, 'user', body),
                saveConversation(lead.id, 'assistant', aiResponse.content),
            ]);

            // Return TwiML response
            return new NextResponse(createTwiMLResponse(aiResponse.content), {
                headers: { 'Content-Type': 'text/xml' },
            });
        } else {
            // Booking intent detected
            const bookingIntent = aiResponse.data;

            // Calculate end time (1 hour after start)
            const startTime = new Date(bookingIntent.time);
            const endTime = new Date(startTime.getTime() + 60 * 60 * 1000);

            // Check availability
            const availability = await checkAvailability(
                startTime.toISOString(),
                endTime.toISOString()
            );

            if (availability.available) {
                // TIME SLOT AVAILABLE - CREATE BOOKING
                const event = await createBooking({
                    leadName: bookingIntent.name,
                    leadEmail: lead.email || undefined,
                    leadPhone: from,
                    service: bookingIntent.service,
                    startTime: startTime.toISOString(),
                    endTime: endTime.toISOString(),
                });

                // Save to database in parallel
                await Promise.all([
                    // Save user message
                    saveConversation(lead.id, 'user', body),
                    // Save booking confirmation
                    saveConversation(
                        lead.id,
                        'assistant',
                        `Perfect! Your ${bookingIntent.service} appointment is confirmed for ${startTime.toLocaleString()}. I've sent you a calendar invite.`
                    ),
                    // Update lead status
                    untypedSupabase
                        .from('leads')
                        .update({ status: 'booked', name: bookingIntent.name })
                        .eq('id', lead.id),
                    // Create appointment record
                    untypedSupabase.from('appointments').insert({
                        lead_id: lead.id,
                        start_time: startTime.toISOString(),
                        end_time: endTime.toISOString(),
                        google_event_id: event.eventId,
                        status: 'scheduled',
                    }),
                ]);

                const confirmationMessage = `✅ Booking Confirmed!

Service: ${bookingIntent.service}
Name: ${bookingIntent.name}
Time: ${startTime.toLocaleString('en-US', {
                    weekday: 'long',
                    year: 'numeric',
                    month: 'long',
                    day: 'numeric',
                    hour: '2-digit',
                    minute: '2-digit'
                })}

Calendar event: ${event.eventLink}

See you then! 🎉`;

                return new NextResponse(createTwiMLResponse(confirmationMessage), {
                    headers: { 'Content-Type': 'text/xml' },
                });
            } else {
                // TIME SLOT BUSY - ASK FOR ALTERNATE TIME
                const conflictTimes = availability.conflicts
                    ?.map(c => new Date(c.start).toLocaleTimeString())
                    .join(', ');

                // Ask AI to suggest alternate times
                const alternateResponse = await generateResponse(
                    [
                        ...history,
                        { role: 'user', content: body },
                    ],
                    `The requested time ${startTime.toLocaleString()} is not available (conflicts at: ${conflictTimes}). Please suggest 2-3 alternate times.`,
                    {},
                    lead.id
                );

                const responseText = alternateResponse.type === 'text'
                    ? alternateResponse.content
                    : "I'm sorry, that time slot is already booked. Could you suggest another time that works for you?";

                await Promise.all([
                    saveConversation(lead.id, 'user', body),
                    saveConversation(lead.id, 'assistant', responseText),
                ]);

                return new NextResponse(createTwiMLResponse(responseText), {
                    headers: { 'Content-Type': 'text/xml' },
                });
            }
        }
    } catch (error) {
        console.error('Webhook error:', error);

        // Return error as TwiML
        const errorMessage = "Sorry, I encountered an error. Please try again later.";
        return new NextResponse(createTwiMLResponse(errorMessage), {
            status: 500,
            headers: { 'Content-Type': 'text/xml' },
        });
    }
}

// ============================================================================
// HELPER FUNCTIONS
// ============================================================================

/**
 * Find existing lead or create new one
 */
async function findOrCreateLead(phone: string): Promise<Lead> {
    // Try to find existing lead
    const { data: existingLead } = await supabase
        .from('leads')
        .select('*')
        .eq('phone', phone)
        .single();

    if (existingLead) {
        return existingLead as Lead;
    }

    // Create new lead
    const { data: newLead, error } = await untypedSupabase
        .from('leads')
        .insert({
            phone,
            name: 'Unknown', // Will be updated when AI collects name
            status: 'new',
        })
        .select()
        .single();

    if (error || !newLead) {
        throw new Error('Failed to create lead');
    }

    return newLead as Lead;
}

/**
 * Fetch last 10 messages for conversation context
 */
async function fetchConversationHistory(leadId: string): Promise<ConversationMessage[]> {
    type MessageFields = Pick<import('@/types/database').Conversation, 'role' | 'content'>;
    const { data: messages } = await supabase
        .from('conversations')
        .select('role, content')
        .eq('lead_id', leadId)
        .order('created_at', { ascending: true })
        .limit(10)
        .returns<MessageFields[]>();

    if (!messages) {
        return [];
    }

    return messages.map(msg => ({
        role: msg.role as 'user' | 'assistant',
        content: msg.content,
    }));
}

/**
 * Save conversation message to database
 */
async function saveConversation(
    leadId: string,
    role: 'user' | 'assistant',
    content: string
): Promise<void> {
    await untypedSupabase.from('conversations').insert({
        lead_id: leadId,
        role,
        content,
    });
}
