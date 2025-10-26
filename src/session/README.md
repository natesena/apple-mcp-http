# Session Management Module

Secure session management for apple-mcp-http with automatic cleanup and user binding.

## Features

- **Cryptographically Secure**: Uses `crypto.randomUUID()` for session ID generation
- **User Binding**: Sessions are bound to specific user IDs
- **Automatic Expiration**: Sessions expire after 30 minutes of inactivity
- **Auto Cleanup**: Expired sessions are automatically removed every 5 minutes
- **Type Safe**: Full TypeScript support with exported interfaces

## Usage

### Import

```typescript
import { sessionManager, SessionManager, type Session } from './session/index.js';
```

### Create a Session

```typescript
const sessionId = sessionManager.createSession('user123');
// Returns: '550e8400-e29b-41d4-a716-446655440000' (UUID v4)
```

### Validate a Session

```typescript
const isValid = sessionManager.validateSession(sessionId, 'user123');
// Returns: true if valid, false if expired or user mismatch
```

### Delete a Session

```typescript
sessionManager.deleteSession(sessionId);
```

### Get Session Details

```typescript
const session = sessionManager.getSession(sessionId);
// Returns: Session | undefined
```

### Get Active Session Count

```typescript
const count = sessionManager.getSessionCount();
```

## Session Interface

```typescript
interface Session {
  id: string;           // UUID v4 session identifier
  userId: string;       // Bound user identifier
  createdAt: number;    // Timestamp (ms) of creation
  lastActivity: number; // Timestamp (ms) of last validation
}
```

## Configuration

- **SESSION_TIMEOUT**: 30 minutes (30 * 60 * 1000 ms)
- **CLEANUP_INTERVAL**: 5 minutes (5 * 60 * 1000 ms)

## Security Features

### 1. Cryptographic Session IDs

Session IDs are generated using Node.js's `crypto.randomUUID()`, which provides
cryptographically secure UUIDs that are resistant to prediction and collision.

### 2. User Binding

Sessions are always bound to a specific user ID. Validation requires both:
- Valid session ID
- Matching user ID

This prevents session hijacking across different users.

### 3. Automatic Expiration

Sessions expire after 30 minutes of inactivity. Each successful validation
updates the `lastActivity` timestamp, extending the session lifetime.

### 4. Automatic Cleanup

A background timer runs every 5 minutes to remove expired sessions from memory,
preventing memory leaks from abandoned sessions.

## Example: HTTP Middleware

```typescript
import { sessionManager } from './session/index.js';

function validateSessionMiddleware(req, res, next) {
  const sessionId = req.headers['mcp-session-id'];
  const userId = req.user?.id; // From auth middleware

  if (!sessionManager.validateSession(sessionId, userId)) {
    return res.status(401).json({ error: 'Invalid session' });
  }

  next();
}
```

## Example: Creating Custom Manager

```typescript
import { SessionManager } from './session/index.js';

// Create a separate instance with its own storage
const customManager = new SessionManager();

const sessionId = customManager.createSession('user456');
const isValid = customManager.validateSession(sessionId, 'user456');

// Don't forget to stop cleanup when done
customManager.stopCleanup();
```

## Testing

Run the test suite:

```bash
npx tsx tests/session-manager.test.ts
```

## API Reference

### `createSession(userId: string): string`

Creates a new session for the specified user.

- **Parameters**: `userId` - User identifier to bind the session to
- **Returns**: Secure session ID (UUID v4)

### `validateSession(sessionId: string, userId: string): boolean`

Validates a session and updates its last activity timestamp.

- **Parameters**:
  - `sessionId` - Session ID to validate
  - `userId` - User ID that must match the session's bound user
- **Returns**: `true` if valid and not expired, `false` otherwise

### `deleteSession(sessionId: string): void`

Deletes a session immediately.

- **Parameters**: `sessionId` - Session ID to delete

### `getSession(sessionId: string): Session | undefined`

Gets session details without validation or timestamp updates.

- **Parameters**: `sessionId` - Session ID to retrieve
- **Returns**: Session object or `undefined` if not found

### `getSessionCount(): number`

Returns the total number of active sessions.

- **Returns**: Number of active sessions

### `clearAll(): void`

Clears all sessions (useful for testing or shutdown).

### `stopCleanup(): void`

Stops the automatic cleanup timer (useful for testing or shutdown).

## Best Practices

1. **Always validate sessions**: Use `validateSession()` before processing requests
2. **Delete on logout**: Call `deleteSession()` when users log out
3. **Use singleton**: Import the default `sessionManager` for shared state
4. **Clean shutdown**: Call `stopCleanup()` before process termination
5. **Monitor session count**: Use `getSessionCount()` for debugging and metrics
