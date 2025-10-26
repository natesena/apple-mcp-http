# StdioBridge

The StdioBridge spawns and manages the apple-mcp process as a child process, communicating via stdin/stdout using JSON-RPC 2.0 protocol.

## Features

- **Process Management**: Automatically spawns and manages the apple-mcp child process
- **Auto-restart**: Implements exponential backoff retry logic (max 5 retries by default)
- **Runtime Detection**: Automatically detects and uses bun, tsx, or node
- **JSON-RPC Communication**: Handles newline-delimited JSON-RPC messages
- **Event-driven**: Register handlers for messages and errors
- **Graceful Shutdown**: Properly cleans up resources on exit

## Usage

### Basic Example

```typescript
import { StdioBridge } from './bridge/stdio-bridge.js';

const bridge = new StdioBridge();

// Register message handler
bridge.onMessage((message) => {
  console.log('Received:', message);
});

// Register error handler
bridge.onError((error) => {
  console.error('Bridge error:', error);
});

// Start the bridge
await bridge.start();

// Send a JSON-RPC request
bridge.sendMessage({
  jsonrpc: '2.0',
  method: 'tools/list',
  id: 1,
});

// Later: stop the bridge
await bridge.stop();
```

### Configuration

```typescript
const bridge = new StdioBridge({
  maxRetries: 5,              // Max restart attempts (default: 5)
  initialBackoffMs: 1000,     // Initial retry delay (default: 1000ms)
  maxBackoffMs: 30000,        // Max retry delay (default: 30000ms)
  appleMcpPath: '/path/to/apple-mcp/index.ts', // Custom path
  runtime: 'bun',             // Force specific runtime ('bun' | 'tsx' | 'node')
});
```

## How It Works

### Process Lifecycle

1. **Start**: Spawns apple-mcp as a child process with `stdio: ['pipe', 'pipe', 'pipe']`
2. **Communication**:
   - Sends JSON-RPC messages to stdin (newline-delimited)
   - Receives JSON-RPC responses from stdout (newline-delimited)
   - Logs from stderr are forwarded to the logger
3. **Error Handling**: On process crash or exit, automatically attempts restart with exponential backoff
4. **Shutdown**: Gracefully terminates the process on stop()

### Message Flow

```
HTTP Client → StdioBridge.sendMessage()
                    ↓
             [stdin] → apple-mcp process
                    ↓
             [stdout] ← apple-mcp process
                    ↓
            StdioBridge.onMessage() → Message Handlers
```

### Runtime Detection

The bridge automatically detects the best available runtime:

1. **bun** (preferred): Fast and supports TypeScript natively
2. **tsx**: TypeScript execution for Node.js
3. **node**: Falls back to using `npx tsx`

You can override this by setting the `runtime` config option.

## API Reference

### Class: StdioBridge

#### Constructor

```typescript
constructor(config?: StdioBridgeConfig)
```

#### Methods

##### start(): Promise<void>
Starts the apple-mcp child process.

##### stop(): Promise<void>
Gracefully stops the process (5 second timeout before SIGKILL).

##### sendMessage(message: JsonRpcMessage): void
Sends a JSON-RPC message to the process.

##### onMessage(handler: (message: JsonRpcMessage) => void): void
Registers a handler for incoming messages.

##### offMessage(handler: (message: JsonRpcMessage) => void): void
Unregisters a message handler.

##### onError(handler: (error: Error) => void): void
Registers a handler for errors.

##### offError(handler: (error: Error) => void): void
Unregisters an error handler.

##### isRunning(): boolean
Returns true if the process is running.

##### getRetryCount(): number
Returns the current retry count.

## Error Handling

The bridge implements robust error handling:

- **Process Errors**: Caught and forwarded to error handlers
- **Parse Errors**: Invalid JSON from stdout is logged but doesn't crash
- **Max Retries**: After 5 failed restart attempts, stops trying and notifies error handlers
- **Exponential Backoff**: Retry delays double each time (1s → 2s → 4s → 8s → 16s → 30s max)

## Testing

Run the test script:

```bash
bun run src/bridge/test-bridge.ts
```

This will:
1. Start the bridge
2. Send a `tools/list` request
3. Wait for response
4. Stop the bridge

## Integration

The StdioBridge is designed to be integrated with:

- **Session Manager**: One bridge instance per session
- **Message Router**: Routes messages between HTTP clients and the bridge
- **SSE Streamer**: Streams responses back to clients

See the main `README.md` for the full architecture diagram.
