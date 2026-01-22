// Automated Follow-up Cron Job
// Re-engages inactive leads with AI-generated messages

import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';
import Groq from 'groq-sdk';
import { sendWhatsAppMessage } from '@/lib/twilio/messaging';

// Untyped client to avoid type inference issues
const untypedSupabase = createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
);

// Groq client for AI message generation
const groq = new Groq({
    apiKey: process.env.GROQ_API_KEY!,
});

interface InactiveLead {
    id: string;
    name: string;
    phone: string;
    lastMessageTime: string | null;
}

export async function GET(request: NextRequest) {
    try {
        // Verify authorization (Vercel Cron Secret)
        const authHeader = request.headers.get('authorization');
        const cronSecret = process.env.CRON_SECRET;

        if (cronSecret && authHeader !== `Bearer ${cronSecret}`) {
            return NextResponse.json(
                { error: 'Unauthorized' },
                { status: 401 }
            );
        }

        console.log('[CRON] Starting follow-up job...');

        // 1. FIND INACTIVE LEADS
        const inactiveLeads = await findInactiveLeads();

        if (inactiveLeads.length === 0) {
            console.log('[CRON] No inactive leads found');
            return NextResponse.json({
                success: true,
                processed: 0,
                sent: 0,
                failed: 0,
                message: 'No inactive leads found',
            });
        }

        console.log(`[CRON] Found ${inactiveLeads.length} inactive leads`);

        // 2. PROCESS EACH LEAD
        const results = {
            processed: inactiveLeads.length,
            sent: 0,
            failed: 0,
            leads: [] as Array<{ phone: string; status: string; error?: string }>,
        };

        for (const lead of inactiveLeads) {
            try {
                // Generate personalized follow-up message
                const followupMessage = await generateFollowupMessage(lead.name);

                // Send WhatsApp message
                await sendWhatsAppMessage(lead.phone, followupMessage);

                // Log to conversations
                await untypedSupabase.from('conversations').insert({
                    lead_id: lead.id,
                    role: 'assistant',
                    content: followupMessage,
                });

                results.sent++;
                results.leads.push({ phone: lead.phone, status: 'sent' });

                console.log(`[CRON] Sent follow-up to ${lead.phone}`);
            } catch (error) {
                results.failed++;
                results.leads.push({
                    phone: lead.phone,
                    status: 'failed',
                    error: error instanceof Error ? error.message : 'Unknown error',
                });

                console.error(`[CRON] Failed to send to ${lead.phone}:`, error);
            }
        }

        console.log(`[CRON] Job complete: ${results.sent} sent, ${results.failed} failed`);

        return NextResponse.json({
            success: true,
            ...results,
        });
    } catch (error) {
        console.error('[CRON] Job error:', error);
        return NextResponse.json(
            {
                success: false,
                error: error instanceof Error ? error.message : 'Unknown error',
            },
            { status: 500 }
        );
    }
}

/**
 * Find leads who haven't replied in 24 hours and are not booked
 */
async function findInactiveLeads(): Promise<InactiveLead[]> {
    // Calculate 24 hours ago
    const twentyFourHoursAgo = new Date();
    twentyFourHoursAgo.setHours(twentyFourHoursAgo.getHours() - 24);

    // Get all non-booked leads
    const { data: leads } = await untypedSupabase
        .from('leads')
        .select('id, name, phone')
        .neq('status', 'booked');

    if (!leads || leads.length === 0) {
        return [];
    }

    const inactiveLeads: InactiveLead[] = [];

    // Check each lead's last message time
    for (const lead of leads) {
        const { data: lastMessage } = await untypedSupabase
            .from('conversations')
            .select('created_at, role')
            .eq('lead_id', lead.id)
            .order('created_at', { ascending: false })
            .limit(1)
            .single();

        // Skip if no messages yet
        if (!lastMessage) {
            continue;
        }

        const lastMessageTime = new Date(lastMessage.created_at);

        // Check if last message was > 24 hours ago
        if (lastMessageTime < twentyFourHoursAgo) {
            // Only follow up if last message was from user (not our follow-up)
            if (lastMessage.role === 'user') {
                inactiveLeads.push({
                    id: lead.id,
                    name: lead.name,
                    phone: lead.phone,
                    lastMessageTime: lastMessage.created_at,
                });
            } else {
                // Last message was from assistant, check if it was > 24h ago
                // to avoid spamming with multiple follow-ups
                const lastAssistantTime = new Date(lastMessage.created_at);
                if (lastAssistantTime < twentyFourHoursAgo) {
                    // Check if there's a user message before the assistant message
                    const { data: previousUserMessage } = await untypedSupabase
                        .from('conversations')
                        .select('created_at')
                        .eq('lead_id', lead.id)
                        .eq('role', 'user')
                        .order('created_at', { ascending: false })
                        .limit(1)
                        .single();

                    if (previousUserMessage) {
                        const prevUserTime = new Date(previousUserMessage.created_at);
                        if (prevUserTime < twentyFourHoursAgo) {
                            inactiveLeads.push({
                                id: lead.id,
                                name: lead.name,
                                phone: lead.phone,
                                lastMessageTime: previousUserMessage.created_at,
                            });
                        }
                    }
                }
            }
        }
    }

    return inactiveLeads;
}

/**
 * Generate personalized follow-up message using Groq AI
 */
async function generateFollowupMessage(leadName: string): Promise<string> {
    try {
        // Fetch business name
        const { data: settings } = await untypedSupabase
            .from('settings')
            .select('business_name')
            .single();

        const businessName = settings?.business_name || 'our business';

        // Create varied, natural follow-up prompt
        const systemPrompt = `You are a friendly AI assistant for ${businessName}. 
Your task is to send a brief, warm follow-up message to a lead who showed interest but hasn't responded recently.

IMPORTANT RULES:
1. Keep it SHORT (1-2 sentences max)
2. Be FRIENDLY and CASUAL, not robotic
3. Show you VALUE their time
4. Include a simple question to re-engage
5. VARY your approach each time - don't use templates
6. Use their name naturally
7. Don't be pushy or salesy

Examples of good follow-ups:
- "Hey ${leadName}! Just wanted to check in - are you still thinking about booking with us? 😊"
- "${leadName}, hope you're doing well! Did you still want to chat about that appointment?"
- "Hi ${leadName}! I know life gets busy - still interested in scheduling something with us?"

Generate ONE unique follow-up message for ${leadName}. Make it feel personal and genuine.`;

        const completion = await groq.chat.completions.create({
            model: 'mixtral-8x7b-32768',
            messages: [
                { role: 'system', content: systemPrompt },
                { role: 'user', content: `Generate a follow-up message for ${leadName}` },
            ],
            temperature: 0.9, // Higher temperature for more variety
            max_tokens: 100,
        });

        const message = completion.choices[0]?.message?.content?.trim();

        if (!message) {
            // Fallback message if AI fails
            return `Hey ${leadName}! Just checking in - are you still interested in booking an appointment with ${businessName}? Let me know! 😊`;
        }

        return message;
    } catch (error) {
        console.error('Error generating follow-up message:', error);
        // Fallback message
        return `Hey ${leadName}! Just wanted to follow up - are you still interested in booking? Let me know if you have any questions! 😊`;
    }
}
