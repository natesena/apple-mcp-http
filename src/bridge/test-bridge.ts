/**
 * Simple test script for the StdioBridge
 * Run with: bun run src/bridge/test-bridge.ts
 */

import { StdioBridge } from './stdio-bridge.js';
import * as logger from '../utils/logger.js';

async function testBridge() {
  logger.info('=== Testing StdioBridge ===');

  const bridge = new StdioBridge();

  // Set up message handler
  bridge.onMessage((message) => {
    logger.info('Received message:', JSON.stringify(message, null, 2));
  });

  // Set up error handler
  bridge.onError((error) => {
    logger.error('Bridge error:', error);
  });

  try {
    // Start the bridge
    await bridge.start();

    // Wait a bit for the process to initialize
    await new Promise(resolve => setTimeout(resolve, 2000));

    // Send a list tools request
    logger.info('Sending list_tools request...');
    bridge.sendMessage({
      jsonrpc: '2.0',
      method: 'tools/list',
      id: 1,
    });

    // Wait for response
    await new Promise(resolve => setTimeout(resolve, 3000));

    // Stop the bridge
    logger.info('Stopping bridge...');
    await bridge.stop();

    logger.info('=== Test complete ===');
    process.exit(0);
  } catch (error) {
    logger.error('Test failed:', error);
    process.exit(1);
  }
}

testBridge();
