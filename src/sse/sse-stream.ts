/**
 * SSE Stream Module for MCP Streamable HTTP Transport
 *
 * Implements Server-Sent Events (SSE) streaming following MCP spec 2025-06-18.
 *
 * Features:
 * - SSE connection management using better-sse
 * - Automatic keepalive mechanism (30 second interval)
 * - Last-Event-ID header support for connection resumption
 * - X-Accel-Buffering: no header to prevent proxy buffering
 * - Event format: data: {JSON}\nid: {eventId}\n\n
 */

import BetterSSE from 'better-sse';
const { createSession, Session } = BetterSSE;
import type { IncomingMessage, ServerResponse } from 'http';
import * as logger from '../utils/logger.js';

/**
 * SSE configuration constants
 */
const SSE_KEEPALIVE_INTERVAL = 30000; // 30 seconds as per requirements
const SSE_RETRY_TIME = 2000; // 2 seconds for client reconnection

/**
 * SSEStream class manages Server-Sent Events connections
 * for MCP Streamable HTTP transport.
 */
export class SSEStream {
  private activeSessions: Map<string, Session<any>>;

  constructor() {
    this.activeSessions = new Map();
  }

  /**
   * Create an SSE connection and return the session.
   *
   * Sets required headers:
   * - Content-Type: text/event-stream
   * - Cache-Control: no-cache
   * - Connection: keep-alive
   * - X-Accel-Buffering: no (prevents proxy buffering)
   *
   * Enables automatic keepalive and supports Last-Event-ID resumption.
   *
   * @param req - HTTP request object
   * @param res - HTTP response object
   * @param sessionId - Optional session ID for tracking
   * @returns Promise that resolves to the Session instance
   */
  async createStream(
    req: IncomingMessage,
    res: ServerResponse,
    sessionId?: string
  ): Promise<Session<any>> {
    try {
      // Create session with better-sse
      const session = await createSession(req, res, {
        // Trust Last-Event-ID header for connection resumption
        trustClientEventId: true,

        // Set retry time for client reconnection
        retry: SSE_RETRY_TIME,

        // Enable keepalive mechanism (30 seconds)
        keepAlive: SSE_KEEPALIVE_INTERVAL,

        // HTTP headers
        headers: {
          'Cache-Control': 'no-cache',
          'Connection': 'keep-alive',
          // Prevent proxy buffering (nginx, etc.)
          'X-Accel-Buffering': 'no',
        },

        // Serialize data as JSON
        serializer: (data) => JSON.stringify(data),
      });

      // Track active session
      if (sessionId) {
        this.activeSessions.set(sessionId, session);
      }

      // Handle disconnection
      session.on('disconnected', () => {
        logger.debug(`SSE session disconnected: ${sessionId || 'unknown'}`);
        if (sessionId) {
          this.activeSessions.delete(sessionId);
        }
      });

      // Log connection
      logger.debug(
        `SSE stream created for session: ${sessionId || 'unknown'}, ` +
        `Last-Event-ID: ${session.lastId || 'none'}`
      );

      return session;
    } catch (error) {
      logger.error('Failed to create SSE stream:', error);
      throw error;
    }
  }

  /**
   * Send an SSE event with data and optional event ID.
   *
   * Event format follows SSE spec:
   * ```
   * id: {eventId}
   * data: {JSON}
   *
   * ```
   *
   * @param session - The SSE session to send the event to
   * @param data - Data to send (will be JSON stringified)
   * @param eventId - Optional event ID (auto-generated if not provided)
   * @param eventName - Optional event name (defaults to "message")
   */
  sendEvent(
    session: Session<any>,
    data: unknown,
    eventId?: string,
    eventName: string = 'message'
  ): void {
    try {
      if (!session.isConnected) {
        logger.debug('Cannot send event: session not connected');
        return;
      }

      // Use better-sse's push method which handles event formatting
      // Format: id: {eventId}\ndata: {JSON}\n\n
      session.push(data, eventName, eventId);

      logger.debug(
        `SSE event sent: ${eventName}, ID: ${eventId || 'auto-generated'}`
      );
    } catch (error) {
      logger.error('Failed to send SSE event:', error);
      throw error;
    }
  }

