// Google Calendar Type Definitions

// ============================================================================
// OAUTH TOKENS
// ============================================================================

export interface CalendarAuthTokens {
    access_token: string;
    refresh_token: string;
    expiry_date: number; // Unix timestamp in milliseconds
}

// ============================================================================
// AVAILABILITY
// ============================================================================

export interface CalendarAvailability {
    available: boolean;
    conflicts?: Array<{
        start: string;
        end: string;
    }>;
}

// ============================================================================
// BOOKING
// ============================================================================

export interface BookingDetails {
    leadName: string;
    leadEmail?: string;
    leadPhone: string;
    service: string;
    startTime: string; // ISO 8601 string
    endTime?: string; // ISO 8601 string (optional, will default to +1 hour)
    notes?: string;
}

export interface CalendarEvent {
    eventId: string;
    eventLink: string;
    htmlLink: string;
    startTime: string;
    endTime: string;
}

// ============================================================================
// ERROR TYPES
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
