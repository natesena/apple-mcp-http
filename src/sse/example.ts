/**
 * Example usage of the SSE stream module
 *
 * This file demonstrates how to use the SSE module with Hono and MCP.
 */

import type { Context } from 'hono';
import { createStream, sendEvent, closeStream } from './sse-stream.js';

/**
 * Example: Create SSE endpoint with GET /mcp
 */
export async function handleSSEConnection(c: Context) {
  try {
    // Get session ID from header (or generate one)
    const sessionId = c.req.header('Mcp-Session-Id') || crypto.randomUUID();

    // Note: Hono's context doesn't directly expose Node's req/res
    // You'll need to use @hono/node-server and access raw req/res
    // This is a conceptual example - actual implementation depends on your setup

    // const req = c.req.raw; // Get native request
    // const res = getRawResponse(c); // Get native response

    // For now, this is a conceptual example:
    /*
    const session = await createStream(req, res, sessionId);

    // Session is now open and keepalive is automatic

    // Send initial connection message
    sendEvent(
      session,
      {
        jsonrpc: '2.0',
        method: 'notifications/message',
        params: {
          message: 'SSE stream connected',
          sessionId: sessionId,
        },
      },
      `init-${Date.now()}`,
      'message'
    );

    // The stream will stay open until client disconnects
    // or you call closeStream(session, sessionId)
    */

    return c.text('SSE stream setup - see actual implementation in routes', 200);
  } catch (error) {
    console.error('SSE connection error:', error);
    return c.json({ error: 'Failed to create SSE stream' }, 500);
  }
}

/**
 * Example: Send JSON-RPC notification via SSE
 */
export function sendNotification(
  session: any, // Session<any>
  method: string,
  params: any
) {
  const notification = {
    jsonrpc: '2.0',
    method,
    params,
  };

  sendEvent(
    session,
    notification,
    `notif-${Date.now()}`,
    'notification'
  );
}

/**
 * Example: Send JSON-RPC response via SSE
 */
export function sendResponse(
  session: any, // Session<any>
  id: string | number,
  result: any
) {
  const response = {
    jsonrpc: '2.0',
    id,
    result,
  };

  sendEvent(
    session,
    response,
    `resp-${id}-${Date.now()}`,
    'response'
  );
}

/**
 * Example: Handle client disconnection
 */
export function handleDisconnection(session: any, sessionId: string) {
  console.log(`Client disconnected: ${sessionId}`);
  closeStream(session, sessionId);
}

/**
 * Example: Resume stream after reconnection
 *
 * When a client reconnects with Last-Event-ID header,
 * you can replay events that occurred after that ID.
 */
export async function handleResumeStream(
  c: Context,
  lastEventId: string,
  sessionId: string
) {
  console.log(`Resuming stream from event: ${lastEventId}`);

  // In a real implementation, you would:
  // 1. Look up missed events from a queue/database
  // 2. Replay them to the new session
  // 3. Continue with live events

  // Example structure:
  /*
  const session = await createStream(req, res, sessionId);

  // Replay missed events
  const missedEvents = await getMissedEvents(lastEventId);
  for (const event of missedEvents) {
    sendEvent(session, event.data, event.id, event.type);
  }

  // Now session is caught up and will receive live events
  */

  return c.text('Stream resumed', 200);
}

/**
 * Example data structures for event storage (if implementing resumption)
 */
interface StoredEvent {
  id: string;
  type: string;
  data: any;
  timestamp: number;
  sessionId: string;
}

/**
 * Example: Store events for resumption support
 */
const eventStore = new Map<string, StoredEvent[]>();

export function storeEvent(
  sessionId: string,
  eventId: string,
  eventType: string,
  data: any
) {
  if (!eventStore.has(sessionId)) {
    eventStore.set(sessionId, []);
  }

  eventStore.get(sessionId)!.push({
    id: eventId,
    type: eventType,
    data,
    timestamp: Date.now(),
    sessionId,
  });

  // Cleanup old events (keep last 100 per session)
  const events = eventStore.get(sessionId)!;
  if (events.length > 100) {
    eventStore.set(sessionId, events.slice(-100));
  }
}

export function getMissedEvents(
  sessionId: string,
  lastEventId: string
): StoredEvent[] {
  const events = eventStore.get(sessionId) || [];
  const lastIndex = events.findIndex(e => e.id === lastEventId);

  if (lastIndex === -1) {
    // Event ID not found, return recent events
    return events.slice(-10);
  }

  // Return events after the last received one
  return events.slice(lastIndex + 1);
}

/**
 * Example: Clean up old session data
 */
export function cleanupSession(sessionId: string) {
  eventStore.delete(sessionId);
}
