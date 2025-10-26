/**
 * Message router for apple-mcp-http
 *
 * Routes JSON-RPC messages between HTTP clients and the stdio bridge.
 * Handles request/response correlation, timeouts, and notifications broadcasting.
 */

import type { JsonRpcMessage, JsonRpcNotification, JsonRpcResponse } from '../types/jsonrpc.js';
import * as logger from '../utils/logger.js';

/**
 * Pending request data structure
 */
interface PendingRequest {
  sessionId: string;
  resolve: (response: JsonRpcResponse) => void;
  reject: (error: Error) => void;
  timeout: NodeJS.Timeout;
}

/**
 * SSE callback function type
 */
type SseCallback = (message: JsonRpcMessage) => void;

/**
 * Request timeout in milliseconds (30 seconds)
 */
const REQUEST_TIMEOUT = 30 * 1000;

/**
 * MessageRouter class handles routing of JSON-RPC messages
 *
 * Features:
 * - Request/response correlation via request IDs
 * - Automatic timeout after 30 seconds
 * - Session-based routing for multiple concurrent clients
 * - Notification broadcasting to all active sessions
 * - SSE callback registration for server-initiated messages
 */
export class MessageRouter {
  private pendingRequests: Map<string | number, PendingRequest>;
  private sessionCallbacks: Map<string, SseCallback>;

  constructor() {
    this.pendingRequests = new Map();
    this.sessionCallbacks = new Map();
  }

  /**
   * Registers a new pending request with automatic timeout
   *
   * @param requestId - Unique identifier for the request (from JSON-RPC id field)
   * @param sessionId - Session ID that made the request
   * @param resolve - Promise resolve function to call when response arrives
   * @param reject - Promise reject function to call on timeout or error
   */
  registerRequest(
    requestId: string | number,
    sessionId: string,
    resolve: (response: JsonRpcResponse) => void,
    reject: (error: Error) => void
  ): void {
    // Clear any existing timeout for this request ID
    const existing = this.pendingRequests.get(requestId);
    if (existing) {
      clearTimeout(existing.timeout);
      logger.debug(`[MessageRouter] Replacing existing request ${requestId}`);
    }

    // Create timeout handler
    const timeout = setTimeout(() => {
      const pending = this.pendingRequests.get(requestId);
      if (pending) {
        this.pendingRequests.delete(requestId);
        const error = new Error(
          `Request ${requestId} timed out after ${REQUEST_TIMEOUT}ms`
        );
        pending.reject(error);
        logger.error(
          `[MessageRouter] Request ${requestId} timed out for session ${sessionId}`
        );
      }
    }, REQUEST_TIMEOUT);

    // Store the pending request
    this.pendingRequests.set(requestId, {
      sessionId,
      resolve,
      reject,
      timeout,
    });

    logger.debug(
      `[MessageRouter] Registered request ${requestId} for session ${sessionId}`
    );
  }

  /**
   * Resolves a pending request with the response
   *
   * Finds the pending request by ID and calls its resolve function.
   * If the request is not found, logs a warning.
   *
   * @param requestId - Request ID from the JSON-RPC response
   * @param response - JSON-RPC response object
   */
  resolveRequest(requestId: string | number, response: JsonRpcResponse): void {
    const pending = this.pendingRequests.get(requestId);

    if (!pending) {
      logger.error(
        `[MessageRouter] Received response for unknown request ${requestId}`
      );
      return;
    }

    // Clear the timeout
    clearTimeout(pending.timeout);

    // Remove from pending map
    this.pendingRequests.delete(requestId);

    // Resolve the promise
    pending.resolve(response);

    logger.debug(
      `[MessageRouter] Resolved request ${requestId} for session ${pending.sessionId}`
    );
  }

  /**
   * Broadcasts a notification to all active sessions
   *
   * Server-initiated notifications are sent to all connected clients
   * via their registered SSE callbacks.
   *
   * @param notification - JSON-RPC notification object
   */
  broadcastNotification(notification: JsonRpcNotification): void {
    logger.debug(
      `[MessageRouter] Broadcasting notification '${notification.method}' to ${this.sessionCallbacks.size} session(s)`
    );

    for (const [sessionId, callback] of this.sessionCallbacks.entries()) {
      try {
        callback(notification);
      } catch (error) {
        logger.error(
          `[MessageRouter] Error broadcasting to session ${sessionId}:`,
          error
        );
        // Continue broadcasting to other sessions even if one fails
      }
    }
  }

  /**
   * Registers an SSE callback for a session
   *
   * This callback will be invoked when:
   * - Server-initiated notifications need to be sent
   * - Responses arrive for requests made by this session
   *
   * @param sessionId - Session ID to register the callback for
   * @param callback - Function to call with JSON-RPC messages
   */
  registerSession(sessionId: string, callback: SseCallback): void {
    this.sessionCallbacks.set(sessionId, callback);
    logger.debug(
      `[MessageRouter] Registered SSE callback for session ${sessionId}`
    );
  }

  /**
   * Unregisters an SSE callback for a session
   *
   * Called when a session ends or the SSE connection is closed.
   * Also cleans up any pending requests for this session.
   *
   * @param sessionId - Session ID to unregister
   */
  unregisterSession(sessionId: string): void {
    // Remove the callback
    const removed = this.sessionCallbacks.delete(sessionId);

    if (removed) {
      logger.debug(
        `[MessageRouter] Unregistered SSE callback for session ${sessionId}`
      );
    }

    // Clean up pending requests for this session
    const pendingToRemove: Array<string | number> = [];

    for (const [requestId, pending] of this.pendingRequests.entries()) {
      if (pending.sessionId === sessionId) {
        clearTimeout(pending.timeout);
        pendingToRemove.push(requestId);
        pending.reject(new Error(`Session ${sessionId} closed`));
      }
    }

    for (const requestId of pendingToRemove) {
      this.pendingRequests.delete(requestId);
    }

    if (pendingToRemove.length > 0) {
      logger.debug(
        `[MessageRouter] Cleaned up ${pendingToRemove.length} pending request(s) for session ${sessionId}`
      );
    }
  }

  /**
   * Gets the number of pending requests
   *
   * @returns Number of pending requests
   */
  getPendingRequestCount(): number {
    return this.pendingRequests.size;
  }

  /**
   * Gets the number of registered sessions
   *
   * @returns Number of active session callbacks
   */
  getSessionCount(): number {
    return this.sessionCallbacks.size;
  }

  /**
   * Clears all pending requests and session callbacks (useful for testing or shutdown)
   */
  clearAll(): void {
    // Clear all timeouts
    for (const pending of this.pendingRequests.values()) {
      clearTimeout(pending.timeout);
      pending.reject(new Error('Router cleared'));
    }

    this.pendingRequests.clear();
    this.sessionCallbacks.clear();

    logger.debug('[MessageRouter] Cleared all pending requests and sessions');
  }
}

/**
 * Default singleton instance
 */
export const messageRouter = new MessageRouter();
