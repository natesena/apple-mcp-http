import type { Context, Next } from 'hono';

/**
 * Rate limiter configuration
 */
interface RateLimitConfig {
  /** Maximum number of requests allowed in the time window */
  maxRequests: number;
  /** Time window in milliseconds */
  windowMs: number;
  /** Message to return when rate limit is exceeded */
  message?: string;
  /** Whether to include rate limit headers in responses */
  includeHeaders?: boolean;
}

/**
 * Rate limit store entry
 */
interface RateLimitEntry {
  count: number;
  resetTime: number;
}

/**
 * Simple in-memory rate limiter middleware for Hono
 *
 * Tracks requests by IP address and enforces a maximum number of requests
 * per time window. Automatically cleans up expired entries.
 */
export class RateLimiter {
  private store: Map<string, RateLimitEntry>;
  private config: Required<RateLimitConfig>;

  constructor(config: RateLimitConfig) {
    this.store = new Map();
    this.config = {
      maxRequests: config.maxRequests,
      windowMs: config.windowMs,
      message: config.message || 'Too many requests, please try again later',
      includeHeaders: config.includeHeaders ?? true
    };

    // Clean up expired entries every minute
    setInterval(() => this.cleanup(), 60000);
  }

  /**
   * Get client identifier from request (IP address)
   */
  private getClientId(c: Context): string {
    // Try to get real IP from common proxy headers
    const forwarded = c.req.header('x-forwarded-for');
    if (forwarded) {
      return forwarded.split(',')[0].trim();
    }

    const realIp = c.req.header('x-real-ip');
    if (realIp) {
      return realIp;
    }

    // Fall back to direct connection IP
    // Note: In Hono with node-server, we might not have direct access to IP
    // This is a limitation for localhost-only servers
    return 'localhost';
  }

  /**
   * Clean up expired entries from the store
   */
  private cleanup(): void {
    const now = Date.now();
    for (const [key, entry] of this.store.entries()) {
      if (now > entry.resetTime) {
        this.store.delete(key);
      }
    }
  }

  /**
   * Middleware function for Hono
   */
  middleware() {
    return async (c: Context, next: Next) => {
      const clientId = this.getClientId(c);
      const now = Date.now();

      let entry = this.store.get(clientId);

      // Create new entry or reset if window has passed
      if (!entry || now > entry.resetTime) {
        entry = {
          count: 0,
          resetTime: now + this.config.windowMs
        };
        this.store.set(clientId, entry);
      }

      // Increment request count
      entry.count++;

      // Calculate remaining requests and time until reset
      const remaining = Math.max(0, this.config.maxRequests - entry.count);
      const resetTime = Math.ceil((entry.resetTime - now) / 1000);

      // Add rate limit headers if enabled
      if (this.config.includeHeaders) {
        c.header('X-RateLimit-Limit', this.config.maxRequests.toString());
        c.header('X-RateLimit-Remaining', remaining.toString());
        c.header('X-RateLimit-Reset', resetTime.toString());
      }

      // Check if limit exceeded
      if (entry.count > this.config.maxRequests) {
        return c.json({
          error: this.config.message,
          retryAfter: resetTime
        }, 429);
      }

      await next();
    };
  }

  /**
   * Reset rate limit for a specific client
   */
  reset(clientId: string): void {
    this.store.delete(clientId);
  }

  /**
   * Clear all rate limit data
   */
  clear(): void {
    this.store.clear();
  }
}

/**
 * Create a rate limiter middleware with default MCP server settings
 *
 * Default: 100 requests per 15 minutes
 */
export function createRateLimiter(config?: Partial<RateLimitConfig>) {
  const rateLimiter = new RateLimiter({
    maxRequests: config?.maxRequests ?? 100,
    windowMs: config?.windowMs ?? 15 * 60 * 1000, // 15 minutes
    message: config?.message,
    includeHeaders: config?.includeHeaders
  });

  return rateLimiter.middleware();
}

/**
 * Pre-configured rate limiter for MCP server
 * 100 requests per 15 minutes
 */
export const mcpRateLimiter = createRateLimiter();
