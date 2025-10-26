/**
 * Session Manager Usage Example
 *
 * This file demonstrates how to use the SessionManager in an HTTP context
 */

import { sessionManager, type Session } from './index.js';

/**
 * Example: Creating a session when a client connects
 */
function handleConnect(userId: string): string {
  console.log(`Creating session for user: ${userId}`);
  const sessionId = sessionManager.createSession(userId);
  console.log(`Session created: ${sessionId}`);
  return sessionId;
}

/**
 * Example: Validating a session on each request
 */
function handleRequest(sessionId: string, userId: string): boolean {
  console.log(`Validating session: ${sessionId} for user: ${userId}`);
  const isValid = sessionManager.validateSession(sessionId, userId);

  if (isValid) {
    console.log('Session is valid and last activity updated');
    return true;
  } else {
    console.log('Session is invalid or expired');
    return false;
  }
}

/**
 * Example: Terminating a session on logout
 */
function handleLogout(sessionId: string): void {
  console.log(`Terminating session: ${sessionId}`);
  sessionManager.deleteSession(sessionId);
  console.log('Session terminated');
}

/**
 * Example: HTTP middleware pattern
 */
interface Request {
  headers: { [key: string]: string };
  user?: { id: string };
}

interface Response {
  status(code: number): Response;
  json(data: any): void;
}

function sessionMiddleware(
  req: Request,
  res: Response,
  next: () => void
): void {
  const sessionId = req.headers['mcp-session-id'];
  const userId = req.user?.id;

  if (!sessionId || !userId) {
    res.status(401).json({ error: 'Missing session or user information' });
    return;
  }

  if (!sessionManager.validateSession(sessionId, userId)) {
    res.status(401).json({ error: 'Invalid or expired session' });
    return;
  }

  // Session is valid, proceed to next middleware
  next();
}

/**
 * Example: Monitoring active sessions
 */
function getSessionStats(): {
  activeSessions: number;
  sessions: Session[];
} {
  const count = sessionManager.getSessionCount();
  console.log(`Active sessions: ${count}`);

  // Note: In production, you'd implement a method to get all sessions
  // This is just for demonstration
  return {
    activeSessions: count,
    sessions: [],
  };
}

/**
 * Example: Graceful shutdown
 */
function shutdown(): void {
  console.log('Shutting down session manager...');
  sessionManager.stopCleanup();
  sessionManager.clearAll();
  console.log('All sessions cleared, cleanup stopped');
}

// Export examples for testing or integration
export {
  handleConnect,
  handleRequest,
  handleLogout,
  sessionMiddleware,
  getSessionStats,
  shutdown,
};
