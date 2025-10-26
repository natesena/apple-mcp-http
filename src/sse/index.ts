/**
 * SSE (Server-Sent Events) Module
 *
 * Provides SSE streaming capabilities for MCP Streamable HTTP transport.
 *
 * @module sse
 */

export {
  SSEStream,
  sseStream,
  createStream,
  sendEvent,
  sendKeepAlive,
  closeStream,
} from './sse-stream.js';

export type {
  SSEEvent,
  SSEConnectionState,
  SSEStreamOptions,
  SSEEventMetadata,
} from './types.js';

export { SSEError } from './types.js';
