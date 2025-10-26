/**
 * Session Manager Tests
 *
 * Simple manual tests to verify session manager functionality
 * Run with: bun run tests/session-manager.test.ts
 */

import { SessionManager } from '../src/session/session-manager.js';

function assert(condition: boolean, message: string): void {
  if (!condition) {
    throw new Error(`Assertion failed: ${message}`);
  }
}

function testSessionCreation(): void {
  console.log('Testing session creation...');
  const manager = new SessionManager();

  const sessionId = manager.createSession('user123');
  assert(typeof sessionId === 'string', 'Session ID should be a string');
  assert(sessionId.length === 36, 'Session ID should be a UUID v4 (36 chars)');
  assert(manager.getSessionCount() === 1, 'Should have 1 session');

  const session = manager.getSession(sessionId);
  assert(session !== undefined, 'Session should exist');
  assert(session!.userId === 'user123', 'User ID should match');
  assert(session!.id === sessionId, 'Session ID should match');

  manager.stopCleanup();
  console.log('✓ Session creation tests passed');
}

function testSessionValidation(): void {
  console.log('Testing session validation...');
  const manager = new SessionManager();

  const sessionId = manager.createSession('user123');

  // Valid session with correct user ID
  assert(
    manager.validateSession(sessionId, 'user123'),
    'Session should be valid for correct user'
  );

  // Invalid session with wrong user ID
  assert(
    !manager.validateSession(sessionId, 'wrongUser'),
    'Session should be invalid for wrong user'
  );

  // Invalid session ID
  assert(
    !manager.validateSession('invalid-session-id', 'user123'),
    'Invalid session ID should return false'
  );

  manager.stopCleanup();
  console.log('✓ Session validation tests passed');
}

function testSessionDeletion(): void {
  console.log('Testing session deletion...');
  const manager = new SessionManager();

  const sessionId = manager.createSession('user123');
  assert(manager.getSessionCount() === 1, 'Should have 1 session');

  manager.deleteSession(sessionId);
  assert(manager.getSessionCount() === 0, 'Should have 0 sessions');
  assert(
    manager.getSession(sessionId) === undefined,
    'Deleted session should not exist'
  );

  manager.stopCleanup();
  console.log('✓ Session deletion tests passed');
}

function testMultipleSessions(): void {
  console.log('Testing multiple sessions...');
  const manager = new SessionManager();

  const session1 = manager.createSession('user1');
  const session2 = manager.createSession('user2');
  const session3 = manager.createSession('user3');

  assert(manager.getSessionCount() === 3, 'Should have 3 sessions');
  assert(
    manager.validateSession(session1, 'user1'),
    'Session 1 should be valid'
  );
  assert(
    manager.validateSession(session2, 'user2'),
    'Session 2 should be valid'
  );
  assert(
    manager.validateSession(session3, 'user3'),
    'Session 3 should be valid'
  );

  manager.clearAll();
  assert(manager.getSessionCount() === 0, 'Should have 0 sessions after clear');

  manager.stopCleanup();
  console.log('✓ Multiple sessions tests passed');
}

function testSessionTimeout(): void {
  console.log('Testing session timeout...');
  const manager = new SessionManager();

  const sessionId = manager.createSession('user123');
  const session = manager.getSession(sessionId);

  // Manually set lastActivity to 31 minutes ago
  session!.lastActivity = Date.now() - 31 * 60 * 1000;

  assert(
    !manager.validateSession(sessionId, 'user123'),
    'Expired session should be invalid'
  );
  assert(
    manager.getSession(sessionId) === undefined,
    'Expired session should be deleted'
  );

  manager.stopCleanup();
  console.log('✓ Session timeout tests passed');
}

function testLastActivityUpdate(): void {
  console.log('Testing last activity update...');
  const manager = new SessionManager();

  const sessionId = manager.createSession('user123');
  const session = manager.getSession(sessionId);
  const originalActivity = session!.lastActivity;

  // Wait a small amount of time
  const waitTime = 100;
  const startTime = Date.now();
  while (Date.now() - startTime < waitTime) {
    // Busy wait
  }

  assert(
    manager.validateSession(sessionId, 'user123'),
    'Session should still be valid'
  );

  const updatedSession = manager.getSession(sessionId);
  assert(
    updatedSession!.lastActivity > originalActivity,
    'Last activity should be updated'
  );

  manager.stopCleanup();
  console.log('✓ Last activity update tests passed');
}

// Run all tests
async function runTests(): Promise<void> {
  console.log('\n=== Session Manager Tests ===\n');

  try {
    testSessionCreation();
    testSessionValidation();
    testSessionDeletion();
    testMultipleSessions();
    testSessionTimeout();
    testLastActivityUpdate();

    console.log('\n✅ All tests passed!\n');
  } catch (error) {
    console.error('\n❌ Test failed:', error);
    process.exit(1);
  }
}

runTests();
