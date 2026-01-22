# REV AI - Automated Booking System

An AI-powered automated booking system for high-ticket businesses that handles customer inquiries, books appointments, and syncs with Google Calendar—24/7, automatically.

## 🌟 Features

- **AI Conversation** - Groq-powered AI handles customer inquiries via WhatsApp
- **Automated Booking** - Checks calendar availability and books appointments automatically
- **Smart Follow-ups** - Automated re-engagement for inactive leads
- **Lead Management** - Comprehensive lead tracking and conversation history
- **Google Calendar Integration** - Syncs appointments with Google Calendar
- **WhatsApp Messaging** - Twilio-powered WhatsApp communication
- **Premium Landing Page** - Dark modern theme with lead capture
- **Production Hardened** - Rate limiting, error boundaries, environment validation, AI logging

## 🚀 Quick Start

### Prerequisites

- Node.js 18+ and npm
- Supabase account
- Groq API key
- Twilio account with WhatsApp enabled
- Google Cloud project with Calendar API enabled

### 1. Clone and Install

```bash
git clone <your-repo-url>
cd rev-ai
npm install
```

### 2. Set Up Environment Variables

Copy the example environment file:

```bash
cp .env.local.example .env.local
```

Edit `.env.local` with your actual credentials (see **Environment Variables** section below).

### 3. Set Up Supabase Database

1. Create a new Supabase project
2. Run the migrations in order:
   ```sql
   -- In Supabase SQL Editor:
   -- Run supabase/migrations/001_initial_schema.sql
   -- Run supabase/migrations/002_ai_logs.sql
   ```
3. Insert initial settings:
   ```sql
   INSERT INTO settings (business_name, system_prompt, timezone)
   VALUES (
     'Your Business Name',
     'You are a friendly scheduler for [Your Business].',
     'America/New_York'
   );
   ```

### 4. Set Up Google Calendar

