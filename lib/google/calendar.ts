// Google Calendar Manager for REV AI
// Handles OAuth2 authentication, availability checking, and event creation

import { google } from 'googleapis';
import type { calendar_v3 } from 'googleapis';
import { supabase } from '@/lib/supabase';
import type {
    CalendarAuthTokens,
    CalendarAvailability,
    BookingDetails,
    CalendarEvent,
    CalendarError as CalendarErrorType,
} from '@/types/calendar';

// ============================================================================
// ERROR HANDLING
// ============================================================================

export class CalendarError extends Error {
    constructor(
        message: string,
        public readonly code:
            | 'AUTH_ERROR'
            | 'TOKEN_REFRESH_ERROR'
            | 'API_ERROR'
            | 'NOT_CONFIGURED'
            | 'AVAILABILITY_CHECK_ERROR'
            | 'BOOKING_ERROR',
        public readonly originalError?: unknown
    ) {
        super(message);
        this.name = 'CalendarError';
    }
}

// ============================================================================
// OAUTH2 CLIENT INITIALIZATION
// ============================================================================

let oauth2Client: InstanceType<typeof google.auth.OAuth2> | null = null;

function getOAuth2Client(): InstanceType<typeof google.auth.OAuth2> {
    if (!oauth2Client) {
        if (!process.env.GOOGLE_CLIENT_ID || !process.env.GOOGLE_CLIENT_SECRET) {
            throw new CalendarError(
                'Missing GOOGLE_CLIENT_ID or GOOGLE_CLIENT_SECRET environment variables',
                'NOT_CONFIGURED'
            );
        }

        oauth2Client = new google.auth.OAuth2(
            process.env.GOOGLE_CLIENT_ID,
            process.env.GOOGLE_CLIENT_SECRET,
            process.env.GOOGLE_REDIRECT_URI || 'http://localhost:3000/api/auth/google/callback'
        );
    }

    return oauth2Client;
}

// ============================================================================
// TOKEN MANAGEMENT
// ============================================================================

/**
 * Load tokens from database and set them on the OAuth2 client
 */
async function loadTokensFromDatabase(): Promise<void> {
    try {
        type TokenFields = Pick<import('@/types/database').Settings, 'google_access_token' | 'google_refresh_token' | 'google_token_expiry'>;
        const { data: settings, error } = await supabase
            .from('settings')
            .select('google_access_token, google_refresh_token, google_token_expiry')
            .single<TokenFields>();

        if (error) {
            throw new CalendarError(
                'Failed to load tokens from database',
                'AUTH_ERROR',
                error
            );
        }

        if (!settings || !settings.google_refresh_token) {
            throw new CalendarError(
                'No refresh token found. Please complete OAuth flow first.',
                'AUTH_ERROR'
            );
        }

        const client = getOAuth2Client();
        client.setCredentials({
            access_token: settings.google_access_token || undefined,
            refresh_token: settings.google_refresh_token,
            expiry_date: settings.google_token_expiry
                ? new Date(settings.google_token_expiry).getTime()
                : undefined,
        });

        // Set up automatic token refresh handler
        client.on('tokens', async (tokens) => {
            await saveTokensToDatabase({
                access_token: tokens.access_token!,
                refresh_token: tokens.refresh_token || settings.google_refresh_token!,
                expiry_date: tokens.expiry_date || Date.now() + 3600 * 1000,
            });
        });
    } catch (error) {
        if (error instanceof CalendarError) {
            throw error;
        }
        throw new CalendarError(
            'Failed to load tokens',
            'AUTH_ERROR',
            error
        );
    }
}

/**
 * Save tokens to database
 */
