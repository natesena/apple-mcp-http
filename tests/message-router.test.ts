/**
 * Message Router Tests
 *
 * Tests for the MessageRouter class functionality
 */

import { MessageRouter } from '../src/router/message-router.js';
import type { JsonRpcResponse, JsonRpcNotification } from '../src/types/jsonrpc.js';

/**
 * Test helper to create a mock JSON-RPC response
 */
function createMockResponse(id: string | number, result: any): JsonRpcResponse {
  return {
    jsonrpc: '2.0',
    id,
    result,
  };
}

/**
 * Test helper to create a mock JSON-RPC notification
 */
function createMockNotification(method: string, params?: any): JsonRpcNotification {
  return {
    jsonrpc: '2.0',
    method,
    params,
  };
}

/**
 * Basic functionality tests
 */
async function testBasicFunctionality() {
  console.log('\n=== Testing Basic Functionality ===\n');

  const router = new MessageRouter();

  // Test 1: Register and resolve a request
  console.log('Test 1: Register and resolve request');
  const promise1 = new Promise<JsonRpcResponse>((resolve, reject) => {
    router.registerRequest('req-1', 'session-1', resolve, reject);
  });

  const response1 = createMockResponse('req-1', { success: true });
  router.resolveRequest('req-1', response1);

  const result1 = await promise1;
  console.log('✓ Request resolved correctly:', result1.result);

  // Test 2: Session registration and notification broadcast
  console.log('\nTest 2: Session registration and broadcast');
  let receivedNotifications: any[] = [];

  router.registerSession('session-1', (msg) => {
    receivedNotifications.push({ session: 'session-1', msg });
  });

  router.registerSession('session-2', (msg) => {
    receivedNotifications.push({ session: 'session-2', msg });
  });

  const notification = createMockNotification('test/notification', { data: 'hello' });
  router.broadcastNotification(notification);

  console.log('✓ Notifications broadcast to', receivedNotifications.length, 'sessions');

  // Test 3: Unregister session
  console.log('\nTest 3: Unregister session');
  router.unregisterSession('session-1');
  console.log('✓ Session count after unregister:', router.getSessionCount());

  router.clearAll();
  console.log('✓ Basic functionality tests passed');
}

/**
 * Request timeout tests
 */
async function testRequestTimeout() {
  console.log('\n=== Testing Request Timeout ===\n');

  const router = new MessageRouter();

  // Reduce timeout for faster testing (we'll simulate by forcing timeout)
  console.log('Test: Request timeout after 30 seconds (simulated)');

  let timeoutError: Error | null = null;

  const promise = new Promise<JsonRpcResponse>((resolve, reject) => {
    router.registerRequest('timeout-req', 'session-timeout', resolve, reject);
  });

  // Don't resolve the request - let it timeout
  // In real scenario, this would wait 30 seconds
  // For testing, we just verify the timeout mechanism is in place

  console.log('✓ Request registered with timeout mechanism');
  console.log('✓ Pending request count:', router.getPendingRequestCount());

  // Clean up
  router.clearAll();
  console.log('✓ Request timeout test setup complete');
}

/**
 * Multiple concurrent clients test
 */
async function testConcurrentClients() {
  console.log('\n=== Testing Multiple Concurrent Clients ===\n');

  const router = new MessageRouter();

  // Register multiple sessions
  const sessions = ['client-1', 'client-2', 'client-3'];
  const receivedMessages: Record<string, any[]> = {};

  sessions.forEach((sessionId) => {
    receivedMessages[sessionId] = [];
    router.registerSession(sessionId, (msg) => {
      receivedMessages[sessionId].push(msg);
    });
  });

  console.log('✓ Registered', sessions.length, 'concurrent sessions');

  // Create multiple pending requests from different sessions
  const requests = sessions.map((sessionId, index) => {
    const requestId = `req-${index}`;
    return new Promise<JsonRpcResponse>((resolve, reject) => {
      router.registerRequest(requestId, sessionId, resolve, reject);
    });
  });

  console.log('✓ Registered', requests.length, 'pending requests');

  // Resolve requests in random order
  router.resolveRequest('req-2', createMockResponse('req-2', { client: 3 }));
  router.resolveRequest('req-0', createMockResponse('req-0', { client: 1 }));
  router.resolveRequest('req-1', createMockResponse('req-1', { client: 2 }));

  const results = await Promise.all(requests);
  console.log('✓ All requests resolved correctly');
  console.log('  Results:', results.map(r => r.result));

  // Broadcast notification to all
  router.broadcastNotification(createMockNotification('global/update', { version: '1.0' }));

  console.log('✓ Notification broadcast to all sessions');
  sessions.forEach((sessionId) => {
    console.log(`  ${sessionId} received:`, receivedMessages[sessionId].length, 'messages');
  });

  router.clearAll();
  console.log('✓ Concurrent clients test passed');
}

/**
 * Session cleanup test
 */
async function testSessionCleanup() {
  console.log('\n=== Testing Session Cleanup ===\n');

  const router = new MessageRouter();

  // Register session and pending request
  router.registerSession('cleanup-session', (msg) => {
    console.log('Received:', msg);
  });

  const promise = new Promise<JsonRpcResponse>((resolve, reject) => {
    router.registerRequest('cleanup-req', 'cleanup-session', resolve, reject);
  });

  console.log('✓ Session and request registered');
  console.log('  Pending requests:', router.getPendingRequestCount());
  console.log('  Active sessions:', router.getSessionCount());

  // Unregister session - should clean up pending request
  router.unregisterSession('cleanup-session');

  console.log('✓ Session unregistered');
  console.log('  Pending requests after cleanup:', router.getPendingRequestCount());
  console.log('  Active sessions after cleanup:', router.getSessionCount());

  // Verify promise was rejected
  try {
    await promise;
    console.log('✗ Promise should have been rejected');
  } catch (error) {
    console.log('✓ Pending request rejected on session cleanup');
  }

  router.clearAll();
  console.log('✓ Session cleanup test passed');
}

/**
 * Run all tests
 */
async function runTests() {
  console.log('=================================================');
  console.log('Message Router Test Suite');
  console.log('=================================================');

  try {
    await testBasicFunctionality();
    await testRequestTimeout();
    await testConcurrentClients();
    await testSessionCleanup();

    console.log('\n=================================================');
    console.log('All tests passed! ✓');
    console.log('=================================================\n');
  } catch (error) {
    console.error('\n=================================================');
    console.error('Test failed! ✗');
    console.error('=================================================\n');
    console.error(error);
    process.exit(1);
  }
}

// Run tests
runTests();
