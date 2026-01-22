// Twilio Signature Validator
// Validates incoming Twilio webhook requests

import crypto from 'crypto';

/**
 * Validate Twilio request signature
 * @param authToken - Twilio auth token
 * @param signature - X-Twilio-Signature header value
 * @param url - Full request URL
 * @param params - Request parameters
 * @returns true if signature is valid
 */
export function validateTwilioSignature(
    authToken: string,
    signature: string,
    url: string,
    params: Record<string, string>
): boolean {
    // Sort parameters alphabetically and concatenate
    const data = Object.keys(params)
        .sort()
        .reduce((acc, key) => acc + key + params[key], url);

    // Create HMAC SHA1 signature
    const expectedSignature = crypto
        .createHmac('sha1', authToken)
        .update(Buffer.from(data, 'utf-8'))
        .digest('base64');

    // Compare signatures
    return crypto.timingSafeEqual(
        Buffer.from(signature),
        Buffer.from(expectedSignature)
    );
}
