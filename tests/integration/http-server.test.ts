/**
 * Integration tests for the HTTP server
 *
 * Tests the complete flow of HTTP requests through middleware,
 * session management, and MCP message routing
 */

import { describe, test, expect, beforeAll, afterAll } from 'bun:test';

const BASE_URL = 'http://127.0.0.1:3000';

describe('HTTP Server Integration Tests', () => {
  let sessionId: string | null = null;

  describe('Health Endpoint', () => {
    test('GET /health returns 200 OK', async () => {
      const response = await fetch(`${BASE_URL}/health`);
      expect(response.status).toBe(200);

      const data = await response.json();
      expect(data).toHaveProperty('status', 'ok');
      expect(data).toHaveProperty('sessions');
      expect(data).toHaveProperty('pendingRequests');
      expect(data).toHaveProperty('bridgeStatus');
    });

    test('GET /health shows bridge running', async () => {
      const response = await fetch(`${BASE_URL}/health`);
      const data = await response.json();
      expect(data.bridgeStatus).toBe('running');
    });
  });

  describe('Security - Origin Validation', () => {
    test('POST /mcp rejects invalid origin', async () => {
      const response = await fetch(`${BASE_URL}/mcp`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Origin': 'http://evil.com',
          'MCP-Protocol-Version': '2025-06-18',
        },
        body: JSON.stringify({
          jsonrpc: '2.0',
          method: 'initialize',
          params: {
            protocolVersion: '2025-06-18',
            capabilities: {},
            clientInfo: { name: 'test-client', version: '1.0' },
          },
          id: 1,
        }),
      });

      expect(response.status).toBe(403);
    });

    test('POST /mcp accepts localhost origin', async () => {
      const response = await fetch(`${BASE_URL}/mcp`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Origin': 'http://localhost:3000',
          'MCP-Protocol-Version': '2025-06-18',
        },
        body: JSON.stringify({
          jsonrpc: '2.0',
          method: 'initialize',
          params: {
            protocolVersion: '2025-06-18',
            capabilities: {},
            clientInfo: { name: 'test-client', version: '1.0' },
          },
          id: 1,
        }),
      });

      // Should not be 403 (may be 400 or 200 depending on MCP response)
      expect(response.status).not.toBe(403);
    });

    test('POST /mcp accepts no origin', async () => {
      const response = await fetch(`${BASE_URL}/mcp`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'MCP-Protocol-Version': '2025-06-18',
        },
        body: JSON.stringify({
          jsonrpc: '2.0',
          method: 'initialize',
          params: {
            protocolVersion: '2025-06-18',
            capabilities: {},
            clientInfo: { name: 'test-client', version: '1.0' },
          },
          id: 1,
        }),
      });

      // Should not be 403
      expect(response.status).not.toBe(403);
    });
  });

  describe('Session Management', () => {
    test('POST /mcp initialize creates session', async () => {
      const response = await fetch(`${BASE_URL}/mcp`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'MCP-Protocol-Version': '2025-06-18',
        },
        body: JSON.stringify({
          jsonrpc: '2.0',
          method: 'initialize',
          params: {
            protocolVersion: '2025-06-18',
            capabilities: {},
            clientInfo: { name: 'test-client', version: '1.0' },
          },
          id: 1,
        }),
      });

      // Get session ID from response header
      sessionId = response.headers.get('Mcp-Session-Id');
      expect(sessionId).toBeTruthy();
      expect(sessionId).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/);

      // Response should be valid JSON-RPC
      const data = await response.json();
      expect(data).toHaveProperty('jsonrpc', '2.0');
      expect(data).toHaveProperty('id', 1);
    });

    test('POST /mcp requires session ID after initialize', async () => {
      const response = await fetch(`${BASE_URL}/mcp`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'MCP-Protocol-Version': '2025-06-18',
        },
        body: JSON.stringify({
          jsonrpc: '2.0',
          method: 'tools/list',
          params: {},
          id: 2,
        }),
      });

      expect(response.status).toBe(400);

      const data = await response.json();
      expect(data.error).toHaveProperty('code', -32000);
      expect(data.error.message).toContain('Session ID required');
    });

    test('POST /mcp rejects invalid session ID', async () => {
      const response = await fetch(`${BASE_URL}/mcp`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'MCP-Protocol-Version': '2025-06-18',
          'Mcp-Session-Id': 'invalid-session-id',
        },
        body: JSON.stringify({
          jsonrpc: '2.0',
          method: 'tools/list',
          params: {},
          id: 3,
        }),
      });

      expect(response.status).toBe(404);

      const data = await response.json();
      expect(data.error).toHaveProperty('code', -32001);
      expect(data.error.message).toContain('Invalid or expired session');
    });

    test('DELETE /mcp terminates session', async () => {
      if (!sessionId) {
        throw new Error('No session ID available');
      }

      const response = await fetch(`${BASE_URL}/mcp`, {
        method: 'DELETE',
        headers: {
          'Mcp-Session-Id': sessionId,
        },
      });

      expect(response.status).toBe(200);

      const data = await response.json();
      expect(data).toHaveProperty('success', true);
    });
  });
});