async function saveTokensToDatabase(tokens: CalendarAuthTokens): Promise<void> {
    try {
        type IdField = Pick<import('@/types/database').Settings, 'id'>;
        const settingsId = await supabase.from('settings').select('id').single<IdField>();

        if (!settingsId.data) {
            throw new CalendarError(
                'Settings not found',
                'TOKEN_REFRESH_ERROR'
            );
        }

        // Use untyped client to avoid Supabase type inference issue with update()
        const { createClient } = await import('@supabase/supabase-js');
        const untypedSupabase = createClient(
            process.env.NEXT_PUBLIC_SUPABASE_URL!,
            process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
        );

        const { error } = await untypedSupabase
            .from('settings')
            .update({
                google_access_token: tokens.access_token,
                google_refresh_token: tokens.refresh_token,
                google_token_expiry: new Date(tokens.expiry_date).toISOString(),
            })
            .eq('id', settingsId.data.id);

        if (error) {
            throw new CalendarError(
                'Failed to save tokens to database',
                'TOKEN_REFRESH_ERROR',
                error
            );
        }
    } catch (error) {
        if (error instanceof CalendarError) {
            throw error;
        }
        throw new CalendarError(
            'Failed to save tokens',
            'TOKEN_REFRESH_ERROR',
            error
        );
    }
}

/**
 * Ensure the OAuth2 client has valid credentials
 */
async function ensureValidCredentials(): Promise<void> {
    const client = getOAuth2Client();

    // Load tokens if not already loaded
    if (!client.credentials.access_token && !client.credentials.refresh_token) {
        await loadTokensFromDatabase();
    }

    // Check if access token is expired or about to expire
    const expiryDate = client.credentials.expiry_date;
    if (expiryDate && expiryDate < Date.now() + 60000) {
        // Expired or expiring in less than 1 minute
        try {
            const { credentials } = await client.refreshAccessToken();
            client.setCredentials(credentials);

            // Save new tokens (including potentially new refresh token)
            await saveTokensToDatabase({
                access_token: credentials.access_token!,
                refresh_token: credentials.refresh_token || client.credentials.refresh_token!,
                expiry_date: credentials.expiry_date || Date.now() + 3600 * 1000,
            });
        } catch (error) {
            throw new CalendarError(
                'Failed to refresh access token',
                'TOKEN_REFRESH_ERROR',
                error
            );
        }
    }
}

// ============================================================================
// OAUTH FLOW FUNCTIONS
// ============================================================================

/**
 * Get the OAuth2 authorization URL
 * Redirect users to this URL to grant calendar access
 */
export function getAuthUrl(): string {
    const client = getOAuth2Client();

    const authUrl = client.generateAuthUrl({
        access_type: 'offline', // Required for refresh token
        prompt: 'consent', // Force consent to ensure refresh token is issued
        scope: [
            'https://www.googleapis.com/auth/calendar',
            'https://www.googleapis.com/auth/calendar.events',
        ],
    });

    return authUrl;
}

/**
 * Handle the OAuth2 callback and exchange code for tokens
 * Call this with the authorization code from the OAuth callback
 * 
 * @param code - Authorization code from OAuth callback
 * @returns The access and refresh tokens
 */
export async function handleOAuthCallback(code: string): Promise<CalendarAuthTokens> {
    try {
        const client = getOAuth2Client();

        // Exchange authorization code for tokens
        const { tokens } = await client.getToken(code);

        if (!tokens.refresh_token) {
            throw new CalendarError(
                'No refresh token received. Try revoking access and re-authorizing.',
                'AUTH_ERROR'
            );
        }

        const authTokens: CalendarAuthTokens = {
            access_token: tokens.access_token!,
            refresh_token: tokens.refresh_token,
            expiry_date: tokens.expiry_date || Date.now() + 3600 * 1000,
        };

        // Set credentials on client
        client.setCredentials(tokens);

        // Save tokens to database
        await saveTokensToDatabase(authTokens);

        return authTokens;
    } catch (error) {
        throw new CalendarError(
            'Failed to handle OAuth callback',
            'AUTH_ERROR',
            error
        );
    }
}

// ============================================================================
// CALENDAR API FUNCTIONS
// ============================================================================

/**
 * Get a calendar API client instance with valid credentials
 */
async function getCalendarClient(): Promise<calendar_v3.Calendar> {
    await ensureValidCredentials();
    const client = getOAuth2Client();

    return google.calendar({
        version: 'v3',
        auth: client,
    });
}

