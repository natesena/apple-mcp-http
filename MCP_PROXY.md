# mcp-proxy: Alternative HTTP Transport

[mcp-proxy](https://github.com/punkpeye/mcp-proxy) provides a feature-rich way to expose the apple-mcp stdio server over HTTP/SSE with built-in authentication. This is an alternative to the custom HTTP wrapper in `src/`.

## Quick Start

```bash
# Install dependencies (for apple-mcp)
bun install

# Start HTTP server
bun run mcp-proxy
```

Server runs at:
- `http://localhost:3000/mcp` (Streamable HTTP)
- `http://localhost:3000/sse` (Server-Sent Events)

## Available Scripts

| Script | Features | Description |
|--------|----------|-------------|
| `bun run mcp-proxy` | Default | Both `/mcp` and `/sse` endpoints |
| `bun run mcp-proxy:auth` | API Key | Requires `X-API-Key` header |
| `bun run mcp-proxy:stateless` | Stateless | No session persistence |
| `bun run mcp-proxy:debug` | Debug | Verbose logging |

## Direct npx Usage

You can also run mcp-proxy directly:

```bash
# Default (both endpoints)
npx mcp-proxy --port 3000 -- bun run ./apple-mcp/src/index.ts

# With API key authentication
npx mcp-proxy --port 3000 --apiKey "your-secret-key" -- bun run ./apple-mcp/src/index.ts

# Stateless mode (serverless-friendly)
npx mcp-proxy --port 3000 --stateless -- bun run ./apple-mcp/src/index.ts

# Debug mode
npx mcp-proxy --port 3000 --debug -- bun run ./apple-mcp/src/index.ts
```

## API Key Authentication

mcp-proxy includes built-in API key authentication for securing remote access.

### Enable via Environment Variable

```bash
export MCP_API_KEY="your-secret-key"
bun run mcp-proxy:auth
```

### Enable via CLI

```bash
npx mcp-proxy --port 3000 --apiKey "your-secret-key" -- bun run ./apple-mcp/src/index.ts
```

### Client Usage

Include the API key in request headers:

```bash
curl -X POST http://localhost:3000/mcp \
  -H "Content-Type: application/json" \
  -H "X-API-Key: your-secret-key" \
  -d '{"jsonrpc":"2.0","method":"initialize",...}'
```

Public endpoints (`/ping` and OPTIONS) don't require authentication.

## HTTPS Remote Access

### With Tailscale Funnel

```bash
# Start mcp-proxy with authentication
MCP_API_KEY="your-secret-key" bun run mcp-proxy:auth

# In another terminal, expose via HTTPS
tailscale funnel --bg 3000

# Get your URL
tailscale serve status
# Output: https://your-hostname.your-tailnet.ts.net
```

### Claude Desktop Configuration (Remote with Auth)

```json
{
  "mcpServers": {
    "apple-mcp": {
      "url": "https://your-hostname.your-tailnet.ts.net/mcp",
      "transport": {
        "type": "http",
        "headers": {
          "X-API-Key": "your-secret-key"
        }
      }
    }
  }
}
```

### Claude Desktop Configuration (Local)

```json
{
  "mcpServers": {
    "apple-mcp": {
      "url": "http://localhost:3000/mcp",
      "transport": { "type": "http" }
    }
  }
}
```

## Configuration Options

| Flag | Description | Default |
|------|-------------|---------|
| `--port` | Server port | `8080` |
| `--apiKey` | API key for authentication | (none) |
| `--stateless` | Disable session persistence | `false` |
| `--debug` | Enable verbose logging | `false` |
| `--server` | Transport: `sse`, `stream`, or both | both |
| `--sseEndpoint` | SSE endpoint path | `/sse` |
| `--streamEndpoint` | HTTP endpoint path | `/mcp` |
| `--requestTimeout` | Request timeout (ms) | `300000` |

### Example with All Options

```bash
npx mcp-proxy \
  --port 3000 \
  --apiKey "your-secret-key" \
  --debug \
  --requestTimeout 60000 \
  -- bun run ./apple-mcp/src/index.ts
```

## Endpoints

mcp-proxy exposes **both** endpoints simultaneously:

### Streamable HTTP (`/mcp`)

```bash
# Send JSON-RPC request
curl -X POST http://localhost:3000/mcp \
  -H "Content-Type: application/json" \
  -d '{"jsonrpc":"2.0","method":"tools/list","id":1}'
```

### SSE (`/sse`)

```bash
# Subscribe to events
curl -N http://localhost:3000/sse \
  -H "Accept: text/event-stream"
```

### Health Check (`/ping`)

```bash
curl http://localhost:3000/ping
```

## Stateless Mode

Enable stateless mode for serverless deployments:

```bash
bun run mcp-proxy:stateless
```

Benefits:
- No session persistence (fresh instance per request)
- Memory efficient
- Works with load balancers
- Ideal for serverless environments (Vercel, AWS Lambda)

## Comparison: mcp-proxy vs Custom Wrapper

| Feature | mcp-proxy | Custom Wrapper (`src/`) |
|---------|-----------|-------------------------|
| Setup | Zero config | Requires build |
| API key auth | Built-in | Not included |
| Dual endpoints | `/mcp` + `/sse` | `/mcp` only |
| Stateless mode | Built-in | Not available |
| Session management | Basic | Advanced (30min timeout) |
| Rate limiting | Not included | Built-in |
| DNS rebinding protection | Not included | Built-in |

**Use mcp-proxy when:** You need API key authentication or dual endpoints.

**Use Custom Wrapper when:** You need rate limiting, DNS rebinding protection, or custom middleware.

## Programmatic Usage

mcp-proxy also provides a Node.js SDK for programmatic use:

```typescript
import { startHTTPServer } from 'mcp-proxy';

const { close } = await startHTTPServer({
  createServer: async () => new MyMCPServer(),
  port: 3000,
  apiKey: 'your-secret-key',
  cors: {
    origin: ['https://app.example.com'],
    credentials: true
  }
});
```

## Troubleshooting

### "Command not found" errors

Ensure bun is installed and apple-mcp submodule is initialized:

```bash
git submodule update --init --recursive
bun install
```

### Authentication failing

Check that you're sending the correct header:

```bash
curl -H "X-API-Key: your-key" http://localhost:3000/mcp
```

### Connection timeout

Increase the request timeout:

```bash
npx mcp-proxy --port 3000 --requestTimeout 600000 -- bun run ./apple-mcp/src/index.ts
```

### Debug mode

Enable verbose logging to see all requests:

```bash
bun run mcp-proxy:debug
```

## Resources

- [mcp-proxy GitHub](https://github.com/punkpeye/mcp-proxy)
- [mcp-proxy npm](https://www.npmjs.com/package/mcp-proxy)
- [MCP Streamable HTTP Spec](https://modelcontextprotocol.io/specification/2025-03-26/basic/transports)
