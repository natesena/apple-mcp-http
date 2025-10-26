import { cors } from 'hono/cors';

/**
 * CORS middleware configuration for the MCP HTTP server
 *
 * Security considerations:
 * - Only allows localhost origins on any port
 * - Restricts to necessary HTTP methods for MCP protocol
 * - Allows MCP-specific headers for session management and protocol version
 * - Enables credentials for authenticated requests
 */
export const corsMiddleware = cors({
  // Allow localhost origins on any port
  origin: (origin) => {
    // Allow requests with no origin (e.g., curl, server-to-server)
    if (!origin) {
      return '*';
    }

    try {
      const url = new URL(origin);
      const hostname = url.hostname;

      // Allow localhost, 127.0.0.1, and IPv6 localhost on any port
      if (hostname === 'localhost' || hostname === '127.0.0.1' || hostname === '[::1]') {
        return origin;
      }

      // Reject all other origins
      return '';
    } catch (error) {
      // Invalid origin URL
      return '';
    }
  },

  // Allow only necessary HTTP methods for MCP protocol
  allowMethods: ['GET', 'POST', 'DELETE', 'OPTIONS'],

  // Allow headers required for MCP protocol
  allowHeaders: [
    'Content-Type',
    'Authorization',
    'Mcp-Session-Id',
    'MCP-Protocol-Version',
    'Last-Event-ID'
  ],

  // Expose headers that clients may need to read
  exposeHeaders: [
    'Mcp-Session-Id',
    'MCP-Protocol-Version'
  ],

  // Allow credentials (cookies, authorization headers)
  credentials: true,

  // Cache preflight requests for 10 minutes
  maxAge: 600
});

/**
 * Strict CORS middleware that only allows specific localhost origins
 * Use this for production environments where more strict control is needed
 */
export const strictCorsMiddleware = cors({
  // Only allow specific localhost origins
  origin: [
    'http://localhost:3000',
    'http://localhost:3001',
    'http://localhost:5173', // Vite default
    'http://localhost:8080',
    'http://127.0.0.1:3000',
    'http://127.0.0.1:3001',
    'http://127.0.0.1:5173',
    'http://127.0.0.1:8080'
  ],

  allowMethods: ['GET', 'POST', 'DELETE', 'OPTIONS'],

  allowHeaders: [
    'Content-Type',
    'Authorization',
    'Mcp-Session-Id',
    'MCP-Protocol-Version',
    'Last-Event-ID'
  ],

  exposeHeaders: [
    'Mcp-Session-Id',
    'MCP-Protocol-Version'
  ],

  credentials: true,
  maxAge: 600
});