/**
 * Check if a time slot is available
 * 
 * @param startTime - Start time in ISO 8601 format
 * @param endTime - End time in ISO 8601 format
 * @returns Availability information
 */
export async function checkAvailability(
    startTime: string,
    endTime: string
): Promise<CalendarAvailability> {
    try {
        const calendar = await getCalendarClient();

        // Use freebusy query to check for conflicts
        const response = await calendar.freebusy.query({
            requestBody: {
                timeMin: startTime,
                timeMax: endTime,
                items: [{ id: 'primary' }],
            },
        });

        const busySlots = response.data.calendars?.primary?.busy || [];

        if (busySlots.length === 0) {
            return { available: true };
        }

        return {
            available: false,
            conflicts: busySlots.map(slot => ({
                start: slot.start!,
                end: slot.end!,
            })),
        };
    } catch (error) {
        throw new CalendarError(
            'Failed to check availability',
            'AVAILABILITY_CHECK_ERROR',
            error
        );
    }
}

/**
 * Create a booking/event in Google Calendar
 * 
 * @param details - Booking details including lead information
 * @param startTime - Start time in ISO 8601 format (optional if included in details)
 * @returns Created event details with shareable link
 */
export async function createBooking(
    details: BookingDetails,
    startTime?: string
): Promise<CalendarEvent> {
    try {
        const calendar = await getCalendarClient();

        const eventStartTime = startTime || details.startTime;
        const eventEndTime = details.endTime || new Date(
            new Date(eventStartTime).getTime() + 60 * 60 * 1000 // Default: 1 hour
        ).toISOString();

        // Prepare event object
        const event: calendar_v3.Schema$Event = {
            summary: `${details.service} - ${details.leadName}`,
            description: [
                `Service: ${details.service}`,
                `Name: ${details.leadName}`,
                `Phone: ${details.leadPhone}`,
                details.leadEmail ? `Email: ${details.leadEmail}` : '',
                details.notes ? `\nNotes: ${details.notes}` : '',
            ]
                .filter(Boolean)
                .join('\n'),
            start: {
                dateTime: eventStartTime,
                timeZone: 'UTC',
            },
            end: {
                dateTime: eventEndTime,
                timeZone: 'UTC',
            },
            attendees: details.leadEmail
                ? [{ email: details.leadEmail, responseStatus: 'needsAction' }]
                : undefined,
            reminders: {
                useDefault: false,
                overrides: [
                    { method: 'email', minutes: 24 * 60 }, // 1 day before
                    { method: 'popup', minutes: 30 }, // 30 minutes before
                ],
            },
        };

        // Create the event
        const response = await calendar.events.insert({
            calendarId: 'primary',
            requestBody: event,
            sendUpdates: details.leadEmail ? 'all' : 'none',
        });

        if (!response.data.id || !response.data.htmlLink) {
            throw new CalendarError(
                'Event created but missing ID or link',
                'BOOKING_ERROR'
            );
        }

        return {
            eventId: response.data.id,
            eventLink: response.data.htmlLink,
            htmlLink: response.data.htmlLink,
            startTime: eventStartTime,
            endTime: eventEndTime,
        };
    } catch (error) {
        throw new CalendarError(
            'Failed to create booking',
            'BOOKING_ERROR',
            error
        );
    }
}

// ============================================================================
// HELPER FUNCTIONS
// ============================================================================

/**
 * Check if the calendar service is properly configured
 */
export function isConfigured(): boolean {
    return !!(
        process.env.GOOGLE_CLIENT_ID &&
        process.env.GOOGLE_CLIENT_SECRET
    );
}

/**
 * Check if OAuth has been completed (refresh token exists)
 */
export async function isAuthenticated(): Promise<boolean> {
    try {
        type RefreshTokenField = Pick<import('@/types/database').Settings, 'google_refresh_token'>;
        const { data: settings } = await supabase
            .from('settings')
            .select('google_refresh_token')
            .single<RefreshTokenField>();

        return !!settings?.google_refresh_token;
    } catch {
        return false;
    }
}
