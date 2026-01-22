// Supabase database type definitions
// Re-export types from database.ts for convenience

export type {
    Lead,
    Conversation,
    Appointment,
    Settings,
    LeadInsert,
    ConversationInsert,
    AppointmentInsert,
    SettingsInsert,
    LeadUpdate,
    ConversationUpdate,
    AppointmentUpdate,
    SettingsUpdate,
    LeadWithConversations,
    LeadWithAppointments,
    LeadWithRelations,
    AppointmentWithLead,
    Database,
    LeadStatus,
    ConversationRole,
    AppointmentStatus,
} from './database';

// Legacy type aliases (deprecated - use types from database.ts instead)
import type { Lead, Conversation, Appointment } from './database';

/** @deprecated Use Lead from database.ts */
export type SupabaseCall = Conversation;

/** @deprecated Use Appointment from database.ts */
export type SupabaseAppointment = Appointment;

/** @deprecated Use Lead from database.ts */
export type SupabaseAgent = Lead;