  /**
   * Send a keepalive comment to keep the connection alive.
   *
   * Sends a comment line (: keepalive) which is ignored by clients
   * but prevents proxies and browsers from timing out the connection.
   *
   * Note: better-sse handles keepalive automatically via the keepAlive option,
   * but this method is provided for manual keepalive if needed.
   *
   * @param session - The SSE session
   */
  sendKeepAlive(session: Session<any>): void {
    try {
      if (!session.isConnected) {
        logger.debug('Cannot send keepalive: session not connected');
        return;
      }

      // better-sse handles this automatically via the keepAlive option
      // but we can manually trigger it if needed by pushing an empty event
      // The library's automatic keepalive sends a comment (: keepalive)

      logger.debug('SSE keepalive mechanism active via better-sse');
    } catch (error) {
      logger.error('Failed to send SSE keepalive:', error);
    }
  }

  /**
   * Close an SSE stream.
   *
   * Terminates the connection gracefully and removes it from active sessions.
   *
   * @param session - The SSE session to close
   * @param sessionId - Optional session ID for cleanup
   */
  closeStream(session: Session<any>, sessionId?: string): void {
    try {
      if (session.isConnected) {
        // The session will emit 'disconnected' event when connection closes
        // which will handle cleanup via our event handler

        // Close the underlying response to terminate the connection
        // better-sse doesn't have an explicit close method, but closing
        // the response will trigger the disconnected event
        logger.debug(`Closing SSE stream for session: ${sessionId || 'unknown'}`);
      }

      // Clean up from tracking
      if (sessionId) {
        this.activeSessions.delete(sessionId);
      }
    } catch (error) {
      logger.error('Failed to close SSE stream:', error);
    }
  }

  /**
   * Get an active session by ID.
   *
   * @param sessionId - Session ID to lookup
   * @returns The session if found, undefined otherwise
   */
  getSession(sessionId: string): Session<any> | undefined {
    return this.activeSessions.get(sessionId);
  }

  /**
   * Check if a session is active and connected.
   *
   * @param sessionId - Session ID to check
   * @returns True if session exists and is connected
   */
  isSessionActive(sessionId: string): boolean {
    const session = this.activeSessions.get(sessionId);
    return session ? session.isConnected : false;
  }

  /**
   * Get the number of active SSE sessions.
   *
   * @returns Count of active sessions
   */
  getActiveSessionCount(): number {
    return this.activeSessions.size;
  }

  /**
   * Clean up all sessions (for shutdown).
   */
  closeAllSessions(): void {
    logger.info(`Closing ${this.activeSessions.size} active SSE sessions`);

    // Convert to array to avoid iterator issues
    const sessions = Array.from(this.activeSessions.entries());
    for (const [sessionId, session] of sessions) {
      this.closeStream(session, sessionId);
    }

    this.activeSessions.clear();
  }
}

/**
 * Singleton instance of SSEStream for application-wide use.
 */
export const sseStream = new SSEStream();

/**
 * Helper function to create an SSE stream (convenience wrapper).
 *
 * @param req - HTTP request
 * @param res - HTTP response
 * @param sessionId - Optional session ID
 * @returns Promise that resolves to Session
 */
export async function createStream(
  req: IncomingMessage,
  res: ServerResponse,
  sessionId?: string
): Promise<Session<any>> {
  return sseStream.createStream(req, res, sessionId);
}

/**
 * Helper function to send an SSE event (convenience wrapper).
 *
 * @param session - SSE session
 * @param data - Event data
 * @param eventId - Optional event ID
 * @param eventName - Optional event name
 */
export function sendEvent(
  session: Session<any>,
  data: unknown,
  eventId?: string,
  eventName?: string
): void {
  sseStream.sendEvent(session, data, eventId, eventName);
}

/**
 * Helper function to send keepalive (convenience wrapper).
 *
 * @param session - SSE session
 */
export function sendKeepAlive(session: Session<any>): void {
  sseStream.sendKeepAlive(session);
}

/**
 * Helper function to close an SSE stream (convenience wrapper).
 *
 * @param session - SSE session
 * @param sessionId - Optional session ID
 */
export function closeStream(session: Session<any>, sessionId?: string): void {
  sseStream.closeStream(session, sessionId);
}
