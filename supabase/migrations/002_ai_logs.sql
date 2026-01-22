-- AI Logs Table for Decision Tracking
-- Logs all AI inputs and outputs for debugging

CREATE TABLE ai_logs (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    lead_id UUID REFERENCES leads(id) ON DELETE SET NULL,
    input_history JSONB NOT NULL,
    input_message TEXT NOT NULL,
    output_type TEXT NOT NULL CHECK (output_type IN ('text', 'booking')),
    output_content TEXT NOT NULL,
    model TEXT NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Indexes for efficient querying
CREATE INDEX idx_ai_logs_lead_id ON ai_logs(lead_id);
CREATE INDEX idx_ai_logs_created_at ON ai_logs(created_at DESC);
CREATE INDEX idx_ai_logs_output_type ON ai_logs(output_type);

-- RLS policies
ALTER TABLE ai_logs ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Allow all for authenticated users" ON ai_logs
    FOR ALL USING (auth.role() = 'authenticated');

CREATE POLICY "Allow all for service role" ON ai_logs
    FOR ALL USING (auth.role() = 'service_role');
