/**
 * Type definitions for SSE (Server-Sent Events) module
 */

import type { Session } from 'better-sse';

/**
 * SSE event data structure following MCP spec.
 */
export interface SSEEvent {
  /** Event data (will be JSON stringified) */
  data: unknown;

  /** Optional event ID for resumption support */
  id?: string;

  /** Optional event name (defaults to "message") */
  event?: string;
}

/**
 * SSE connection state
 */
export interface SSEConnectionState {
  /** Unique session ID */
  sessionId: string;

  /** The better-sse Session instance */
  session: Session;

  /** Timestamp when connection was established */
  connectedAt: number;

  /** Last event ID sent */
  lastEventId?: string;

  /** Whether the connection is currently active */
  isActive: boolean;
}

/**
 * Options for creating an SSE stream
 */
export interface SSEStreamOptions {
  /** Session ID for tracking */
  sessionId?: string;

  /** Whether to trust Last-Event-ID header (default: true) */
  trustClientEventId?: boolean;

  /** Keepalive interval in milliseconds (default: 30000) */
  keepAliveInterval?: number;

  /** Client retry interval in milliseconds (default: 2000) */
  retryInterval?: number;

  /** Additional headers to send */
  headers?: Record<string, string>;
}

/**
 * SSE error types
 */
export enum SSEError {
  CONNECTION_FAILED = 'SSE_CONNECTION_FAILED',
  SEND_FAILED = 'SSE_SEND_FAILED',
  SESSION_NOT_FOUND = 'SSE_SESSION_NOT_FOUND',
  SESSION_DISCONNECTED = 'SSE_SESSION_DISCONNECTED',
  INVALID_EVENT_DATA = 'SSE_INVALID_EVENT_DATA',
}

/**
 * SSE event metadata for logging/debugging
 */
export interface SSEEventMetadata {
  /** Event ID */
  id?: string;

  /** Event name */
  event: string;

  /** Timestamp when event was sent */
  timestamp: number;

  /** Size of event data in bytes (approximate) */
  dataSize?: number;
}
