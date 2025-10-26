import { Hono } from 'hono';
import { serve } from '@hono/node-server';
import BetterSSE from 'better-sse';
const { createSession } = BetterSSE;
import { PORT, HOST } from './config/index.js';
import * as logger from './utils/logger.js';
import {
  validateProtocolVersion,
  createVersionErrorResponse,
} from './middleware/protocol-version.js';
import { corsMiddleware } from './middleware/cors.js';
import { securityMiddleware } from './middleware/security.js';
import { mcpRateLimiter } from './middleware/rateLimit.js';
import { StdioBridge } from './bridge/stdio-bridge.js';
import { SessionManager } from './session/session-manager.js';
import { MessageRouter } from './router/message-router.js';
import type { JsonRpcRequest, JsonRpcResponse, JsonRpcMessage } from './types/jsonrpc.js';

// Initialize components
const bridge = new StdioBridge();
const sessionManager = new SessionManager();
const messageRouter = new MessageRouter();

const app = new Hono();

// Apply security middleware globally
app.use('*', corsMiddleware);
app.use('*', securityMiddleware());
app.use('*', mcpRateLimiter);

// Health check endpoint
app.get('/health', (c) => {
  return c.json({
    status: 'ok',
    sessions: sessionManager.getSessionCount(),
    pendingRequests: messageRouter.getPendingRequestCount(),
    bridgeStatus: bridge.isRunning() ? 'running' : 'stopped',
  });
});

// MCP endpoint with protocol version validation
app.post('/mcp', async (c) => {
  try {
    // Validate MCP protocol version
    const versionResult = validateProtocolVersion(c.req);

    if (!versionResult.valid) {
      logger.error(
        `Protocol version validation failed: ${versionResult.error}`
      );
      return c.json(
        createVersionErrorResponse(
          versionResult.version || 'unknown',
          versionResult.error || 'Invalid protocol version'
        ),
        400
      );
    }

    logger.debug(`MCP request using protocol version: ${versionResult.version}`);

    // Parse JSON-RPC request
    const request = await c.req.json<JsonRpcRequest>();

    // Validate JSON-RPC format
    if (request.jsonrpc !== '2.0' || !request.method) {
      return c.json({
        jsonrpc: '2.0',
        error: {
          code: -32600,
          message: 'Invalid Request',
        },
        id: request.id || null,
      }, 400);
    }

    // Get or create session
    let sessionId = c.req.header('Mcp-Session-Id');

    // For initialize requests, create a new session
    if (request.method === 'initialize' && !sessionId) {
      const userId = 'default-user';
      sessionId = sessionManager.createSession(userId);
      logger.info(`Created new session: ${sessionId}`);
    }

    // Validate session for non-initialize requests
    if (request.method !== 'initialize') {
      if (!sessionId) {
        return c.json({
          jsonrpc: '2.0',
          error: {
            code: -32000,
            message: 'Session ID required. Please initialize first.',
          },
          id: request.id || null,
        }, 400);
      }

      const isValid = sessionManager.validateSession(sessionId, 'default-user');
      if (!isValid) {
        return c.json({
          jsonrpc: '2.0',
          error: {
            code: -32001,
            message: 'Invalid or expired session',
          },
          id: request.id || null,
        }, 404);
      }
    }

    // Check if this is a notification (no id field)
    const isNotification = request.id === undefined || request.id === null;

    if (isNotification) {
      bridge.sendMessage(request);

      return c.json({
        jsonrpc: '2.0',
        result: { accepted: true },
        id: null,
      }, 202);
    }

    // Handle request with response
    const response = await new Promise<JsonRpcResponse>((resolve, reject) => {
      messageRouter.registerRequest(
        request.id!,
        sessionId!,
        resolve,
        reject
      );

      try {
        bridge.sendMessage(request);
      } catch (error) {
        reject(error);
      }
    });

    // Set session ID header in response
    c.header('Mcp-Session-Id', sessionId!);

    return c.json(response);
  } catch (error) {
    logger.error('Error handling MCP request:', error);

    return c.json({
      jsonrpc: '2.0',
      error: {
        code: -32603,
        message: error instanceof Error ? error.message : 'Internal error',
      },
      id: null,
    }, 500);
  }
});

// GET /mcp - SSE stream for server-initiated messages
app.get('/mcp', async (c) => {
  const sessionId = c.req.header('Mcp-Session-Id');

  if (!sessionId) {
    return c.json({
      error: 'Session ID required in Mcp-Session-Id header',
    }, 400);
  }

  const isValid = sessionManager.validateSession(sessionId, 'default-user');
  if (!isValid) {
    return c.json({
      error: 'Invalid or expired session',
    }, 404);
  }

  const session = await createSession(c.req.raw, c.res);

  const callback = (message: JsonRpcMessage) => {
    try {
      session.push(JSON.stringify(message), 'message');
    } catch (error) {
      logger.error(`Error pushing message to session ${sessionId}:`, error);
    }
  };

  messageRouter.registerSession(sessionId, callback);

  c.req.raw.signal?.addEventListener('abort', () => {
    messageRouter.unregisterSession(sessionId);
    logger.info(`SSE connection closed for session ${sessionId}`);
  });

  logger.info(`SSE connection opened for session ${sessionId}`);

  return new Response(session.stream, {
    headers: {
      'Content-Type': 'text/event-stream',
      'Cache-Control': 'no-cache',
      'Connection': 'keep-alive',
    },
  });
});

// DELETE /mcp - Terminate session
app.delete('/mcp', (c) => {
  const sessionId = c.req.header('Mcp-Session-Id');

  if (!sessionId) {
    return c.json({
      error: 'Session ID required in Mcp-Session-Id header',
    }, 400);
  }

  sessionManager.deleteSession(sessionId);
  messageRouter.unregisterSession(sessionId);

  logger.info(`Session terminated: ${sessionId}`);

  return c.json({ success: true });
});

// Set up message routing from bridge to router
bridge.onMessage((message: JsonRpcMessage) => {
  if ('id' in message && message.id !== null && message.id !== undefined) {
    messageRouter.resolveRequest(message.id, message as JsonRpcResponse);
  } else {
    messageRouter.broadcastNotification(message as any);
  }
});

// Handle bridge errors
bridge.onError((error: Error) => {
  logger.error('Bridge error:', error);
});

// Start the bridge and server
async function startServer() {
  try {
    await bridge.start();
    logger.info('StdioBridge started successfully');

    serve({
      fetch: app.fetch,
      port: PORT,
      hostname: HOST,
    }, (info) => {
      logger.info(`Server started at http://${HOST}:${PORT}`);
      logger.info(`Environment: ${process.env.NODE_ENV || 'development'}`);
      logger.info(`Security: Bound to localhost only (${HOST})`);
      logger.info(`Security: Origin validation enabled`);
      logger.info(`Security: Rate limiting enabled (100 req/15min)`);
      logger.info('MCP Streamable HTTP transport ready');
    });
  } catch (error) {
    logger.error('Failed to start server:', error);
    process.exit(1);
  }
}

// Graceful shutdown
async function shutdown() {
  logger.info('Shutting down...');

  sessionManager.stopCleanup();
  messageRouter.clearAll();
  await bridge.stop();

  logger.info('Shutdown complete');
  process.exit(0);
}

process.on('SIGTERM', shutdown);
process.on('SIGINT', shutdown);

startServer();