1. Go to [Google Cloud Console](https://console.cloud.google.com/)
2. Create a new project
3. Enable Google Calendar API
4. Create OAuth 2.0 credentials (Web application)
5. Add authorized redirect URI: `http://localhost:3000/api/auth/google/callback`
6. Copy Client ID and Client Secret to `.env.local`

### 5. Set Up Twilio WhatsApp

1. Sign up for [Twilio](https://www.twilio.com/)
2. Enable WhatsApp in your Twilio account
3. Get your Account SID, Auth Token, and WhatsApp number
4. Set webhook URL to: `https://yourdomain.com/api/twilio/inbound` (after deployment)

### 6. Run Development Server

```bash
npm run dev
```

Open [http://localhost:3000](http://localhost:3000) in your browser.

### 7. Connect Google Calendar

1. Navigate to `/api/auth/google/callback` in your app
2. Click the authorization link
3. Grant calendar access
4. Refresh tokens are stored automatically

## 📦 Environment Variables

### Required Variables

```bash
# Next.js
NODE_ENV=development

# Supabase
NEXT_PUBLIC_SUPABASE_URL=https://your-project.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=your_anon_key_here

# Groq AI
GROQ_API_KEY=your_groq_api_key_here

# Twilio
TWILIO_ACCOUNT_SID=ACxxxxx
TWILIO_AUTH_TOKEN=your_auth_token
TWILIO_PHONE_NUMBER=+1234567890
NEXT_PUBLIC_TWILIO_PHONE_NUMBER=+1234567890

# Google OAuth
GOOGLE_CLIENT_ID=your_client_id.apps.googleusercontent.com
GOOGLE_CLIENT_SECRET=your_client_secret
GOOGLE_REDIRECT_URI=http://localhost:3000/api/auth/google/callback

# Cron Job (for production)
CRON_SECRET=your_random_secret_string_here
```

### Getting API Keys

**Groq:**
1. Sign up at [groq.com](https://groq.com)
2. Generate API key in dashboard

**Twilio:**
1. Sign up at [twilio.com](https://www.twilio.com)
2. Get Account SID and Auth Token from console
3. Enable WhatsApp and get your WhatsApp number

**Google OAuth:**
1. [Google Cloud Console](https://console.cloud.google.com/)
2. Create project → Enable Calendar API → Create OAuth credentials

**Supabase:**
1. Create project at [supabase.com](https://supabase.com)
2. Get URL and anon key from project settings

## 🚀 Vercel Deployment

### 1. Push to GitHub

```bash
git add .
git commit -m "Initial commit"
git push origin main
```

### 2. Deploy to Vercel

1. Import project from GitHub in [Vercel Dashboard](https://vercel.com)
2. Add all environment variables from `.env.local`
3. Deploy

### 3. Post-Deployment Setup

**Update Google OAuth Redirect URI:**
- Add `https://yourdomain.vercel.app/api/auth/google/callback` to Google Cloud Console

**Set Twilio Webhook:**
- In Twilio console, set WhatsApp webhook to: `https://yourdomain.vercel.app/api/twilio/inbound`

**Verify Deployment:**
- Visit `/api/health` to check all services are connected

**Connect Google Calendar:**
- Navigate to your app and complete OAuth flow

## 🏗️ Project Structure

```
rev-ai/
├── app/
│   ├── page.tsx                      # Landing page
│   ├── layout.tsx                    # Root layout with error boundary
│   └── api/
│       ├── health/                   # Health check endpoint
│       ├── twilio/inbound/           # Twilio webhook handler
│       ├── leads/submit/             # Lead form submission
│       └── cron/followup/            # Automated follow-ups
├── components/
│   ├── ui/                           # shadcn/ui components
│   └── error-boundary.tsx            # React error boundary
├── lib/
│   ├── ai/groq.ts                    # Groq AI service
│   ├── google/calendar.ts            # Google Calendar manager
│   ├── twilio/                       # Twilio utilities
│   ├── middleware/ratelimit.ts       # Rate limiting
│   ├── env.ts                        # Environment validation
│   ├── supabase.ts                   # Supabase client
│   └── groq.ts                       # Groq client
├── types/
│   ├── database.ts                   # Database types
│   ├── ai.ts                         # AI types
│   └── calendar.ts                   # Calendar types
├── supabase/
│   └── migrations/
│       ├── 001_initial_schema.sql    # Main database schema
│       └── 002_ai_logs.sql           # AI logging table
└── vercel.json                       # Vercel configuration (cron jobs)
```

## 🔒 Security Features

- **Rate Limiting** - IP-based rate limiting on all public endpoints
- **Environment Validation** - Zod schema validates all env vars on startup
- **Error Boundaries** - React error boundaries prevent white-screen crashes
- **Signature Validation** - Twilio webhook signature verification
- **AI Decision Logging** - All AI inputs/outputs logged for debugging

## 📊 Health Check

Visit `/api/health` to verify all services:

```json
{
  "status": "healthy",
  "timestamp": "2026-01-22T11:30:00.000Z",
  "services": {
    "database": { "status": "ok", "message": "Connected" },
    "groq": { "status": "ok", "message": "API responding" },
    "twilio": { "status": "ok", "message": "Account: ..." },
    "environment": { "status": "ok", "message": "All required variables set" }
  }
}
```

## 🔄 Cron Jobs

Automated follow-ups run every 6 hours via Vercel Cron (configured in `vercel.json`).

To test manually:
```bash
curl https://yourdomain.com/api/cron/followup \
  -H "Authorization: Bearer your_cron_secret"
```

## 🐛 Debugging

### AI Decision Logs

Query `ai_logs` table in Supabase to see all AI inputs/outputs:

```sql
SELECT * FROM ai_logs ORDER BY created_at DESC LIMIT 100;
```

### Rate Limiting

Check for 429 responses in logs to see if users are being rate limited.

### Error Boundary

All React errors are caught by error boundary and logged to console.

## 📝 Database Schema

See detailed schema in:
- `supabase/migrations/001_initial_schema.sql` - Main tables
- `supabase/migrations/002_ai_logs.sql` - AI logging

**Tables:**
- `leads` - Lead information
- `conversations` - Conversation history
- `appointments` - Booked appointments
- `settings` - Business settings and OAuth tokens
- `ai_logs` - AI decision tracking

## 🎨 Customization

### Update Business Info

```sql
UPDATE settings
SET business_name = 'Your Company',
    system_prompt = 'Your custom AI prompt',
    timezone = 'Your/Timezone'
WHERE id = 'your-settings-id';
```

### Customize Landing Page

Edit `app/page.tsx` to change:
- Headline and copy
- Colors and theme
- Benefits grid
- Form fields

### Adjust Rate Limits

Edit limits in API routes:
```typescript
rateLimitMiddleware(request, {
  maxRequests: 30,  // Change this
  windowMs: 60000,  // Change this
});
```

## 🤝 Contributing

1. Fork the repository
2. Create a feature branch
3. Commit your changes
4. Push to the branch
5. Create a Pull Request

## 📄 License

MIT License - See LICENSE file for details

## 🆘 Support

For issues and questions:
1. Check `/api/health` endpoint
2. Review database migrations
3. Check environment variables
4. Review logs in Vercel dashboard
5. Query `ai_logs` table for AI decision tracking

## 🎯 Tech Stack

- **Framework:** Next.js 16 with TypeScript
- **Database:** Supabase (PostgreSQL)
- **AI:** Groq (Mixtral)
- **Messaging:** Twilio WhatsApp
- **Calendar:** Google Calendar API
- **UI:** shadcn/ui + Tailwind CSS
- **Deployment:** Vercel
- **Validation:** Zod

---

Built with ❤️ for high-ticket businesses
