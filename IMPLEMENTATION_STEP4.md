# Step 4 Implementation: StdioBridge

## Overview

Successfully implemented the stdio bridge that spawns and manages the apple-mcp process as a child process, enabling communication via JSON-RPC over stdin/stdout.

## Files Created

### 1. `/src/types/jsonrpc.ts`
- TypeScript type definitions for JSON-RPC 2.0 protocol
- Includes interfaces for:
  - `JsonRpcRequest`: Method calls with optional id
  - `JsonRpcResponse`: Responses with result or error
  - `JsonRpcError`: Error objects
  - `JsonRpcNotification`: Messages without id
- Type guards for runtime type checking:
  - `isJsonRpcNotification()`
  - `isJsonRpcRequest()`
  - `isJsonRpcResponse()`

### 2. `/src/bridge/stdio-bridge.ts`
Main bridge implementation with the following features:

#### Core Functionality
- **Process Management**: Spawns apple-mcp as child process
- **Runtime Detection**: Automatically detects and uses bun, tsx, or node
- **Message Passing**:
  - `sendMessage()`: Writes JSON-RPC to stdin
  - `onMessage()`: Receives JSON-RPC from stdout
  - Newline-delimited JSON parsing
- **Error Handling**:
  - Process error capturing
  - Parse error handling
  - Graceful degradation

#### Auto-restart Logic
- Exponential backoff (1s → 2s → 4s → 8s → 16s → 30s max)
- Maximum 5 retry attempts by default
- Configurable retry parameters
- Stops retrying on graceful shutdown

#### Process Lifecycle
- `start()`: Spawns the process with stdio pipes
- `stop()`: Graceful shutdown with 5s timeout before SIGKILL
- Process event handlers for 'error' and 'exit'
- Proper cleanup of readline interface and timeouts

#### Configuration Options
```typescript
interface StdioBridgeConfig {
  maxRetries?: number;           // Default: 5
  initialBackoffMs?: number;     // Default: 1000
  maxBackoffMs?: number;         // Default: 30000
  appleMcpPath?: string;         // Default: ../../../apple-mcp/index.ts
  runtime?: 'bun' | 'tsx' | 'node';  // Auto-detected if not specified
}
```

### 3. `/src/bridge/index.ts`
- Clean export file for the bridge module
- Exports `StdioBridge` class and `StdioBridgeConfig` type

### 4. `/src/types/index.ts`
- Clean export file for type definitions
- Exports all JSON-RPC types and type guards

### 5. `/src/bridge/test-bridge.ts`
- Simple test script to verify bridge functionality
- Tests:
  - Starting the bridge
  - Sending `tools/list` request
  - Receiving responses
  - Stopping the bridge

### 6. `/src/bridge/README.md`
- Comprehensive documentation
- Usage examples
- API reference
- Integration guide
- Error handling documentation

## Key Design Decisions

### 1. Runtime Detection
The bridge automatically detects the best available runtime in this order:
1. **bun** (preferred): Fast, native TypeScript support
2. **tsx**: TypeScript execution for Node.js
3. **node**: Falls back to `npx tsx`

This ensures the bridge works in different environments without manual configuration.

### 2. Newline-Delimited JSON
Following the MCP stdio transport spec, messages are:
- Sent as `JSON.stringify(msg) + '\n'`
- Received using `readline.createInterface()` for line-by-line parsing

This matches how apple-mcp's `StdioServerTransport` works.

### 3. Exponential Backoff
Prevents overwhelming the system during failures:
- Starts at 1 second
- Doubles each retry (capped at 30 seconds)
- Stops after 5 attempts
- Resets on successful start

### 4. Logging to stderr
All logs go to stderr to avoid interfering with stdout, which is reserved for JSON-RPC messages. This matches apple-mcp's architecture.

### 5. Event-Driven Architecture
- Message handlers: Multiple listeners can subscribe
- Error handlers: Multiple listeners can subscribe
- Allows for flexible integration with session managers and routers

## Testing

The bridge was designed to be testable:

```bash
# Run the test script
bun run src/bridge/test-bridge.ts
```

The test script:
1. Creates a bridge instance
2. Registers message and error handlers
3. Starts the bridge
4. Sends a `tools/list` request
5. Waits for response
6. Stops the bridge

## Integration Points

The StdioBridge is ready to be integrated with:

1. **Session Manager** (Step 5): One bridge per session
2. **Message Router** (Step 6): Routes messages between HTTP and bridge
3. **SSE Streamer** (Step 7): Streams responses to clients

## Architecture Diagram

```
HTTP Client → Session Manager → Message Router
                                      ↓
                               StdioBridge
                                      ↓
                    [spawn] → apple-mcp process
                                      ↓
                              stdin ← JSON-RPC
                              stdout → JSON-RPC
                              stderr → logs
```

## Next Steps

The bridge is complete and ready for:

1. **Step 5**: Session management layer
2. **Step 6**: Message routing between HTTP and stdio
3. **Step 7**: SSE streaming for responses

## Code Quality

- ✅ Strong TypeScript typing throughout
- ✅ Comprehensive error handling
- ✅ Clean separation of concerns
- ✅ Well-documented with inline comments
- ✅ Follows project coding standards (CLAUDE.md)
- ✅ ESM module structure with `.js` imports
- ✅ 2-space indentation
- ✅ Descriptive naming conventions

## Files Summary

```
src/
├── bridge/
│   ├── stdio-bridge.ts      # Main bridge implementation (341 lines)
│   ├── index.ts             # Module exports
│   ├── test-bridge.ts       # Test script
│   └── README.md            # Documentation
└── types/
    ├── jsonrpc.ts           # JSON-RPC type definitions (49 lines)
    └── index.ts             # Type exports
```

Total: ~390 lines of production code + documentation

## Status

✅ **COMPLETE** - Task 420a7dee-a4de-4219-97f0-143b9dc90b78 marked as done in Archon
