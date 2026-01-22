// Core type definitions for REV AI

export interface Agent {
    id: string;
    name: string;
    status: 'active' | 'idle' | 'offline';
    createdAt: Date;
    updatedAt: Date;
}

export interface Call {
    id: string;
    callerId: string;
    duration: number;
    status: 'completed' | 'in-progress' | 'failed';
    transcript?: string;
    summary?: string;
    createdAt: Date;
}

export interface Appointment {
    id: string;
    title: string;
    description?: string;
    startTime: Date;
    endTime: Date;
    attendees: string[];
    status: 'scheduled' | 'cancelled' | 'completed';
}
