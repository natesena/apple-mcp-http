/**
 * Secure session management for apple-mcp-http
 *
 * Provides session creation, validation, and automatic cleanup
 * Sessions are bound to user IDs and use cryptographically secure UUIDs
 */

import { randomUUID } from 'crypto';

/**
 * Session data structure
 */
export interface Session {
  id: string;
  userId: string;
  createdAt: number;
  lastActivity: number;
}

/**
 * Session timeout in milliseconds (30 minutes)
 */
const SESSION_TIMEOUT = 30 * 60 * 1000;

/**
 * Cleanup interval in milliseconds (5 minutes)
 */
const CLEANUP_INTERVAL = 5 * 60 * 1000;

/**
 * SessionManager class handles secure session management
 *
 * Features:
 * - Cryptographically secure session IDs (UUID v4)
 * - User ID binding for sessions
 * - Automatic expiration after 30 minutes of inactivity
 * - Periodic cleanup of expired sessions
 */
export class SessionManager {
  private sessions: Map<string, Session>;
  private cleanupTimer: NodeJS.Timeout | null;

  constructor() {
    this.sessions = new Map<string, Session>();
    this.cleanupTimer = null;
    this.startCleanup();
  }

  /**
   * Creates a new session for the specified user
   *
   * @param userId - User identifier to bind the session to
   * @returns Secure session ID (UUID v4)
   */
  createSession(userId: string): string {
    const sessionId = randomUUID();
    const now = Date.now();

    const session: Session = {
      id: sessionId,
      userId,
      createdAt: now,
      lastActivity: now,
    };

    this.sessions.set(sessionId, session);
    return sessionId;
  }

  /**
   * Validates a session and updates its last activity timestamp
   *
   * @param sessionId - Session ID to validate
   * @param userId - User ID that must match the session's bound user
   * @returns true if session is valid and not expired, false otherwise
   */
  validateSession(sessionId: string, userId: string): boolean {
    const session = this.sessions.get(sessionId);

    if (!session) {
      return false;
    }

    // Check if session belongs to the correct user
    if (session.userId !== userId) {
      return false;
    }

    const now = Date.now();
    const timeSinceActivity = now - session.lastActivity;

    // Check if session has expired
    if (timeSinceActivity > SESSION_TIMEOUT) {
      this.sessions.delete(sessionId);
      return false;
    }

    // Update last activity timestamp
    session.lastActivity = now;
    return true;
  }

  /**
   * Deletes a session
   *
   * @param sessionId - Session ID to delete
   */
  deleteSession(sessionId: string): void {
    this.sessions.delete(sessionId);
  }

  /**
   * Gets a session by ID (without validation)
   *
   * @param sessionId - Session ID to retrieve
   * @returns Session object or undefined if not found
   */
  getSession(sessionId: string): Session | undefined {
    return this.sessions.get(sessionId);
  }

  /**
   * Gets the total number of active sessions
   *
   * @returns Number of active sessions
   */
  getSessionCount(): number {
    return this.sessions.size;
  }

  /**
   * Starts the automatic cleanup process for expired sessions
   */
  private startCleanup(): void {
    this.cleanupTimer = setInterval(() => {
      this.cleanupExpiredSessions();
    }, CLEANUP_INTERVAL);

    // Allow Node.js to exit even if the timer is active
    this.cleanupTimer.unref();
  }

  /**
   * Stops the automatic cleanup process
   */
  stopCleanup(): void {
    if (this.cleanupTimer) {
      clearInterval(this.cleanupTimer);
      this.cleanupTimer = null;
    }
  }

  /**
   * Removes all expired sessions from the session store
   */
  private cleanupExpiredSessions(): void {
    const now = Date.now();
    const expiredSessions: string[] = [];

    // Convert to array to avoid iterator issues
    const sessionEntries = Array.from(this.sessions.entries());

    for (const [sessionId, session] of sessionEntries) {
      const timeSinceActivity = now - session.lastActivity;
      if (timeSinceActivity > SESSION_TIMEOUT) {
        expiredSessions.push(sessionId);
      }
    }

    for (const sessionId of expiredSessions) {
      this.sessions.delete(sessionId);
    }

    if (expiredSessions.length > 0) {
      console.error(
        `[SessionManager] Cleaned up ${expiredSessions.length} expired session(s)`
      );
    }
  }

  /**
   * Clears all sessions (useful for testing or shutdown)
   */
  clearAll(): void {
    this.sessions.clear();
  }
}

/**
 * Default singleton instance
 */
export const sessionManager = new SessionManager();
