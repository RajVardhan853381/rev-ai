// Lead Submission API Route
// Handles landing page form submissions

import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';
import { sendWhatsAppMessage } from '@/lib/twilio/messaging';
import { rateLimitMiddleware } from '@/lib/middleware/ratelimit';

// Untyped client to avoid type inference issues
const untypedSupabase = createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
);

export async function POST(request: NextRequest) {
    try {
        // Rate limiting (10 requests per minute)
        const rateLimitResponse = rateLimitMiddleware(request, {
            maxRequests: 10,
            windowMs: 60000,
        });
        if (rateLimitResponse) {
            return rateLimitResponse;
        }

        const body = await request.json();
        const { name, phone } = body;

        // Validate input
        if (!name || !phone) {
            return NextResponse.json(
                { error: 'Name and phone are required' },
                { status: 400 }
            );
        }

        // Validate phone format (basic E.164 check)
        const phoneRegex = /^\+?[1-9]\d{1,14}$/;
        if (!phoneRegex.test(phone)) {
            return NextResponse.json(
                { error: 'Invalid phone number format. Use E.164 format (e.g., +1234567890)' },
                { status: 400 }
            );
        }

        // Check if lead already exists
        const { data: existingLead } = await untypedSupabase
            .from('leads')
            .select('id, phone')
            .eq('phone', phone)
            .single();

        if (existingLead) {
            // Update existing lead's name if provided
            await untypedSupabase
                .from('leads')
                .update({ name })
                .eq('id', existingLead.id);

            // Send welcome message
            await sendWelcomeMessage(phone, name);

            return NextResponse.json({
                success: true,
                message: 'Welcome! Check your WhatsApp for next steps.',
                existing: true,
            });
        }

        // Create new lead
        const { data: newLead, error } = await untypedSupabase
            .from('leads')
            .insert({
                name,
                phone,
                status: 'new',
            })
            .select()
            .single();

        if (error) {
            console.error('Error creating lead:', error);
            return NextResponse.json(
                { error: 'Failed to save lead' },
                { status: 500 }
            );
        }

        // Send welcome WhatsApp message
        await sendWelcomeMessage(phone, name);

        return NextResponse.json({
            success: true,
            message: 'Success! Check your WhatsApp for next steps.',
            leadId: newLead.id,
        });
    } catch (error) {
        console.error('Lead submission error:', error);
        return NextResponse.json(
            { error: 'An error occurred. Please try again.' },
            { status: 500 }
        );
    }
}

/**
 * Send welcome WhatsApp message to new lead
 */
async function sendWelcomeMessage(phone: string, name: string): Promise<void> {
    try {
        // Fetch business name from settings
        const { data: settings } = await untypedSupabase
            .from('settings')
            .select('business_name')
            .single();

        const businessName = settings?.business_name || 'Our Business';

        const welcomeMessage = `👋 Welcome to ${businessName}, ${name}!

Thanks for your interest. I'm your AI assistant and I'm here to help you book an appointment.

What service are you interested in?`;

        await sendWhatsAppMessage(phone, welcomeMessage);
    } catch (error) {
        console.error('Error sending welcome message:', error);
        // Don't throw - lead is already created
    }
}
