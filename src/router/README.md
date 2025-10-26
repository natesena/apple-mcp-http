# Message Router Module

The Message Router is a critical component of the apple-mcp-http wrapper that handles routing JSON-RPC messages between multiple HTTP clients and the stdio bridge.

## Overview

The `MessageRouter` class provides:

- **Request/Response Correlation**: Maps request IDs to their originating sessions
- **Automatic Timeout**: 30-second timeout for pending requests
- **Session Management**: Routes responses to the correct client session
- **Notification Broadcasting**: Sends server-initiated notifications to all active sessions
- **Concurrent Client Support**: Handles multiple simultaneous HTTP/SSE connections

## Architecture

```
HTTP Client 1 ──┐
                │
HTTP Client 2 ──┼──> MessageRouter ──> Stdio Bridge ──> apple-mcp
                │         ↑                                 │
HTTP Client N ──┘         │                                 │
                          └─────────────────────────────────┘
                              (responses routed by ID)
```

## API Reference

### `registerRequest(requestId, sessionId, resolve, reject): void`

Registers a new pending request with automatic timeout.

**Parameters:**
- `requestId` (string | number): Unique identifier from JSON-RPC request
- `sessionId` (string): Session ID that made the request
- `resolve` (Function): Promise resolve function
- `reject` (Function): Promise reject function

**Behavior:**
- Stores the request with a 30-second timeout
- Automatically rejects with timeout error if not resolved
- Replaces any existing request with the same ID

**Example:**
```typescript
const promise = new Promise<JsonRpcResponse>((resolve, reject) => {
  router.registerRequest('req-123', 'session-abc', resolve, reject);
});

// Later, when response arrives...
router.resolveRequest('req-123', response);
const result = await promise;
```

### `resolveRequest(requestId, response): void`

Resolves a pending request with the response.

**Parameters:**
- `requestId` (string | number): Request ID from the JSON-RPC response
- `response` (JsonRpcResponse): The JSON-RPC response object

**Behavior:**
- Finds the pending request by ID
- Clears the timeout
- Calls the resolve function
- Removes from pending map
- Logs warning if request not found

**Example:**
```typescript
// When response arrives from stdio bridge
router.resolveRequest('req-123', {
  jsonrpc: '2.0',
  id: 'req-123',
  result: { success: true }
});
```

### `broadcastNotification(notification): void`

Broadcasts a notification to all active sessions.

**Parameters:**
- `notification` (JsonRpcNotification): JSON-RPC notification object

**Behavior:**
- Sends the notification to all registered session callbacks
- Continues broadcasting even if one session fails
- Logs errors for failed broadcasts

**Example:**
```typescript
router.broadcastNotification({
  jsonrpc: '2.0',
  method: 'notifications/initialized',
  params: { version: '1.0' }
});
```

### `registerSession(sessionId, callback): void`

Registers an SSE callback for a session.

**Parameters:**
- `sessionId` (string): Session ID to register
- `callback` (Function): Function to call with JSON-RPC messages

**Behavior:**
- Stores the callback for the session
- Callback will receive notifications and responses

**Example:**
```typescript
router.registerSession('session-abc', (message) => {
  // Send via SSE stream
  sseStream.push(message);
});
```

### `unregisterSession(sessionId): void`

Unregisters a session and cleans up its pending requests.

**Parameters:**
- `sessionId` (string): Session ID to unregister

**Behavior:**
- Removes the session callback
- Finds all pending requests for this session
- Rejects them with "Session closed" error
- Clears their timeouts
- Removes from pending map

**Example:**
```typescript
// When SSE connection closes
router.unregisterSession('session-abc');
```

### `getPendingRequestCount(): number`

Returns the number of pending requests.

### `getSessionCount(): number`

Returns the number of registered sessions.

### `clearAll(): void`

Clears all pending requests and sessions (useful for testing or shutdown).

**Behavior:**
- Clears all timeouts
- Rejects all pending requests
- Removes all sessions

## Usage Example

```typescript
import { messageRouter } from './router/index.js';

// When client makes a request
app.post('/mcp', async (c) => {
  const request = await c.req.json();
  const sessionId = c.req.header('Mcp-Session-Id');

  // Create promise for response
  const responsePromise = new Promise<JsonRpcResponse>((resolve, reject) => {
    messageRouter.registerRequest(request.id, sessionId, resolve, reject);
  });

  // Send to stdio bridge
  stdioBridge.send(request);

  // Wait for response (with 30s timeout)
  const response = await responsePromise;
  return c.json(response);
});

// When response arrives from stdio
stdioBridge.on('message', (response) => {
  messageRouter.resolveRequest(response.id, response);
});

// When SSE stream opens
app.get('/mcp', (c) => {
  const sessionId = c.req.header('Mcp-Session-Id');

  const sseStream = createSSEStream();

  messageRouter.registerSession(sessionId, (message) => {
    sseStream.push(message);
  });

  sseStream.on('close', () => {
    messageRouter.unregisterSession(sessionId);
  });

  return sseStream;
});

// When server notification arrives
stdioBridge.on('notification', (notification) => {
  messageRouter.broadcastNotification(notification);
});
```

## Error Handling

### Timeout Errors
```typescript
try {
  await responsePromise;
} catch (error) {
  // Error: "Request req-123 timed out after 30000ms"
}
```

### Session Closed Errors
```typescript
try {
  await responsePromise;
} catch (error) {
  // Error: "Session session-abc closed"
}
```

### Unknown Request Warnings
```
[ERROR] [MessageRouter] Received response for unknown request req-123
```

## Thread Safety

The MessageRouter is designed for single-threaded Node.js event loop. It is **not** thread-safe for multi-threaded environments.

## Performance Considerations

- Request lookup is O(1) using Map
- Session lookup is O(1) using Map
- Broadcasting is O(n) where n = number of active sessions
- Memory usage scales linearly with:
  - Number of pending requests
  - Number of active sessions

## Testing

See `/tests/message-router.test.ts` for comprehensive tests covering:
- Basic request/response flow
- Timeout mechanisms
- Multiple concurrent clients
- Session cleanup
- Notification broadcasting

Run tests:
```bash
bun run tests/message-router.test.ts
```

## Implementation Notes

1. **Request IDs**: Can be string or number (per JSON-RPC 2.0 spec)
2. **Timeouts**: Fixed at 30 seconds (matches MCP spec recommendations)
3. **Session Binding**: Sessions are tracked separately from authentication
4. **Singleton**: Default export `messageRouter` is a singleton instance
5. **Logging**: All logging goes to stderr to avoid interfering with stdio
