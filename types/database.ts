// Database type definitions for REV AI
// Matches the Supabase schema in supabase/migrations/001_initial_schema.sql

// ============================================================================
// ENUMS
// ============================================================================

export type LeadStatus = 'new' | 'contacted' | 'booked';
export type ConversationRole = 'user' | 'assistant';
export type AppointmentStatus = 'scheduled' | 'cancelled' | 'completed';

// ============================================================================
// TABLE TYPES
// ============================================================================

export interface Lead {
    id: string;
    name: string;
    phone: string;
    email: string | null;
    status: LeadStatus;
    created_at: string;
}

export interface Conversation {
    id: string;
    lead_id: string;
    role: ConversationRole;
    content: string;
    created_at: string;
}

export interface Appointment {
    id: string;
    lead_id: string;
    start_time: string;
    end_time: string;
    google_event_id: string | null;
    status: AppointmentStatus;
    created_at: string;
}

export interface Settings {
    id: string;
    business_name: string;
    system_prompt: string;
    timezone: string;
    google_access_token: string | null;
    google_refresh_token: string | null;
    google_token_expiry: string | null;
    created_at: string;
    updated_at: string;
}

export interface AILog {
    id: string;
    lead_id: string | null;
    input_history: Record<string, unknown>;
    input_message: string;
    output_type: 'text' | 'booking';
    output_content: string;
    model: string;
    created_at: string;
}

// ============================================================================
// INSERT TYPES (for creating new records)
// ============================================================================

export interface LeadInsert {
    id?: string;
    name: string;
    phone: string;
    email?: string | null;
    status?: LeadStatus;
    created_at?: string;
}

export interface ConversationInsert {
    id?: string;
    lead_id: string;
    role: ConversationRole;
    content: string;
    created_at?: string;
}

export interface AppointmentInsert {
    id?: string;
    lead_id: string;
    start_time: string;
    end_time: string;
    google_event_id?: string | null;
    status?: AppointmentStatus;
    created_at?: string;
}

export interface SettingsInsert {
    id?: string;
    business_name: string;
    system_prompt: string;
    timezone?: string;
    google_access_token?: string | null;
    google_refresh_token?: string | null;
    google_token_expiry?: string | null;
    created_at?: string;
    updated_at?: string;
}

export interface AILogInsert {
    id?: string;
    lead_id?: string | null;
    input_history: Record<string, unknown>;
    input_message: string;
    output_type: 'text' | 'booking';
    output_content: string;
    model: string;
    created_at?: string;
}

// ============================================================================
// UPDATE TYPES (for updating existing records)
// ============================================================================

export interface LeadUpdate {
    name?: string;
    phone?: string;
    email?: string | null;
    status?: LeadStatus;
}

export interface ConversationUpdate {
    lead_id?: string;
    role?: ConversationRole;
    content?: string;
}

export interface AppointmentUpdate {
    lead_id?: string;
    start_time?: string;
    end_time?: string;
    google_event_id?: string | null;
    status?: AppointmentStatus;
}

export interface SettingsUpdate {
    business_name?: string;
    system_prompt?: string;
    timezone?: string;
    google_access_token?: string | null;
    google_refresh_token?: string | null;
    google_token_expiry?: string | null;
}

// ============================================================================
// RELATIONSHIP TYPES (with joined data)
// ============================================================================

export interface LeadWithConversations extends Lead {
    conversations: Conversation[];
}

export interface LeadWithAppointments extends Lead {
    appointments: Appointment[];
}

export interface LeadWithRelations extends Lead {
    conversations: Conversation[];
    appointments: Appointment[];
}

export interface AppointmentWithLead extends Appointment {
    lead: Lead;
}

// ============================================================================
// DATABASE SCHEMA TYPE
// ============================================================================

export interface Database {
    public: {
        Tables: {
            leads: {
                Row: Lead;
                Insert: LeadInsert;
                Update: LeadUpdate;
            };
            conversations: {
                Row: Conversation;
                Insert: ConversationInsert;
                Update: ConversationUpdate;
            };
            appointments: {
                Row: Appointment;
                Insert: AppointmentInsert;
                Update: AppointmentUpdate;
            };
            settings: {
                Row: Settings;
                Insert: SettingsInsert;
                Update: SettingsUpdate;
            };
            ai_logs: {
                Row: AILog;
                Insert: AILogInsert;
                Update: Partial<AILogInsert>;
            };
        };
    };
}
