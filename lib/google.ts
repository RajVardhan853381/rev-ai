import { google } from 'googleapis';

if (!process.env.GOOGLE_CLIENT_EMAIL) {
    throw new Error('Missing GOOGLE_CLIENT_EMAIL environment variable');
}

if (!process.env.GOOGLE_PRIVATE_KEY) {
    throw new Error('Missing GOOGLE_PRIVATE_KEY environment variable');
}

export const googleAuth = new google.auth.GoogleAuth({
    credentials: {
        client_email: process.env.GOOGLE_CLIENT_EMAIL,
        private_key: process.env.GOOGLE_PRIVATE_KEY.replace(/\\n/g, '\n'),
    },
    scopes: [
        'https://www.googleapis.com/auth/calendar',
        'https://www.googleapis.com/auth/gmail.send',
    ],
});

export const calendar = google.calendar({ version: 'v3', auth: googleAuth });
export const gmail = google.gmail({ version: 'v1', auth: googleAuth });
