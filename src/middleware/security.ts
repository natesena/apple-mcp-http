import type { Context, Next } from 'hono';

/**
 * Validates that the Origin header is from localhost or is null
 *
 * This prevents DNS rebinding attacks by ensuring requests only come from
 * trusted localhost origins or have no Origin header (e.g., server-to-server)
 *
 * @param req - The request object
 * @returns true if origin is valid, false otherwise
 */
export function validateOrigin(req: Request): boolean {
  const origin = req.headers.get('origin');

  // Allow null origin (e.g., server-to-server requests, curl, etc.)
  if (!origin) {
    return true;
  }

  try {
    const url = new URL(origin);
    const hostname = url.hostname;

    // Allow localhost and 127.0.0.1 on any port
    if (hostname === 'localhost' || hostname === '127.0.0.1' || hostname === '[::1]') {
      return true;
    }

    return false;
  } catch (error) {
    // Invalid URL format
    return false;
  }
}

/**
 * Validates that the Host header is localhost or 127.0.0.1
 *
 * This prevents DNS rebinding attacks by ensuring the Host header
 * matches our expected localhost binding
 *
 * @param req - The request object
 * @returns true if host is valid, false otherwise
 */
export function validateHost(req: Request): boolean {
  const host = req.headers.get('host');

  if (!host) {
    return false;
  }

  // Remove port if present
  const hostname = host.split(':')[0];

  // Allow localhost, 127.0.0.1, and IPv6 localhost
  if (hostname === 'localhost' || hostname === '127.0.0.1' || hostname === '[::1]') {
    return true;
  }

  return false;
}

/**
 * Origin validator class with configurable allowed origins
 */
export class OriginValidator {
  private allowedOrigins: Set<string>;

  /**
   * Creates a new OriginValidator
   *
   * @param allowedOrigins - Array of allowed origin patterns (e.g., ['http://localhost:*', 'http://127.0.0.1:*'])
   */
  constructor(allowedOrigins: string[] = []) {
    this.allowedOrigins = new Set(allowedOrigins);
  }

  /**
   * Checks if an origin matches any allowed pattern
   *
   * @param origin - The origin to validate
   * @returns true if origin is allowed, false otherwise
   */
  isAllowed(origin: string | null): boolean {
    if (!origin) {
      return true;
    }

    try {
      const url = new URL(origin);

      // Check exact matches first
      if (this.allowedOrigins.has(origin)) {
        return true;
      }

      // Check pattern matches (e.g., http://localhost:* matches any localhost port)
      for (const pattern of this.allowedOrigins) {
        if (this.matchesPattern(origin, pattern)) {
          return true;
        }
      }

      // Default to simple localhost validation
      const hostname = url.hostname;
      return hostname === 'localhost' || hostname === '127.0.0.1' || hostname === '[::1]';
    } catch (error) {
      return false;
    }
  }

  /**
   * Matches an origin against a pattern with wildcard support
   *
   * @param origin - The origin to check
   * @param pattern - The pattern to match against (supports * wildcard)
   * @returns true if origin matches pattern
   */
  private matchesPattern(origin: string, pattern: string): boolean {
    if (pattern.includes('*')) {
      // Convert pattern to regex
      const regexPattern = pattern
        .replace(/[.+?^${}()|[\]\\]/g, '\\$&') // Escape special chars
        .replace(/\*/g, '.*'); // Replace * with .*
      const regex = new RegExp(`^${regexPattern}$`);
      return regex.test(origin);
    }

    return origin === pattern;
  }

  /**
   * Middleware function for Hono
   */
  middleware() {
    return async (c: Context, next: Next) => {
      const origin = c.req.header('origin');

      if (!this.isAllowed(origin || null)) {
        return c.json({ error: 'Invalid origin' }, 403);
      }

      await next();
    };
  }
}

/**
 * Security middleware for validating Origin and Host headers
 *
 * This middleware prevents DNS rebinding attacks by ensuring requests
 * come from localhost origins only
 */
export function securityMiddleware() {
  return async (c: Context, next: Next) => {
    const req = c.req.raw;

    // Validate Origin header
    if (!validateOrigin(req)) {
      return c.json({
        error: 'Forbidden: Invalid origin. Only localhost origins are allowed.'
      }, 403);
    }

    // Validate Host header
    if (!validateHost(req)) {
      return c.json({
        error: 'Forbidden: Invalid host. Only localhost is allowed.'
      }, 403);
    }

    await next();
  };
}
