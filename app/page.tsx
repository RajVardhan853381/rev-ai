'use client';

import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { MessageCircle, Sparkles, Calendar, Zap, CheckCircle } from 'lucide-react';

export default function LandingPage() {
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [loading, setLoading] = useState(false);
  const [success, setSuccess] = useState(false);
  const [error, setError] = useState('');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError('');
    setSuccess(false);

    try {
      const response = await fetch('/api/leads/submit', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name, phone }),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || 'Failed to submit');
      }

      setSuccess(true);
      setName('');
      setPhone('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'An error occurred');
    } finally {
      setLoading(false);
    }
  };

  const twilioNumber = process.env.NEXT_PUBLIC_TWILIO_PHONE_NUMBER || '+1234567890';
  const whatsappLink = `https://wa.me/${twilioNumber.replace('+', '')}`;

  return (
    <div className="min-h-screen bg-gradient-to-br from-gray-900 via-gray-800 to-black text-white">
      {/* Floating WhatsApp Button */}
      <a
        href={whatsappLink}
        target="_blank"
        rel="noopener noreferrer"
        className="fixed bottom-8 right-8 z-50 flex h-16 w-16 items-center justify-center rounded-full bg-green-500 shadow-2xl transition-all hover:scale-110 hover:bg-green-600 hover:shadow-green-500/50"
      >
        <MessageCircle className="h-8 w-8 text-white" />
        <span className="absolute -top-1 -right-1 flex h-3 w-3">
          <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-green-400 opacity-75"></span>
          <span className="relative inline-flex h-3 w-3 rounded-full bg-green-500"></span>
        </span>
      </a>

      {/* Hero Section */}
      <div className="container mx-auto px-4 py-16 md:py-24">
        <div className="mx-auto max-w-4xl text-center">
          {/* Badge */}
          <div className="mb-8 inline-flex items-center gap-2 rounded-full border border-purple-500/20 bg-purple-500/10 px-4 py-2 text-sm text-purple-300">
            <Sparkles className="h-4 w-4" />
            <span>Powered by Advanced AI</span>
          </div>

          {/* Headline */}
          <h1 className="mb-6 bg-gradient-to-r from-white via-purple-200 to-white bg-clip-text text-5xl font-bold leading-tight text-transparent md:text-7xl">
            AI Automated Booking for High-Ticket Business
          </h1>

          {/* Subheadline */}
          <p className="mb-12 text-xl text-gray-300 md:text-2xl">
            Never miss a lead. Our intelligent AI assistant handles inquiries, books appointments,
            and syncs with your calendar—24/7, automatically.
          </p>

          {/* Benefits Grid */}
          <div className="mb-16 grid gap-6 md:grid-cols-3">
            <div className="rounded-lg border border-gray-700/50 bg-gray-800/50 p-6 backdrop-blur-sm">
              <MessageCircle className="mx-auto mb-4 h-12 w-12 text-purple-400" />
              <h3 className="mb-2 text-lg font-semibold">Instant Responses</h3>
              <p className="text-sm text-gray-400">
                AI replies to every inquiry instantly, day or night
              </p>
            </div>
            <div className="rounded-lg border border-gray-700/50 bg-gray-800/50 p-6 backdrop-blur-sm">
              <Calendar className="mx-auto mb-4 h-12 w-12 text-blue-400" />
              <h3 className="mb-2 text-lg font-semibold">Auto-Booking</h3>
              <p className="text-sm text-gray-400">
                Checks availability and books appointments automatically
              </p>
            </div>
            <div className="rounded-lg border border-gray-700/50 bg-gray-800/50 p-6 backdrop-blur-sm">
              <Zap className="mx-auto mb-4 h-12 w-12 text-yellow-400" />
              <h3 className="mb-2 text-lg font-semibold">Zero Setup</h3>
              <p className="text-sm text-gray-400">
                Just connect your calendar and start converting leads
              </p>
            </div>
          </div>

          {/* Lead Capture Form */}
          <Card className="mx-auto max-w-md border-gray-700 bg-gray-800/50 backdrop-blur-sm">
            <CardHeader>
              <CardTitle className="text-2xl text-white">Get Started Free</CardTitle>
              <CardDescription className="text-gray-400">
                Try our AI assistant now. We'll send you a WhatsApp message to demo the experience.
              </CardDescription>
            </CardHeader>
            <CardContent>
              {success ? (
                <div className="space-y-4 text-center">
                  <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-green-500/20">
                    <CheckCircle className="h-8 w-8 text-green-400" />
                  </div>
                  <h3 className="text-xl font-semibold text-white">Check Your WhatsApp!</h3>
                  <p className="text-gray-400">
                    Our AI assistant just sent you a message. Reply to experience the magic! ✨
                  </p>
                  <Button
                    onClick={() => setSuccess(false)}
                    variant="outline"
                    className="border-gray-600 text-white hover:bg-gray-700"
                  >
                    Submit Another
                  </Button>
                </div>
              ) : (
                <form onSubmit={handleSubmit} className="space-y-4">
                  <div className="space-y-2">
                    <Label htmlFor="name" className="text-white">
                      Your Name
                    </Label>
                    <Input
                      id="name"
                      type="text"
                      placeholder="John Doe"
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      required
                      className="border-gray-600 bg-gray-900/50 text-white placeholder:text-gray-500"
                    />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="phone" className="text-white">
                      WhatsApp Number
                    </Label>
                    <Input
                      id="phone"
                      type="tel"
                      placeholder="+1234567890"
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                      required
                      className="border-gray-600 bg-gray-900/50 text-white placeholder:text-gray-500"
                    />
                    <p className="text-xs text-gray-500">Include country code (e.g., +1 for US)</p>
                  </div>

                  {error && (
                    <div className="rounded-lg border border-red-500/50 bg-red-500/10 p-3 text-sm text-red-400">
                      {error}
                    </div>
                  )}

                  <Button
                    type="submit"
                    disabled={loading}
                    className="w-full bg-gradient-to-r from-purple-600 to-blue-600 text-white hover:from-purple-700 hover:to-blue-700"
                  >
                    {loading ? (
                      <span className="flex items-center gap-2">
                        <svg className="h-4 w-4 animate-spin" viewBox="0 0 24 24">
                          <circle
                            className="opacity-25"
                            cx="12"
                            cy="12"
                            r="10"
                            stroke="currentColor"
                            strokeWidth="4"
                            fill="none"
                          />
                          <path
                            className="opacity-75"
                            fill="currentColor"
                            d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"
                          />
                        </svg>
                        Processing...
                      </span>
                    ) : (
                      'Try It Now (Free)'
                    )}
                  </Button>
                </form>
              )}
            </CardContent>
          </Card>

          {/* Trust Indicators */}
          <p className="mt-8 text-sm text-gray-500">
            🔒 Your data is secure. No credit card required. Cancel anytime.
          </p>
        </div>
      </div>
    </div>
  );
}
