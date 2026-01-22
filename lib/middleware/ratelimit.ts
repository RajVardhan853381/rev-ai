// Simple IP-based Rate Limiting
// Tracks requests per IP address and enforces rate limits

interface RateLimitConfig {
    maxRequests: number;
    windowMs: number;
}

interface RequestLog {
    count: number;
    resetTime: number;
}

// In-memory store for rate limit tracking
const store = new Map<string, RequestLog>();

// Clean up old entries every 5 minutes
setInterval(() => {
    const now = Date.now();
    for (const [key, value] of store.entries()) {
        if (now > value.resetTime) {
            store.delete(key);
        }
    }
}, 5 * 60 * 1000);

/**
 * Check if a request should be rate limited
 * @param identifier - Unique identifier (usually IP address)
 * @param config - Rate limit configuration
 * @returns Object with allowed status and remaining requests
 */
export function checkRateLimit(
    identifier: string,
    config: RateLimitConfig = { maxRequests: 10, windowMs: 60000 }
): { allowed: boolean; remaining: number; resetTime: number } {
    const now = Date.now();
    const key = `${identifier}`;

    let requestLog = store.get(key);

    // Initialize or reset if window expired
    if (!requestLog || now > requestLog.resetTime) {
        requestLog = {
            count: 0,
            resetTime: now + config.windowMs,
        };
        store.set(key, requestLog);
    }

    // Increment request count
    requestLog.count++;

    const allowed = requestLog.count <= config.maxRequests;
    const remaining = Math.max(0, config.maxRequests - requestLog.count);

    return {
        allowed,
        remaining,
        resetTime: requestLog.resetTime,
    };
}

/**
 * Get IP address from request headers
 */
export function getClientIp(request: Request): string {
    const headers = request.headers;

    // Check common headers for IP address
    const forwarded = headers.get('x-forwarded-for');
    if (forwarded) {
        return forwarded.split(',')[0].trim();
    }

    const realIp = headers.get('x-real-ip');
    if (realIp) {
        return realIp;
    }

    // Fallback
    return 'unknown';
}

/**
 * Rate limit middleware helper
 * Returns response if rate limited, undefined if allowed
 */
export function rateLimitMiddleware(
    request: Request,
    config?: RateLimitConfig
): Response | undefined {
    const ip = getClientIp(request);
    const result = checkRateLimit(ip, config);

    if (!result.allowed) {
        const retryAfter = Math.ceil((result.resetTime - Date.now()) / 1000);

        return new Response(
            JSON.stringify({
                error: 'Too many requests',
                retryAfter,
            }),
            {
                status: 429,
                headers: {
                    'Content-Type': 'application/json',
                    'Retry-After': retryAfter.toString(),
                    'X-RateLimit-Limit': config?.maxRequests.toString() || '10',
                    'X-RateLimit-Remaining': '0',
                    'X-RateLimit-Reset': result.resetTime.toString(),
                },
            }
        );
    }

    return undefined;
}
