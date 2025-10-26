# SSE Stream Module

Server-Sent Events (SSE) implementation for MCP Streamable HTTP transport following spec version 2025-06-18.

## Features

- **SSE Connection Management**: Create and manage SSE streams using better-sse library
- **Automatic Keepalive**: 30-second interval keepalive mechanism (configurable)
- **Connection Resumption**: Support for Last-Event-ID header to resume streams
- **Proxy Buffering Prevention**: X-Accel-Buffering: no header for nginx/proxy compatibility
- **Event Format Compliance**: Follows SSE spec with proper event formatting

## Usage

### Creating an SSE Stream

```typescript
import { createStream } from './sse/index.js';

app.get('/mcp', async (c) => {
  const req = c.req.raw; // Get native Node request
  const res = c.res; // Get native Node response

  const session = await createStream(req, res, 'session-123');

  // Session is now connected and ready to send events
});
```

### Sending Events

```typescript
import { sendEvent } from './sse/index.js';

// Send a JSON-RPC message
const message = {
  jsonrpc: '2.0',
  method: 'notifications/message',
  params: { message: 'Hello from server' }
};

sendEvent(session, message, 'event-001', 'message');
```

### Event Format

Events are formatted according to SSE spec:

```
id: event-001
data: {"jsonrpc":"2.0","method":"notifications/message","params":{...}}

```

### Keepalive

Keepalive is automatic via better-sse's built-in mechanism (30 second interval):

```typescript
// Keepalive is automatic, but you can manually trigger if needed
import { sendKeepAlive } from './sse/index.js';

sendKeepAlive(session);
```

### Closing Streams

```typescript
import { closeStream } from './sse/index.js';

closeStream(session, 'session-123');
```

### Using the SSEStream Class

```typescript
import { SSEStream } from './sse/index.js';

const sseManager = new SSEStream();

// Create stream
const session = await sseManager.createStream(req, res, 'session-123');

// Send event
sseManager.sendEvent(session, data, 'event-001');

// Check if session is active
if (sseManager.isSessionActive('session-123')) {
  console.log('Session is connected');
}

// Get active session count
console.log(`Active sessions: ${sseManager.getActiveSessionCount()}`);

// Close all sessions (e.g., on shutdown)
sseManager.closeAllSessions();
```

## Connection Resumption

The module supports Last-Event-ID header for resuming disconnected streams:

```typescript
// Client reconnects with Last-Event-ID header
// The session will automatically use this ID via trustClientEventId: true

const session = await createStream(req, res, sessionId);
console.log(`Resuming from event: ${session.lastId}`);

// You can use session.lastId to replay missed events
```

## Configuration

Default configuration:

- **Keepalive Interval**: 30 seconds (SSE_KEEPALIVE_INTERVAL)
- **Retry Time**: 2 seconds (SSE_RETRY_TIME)
- **Trust Client Event ID**: true (for resumption support)

## Headers Set

The module automatically sets these headers:

- `Content-Type: text/event-stream`
- `Cache-Control: no-cache`
- `Connection: keep-alive`
- `X-Accel-Buffering: no` (prevents proxy buffering)

## Error Handling

```typescript
try {
  const session = await createStream(req, res, sessionId);
  sendEvent(session, data, eventId);
} catch (error) {
  console.error('SSE error:', error);
}
```

## Integration with MCP

This module is designed for MCP Streamable HTTP transport:

1. **GET /mcp** - Opens SSE stream for server → client messages
2. **POST /mcp** - Receives client → server messages, can return SSE stream
3. **Event Format** - JSON-RPC messages wrapped in SSE events
4. **Session Management** - Tracks sessions via Mcp-Session-Id header

## Thread Safety

The SSEStream class uses a Map to track active sessions. For production use with multiple workers, consider using a shared session store (Redis, etc.).

## Spec Compliance

Implements MCP Streamable HTTP transport spec 2025-06-18:

- ✅ SSE event streaming
- ✅ Last-Event-ID header support
- ✅ Event ID management
- ✅ Automatic keepalive
- ✅ Proxy buffering prevention
- ✅ JSON-RPC message wrapping

## References

- [MCP Specification 2025-06-18](https://modelcontextprotocol.io/specification/2025-06-18/basic/transports)
- [WHATWG SSE Spec](https://html.spec.whatwg.org/multipage/server-sent-events.html)
- [better-sse Documentation](https://github.com/MatthewWid/better-sse)
