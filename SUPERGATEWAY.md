# Supergateway: Alternative HTTP Transport

[Supergateway](https://github.com/supercorp-ai/supergateway) provides a zero-config way to expose the apple-mcp stdio server over HTTP/SSE. This is an alternative to the custom HTTP wrapper in `src/`.

## Quick Start

```bash
# Install dependencies (for apple-mcp)
bun install

# Start HTTP server with Streamable HTTP transport
bun run supergateway
```

Server runs at `http://localhost:3000/mcp`

## Available Scripts

| Script | Transport | Description |
|--------|-----------|-------------|
| `bun run supergateway` | Streamable HTTP | Default - stateless HTTP at `/mcp` |
| `bun run supergateway:sse` | SSE | Server-Sent Events at `/sse` |
| `bun run supergateway:stateful` | Streamable HTTP | Persistent sessions |

## Direct npx Usage

You can also run supergateway directly without npm scripts:

```bash
# Streamable HTTP (default)
npx -y supergateway \
  --stdio "bun run ./apple-mcp/src/index.ts" \
  --outputTransport streamableHttp \
  --port 3000

# SSE transport
npx -y supergateway \
  --stdio "bun run ./apple-mcp/src/index.ts" \
  --outputTransport sse \
  --port 3000

# WebSocket transport
npx -y supergateway \
  --stdio "bun run ./apple-mcp/src/index.ts" \
  --outputTransport ws \
  --port 3000
```

## HTTPS Remote Access

### With Tailscale Funnel

```bash
# Start supergateway
bun run supergateway

# In another terminal, expose via HTTPS
tailscale funnel --bg 3000

# Get your URL
tailscale serve status
# Output: https://your-hostname.your-tailnet.ts.net
```

### Claude Desktop Configuration (Remote)

```json
{
  "mcpServers": {
    "apple-mcp": {
      "url": "https://your-hostname.your-tailnet.ts.net/mcp",
      "transport": { "type": "http" }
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

Supergateway supports many configuration options via CLI flags:

| Flag | Description | Default |
|------|-------------|---------|
| `--stdio "cmd"` | Command to run stdio MCP server | (required) |
| `--outputTransport` | `streamableHttp`, `sse`, or `ws` | `sse` |
| `--port` | Server port | `8000` |
| `--baseUrl` | Base URL for clients | `http://localhost:{port}` |
| `--cors` | Enable CORS (accepts origins/regex) | disabled |
| `--stateful` | Enable persistent sessions | disabled |
| `--sessionTimeout` | Session timeout in ms | (none) |
| `--healthEndpoint` | Health check path | (none) |
| `--logLevel` | `debug`, `info`, or `none` | `info` |

### Example with All Options

```bash
npx -y supergateway \
  --stdio "bun run ./apple-mcp/src/index.ts" \
  --outputTransport streamableHttp \
  --port 3000 \
  --cors \
  --stateful \
  --sessionTimeout 3600000 \
  --healthEndpoint /health \
  --logLevel debug
```

## Endpoints

### Streamable HTTP Mode (`--outputTransport streamableHttp`)

- `POST /mcp` - Send JSON-RPC requests
- `GET /mcp` - SSE stream for responses (if stateful)

### SSE Mode (`--outputTransport sse`)

- `GET /sse` - Subscribe to SSE stream
- `POST /message` - Send messages

### WebSocket Mode (`--outputTransport ws`)

- `ws://localhost:3000/message` - WebSocket connection

## Comparison: Supergateway vs Custom Wrapper

| Feature | Supergateway | Custom Wrapper (`src/`) |
|---------|--------------|-------------------------|
| Setup complexity | Zero config | Requires build |
| Customization | CLI flags only | Full code control |
| Session management | Basic | Advanced (30min timeout) |
| Security middleware | CORS only | Rate limit, DNS rebinding protection |
| Dependencies | npx (no install) | Hono, better-sse, etc. |

**Use Supergateway when:** You want quick setup without custom logic.

**Use Custom Wrapper when:** You need advanced security, custom middleware, or specific session handling.

## Docker

Supergateway provides official Docker images:

```bash
docker run -it --rm -p 3000:3000 supercorp/supergateway \
  --stdio "bun run /app/apple-mcp/src/index.ts" \
  --outputTransport streamableHttp \
  --port 3000
```

## Troubleshooting

### "Command not found" errors

Ensure bun is installed and apple-mcp submodule is initialized:

```bash
git submodule update --init --recursive
bun install
```

### Connection refused

Check that the port is not already in use:

```bash
lsof -i :3000
```

### SSE connections dropping

Use `--stateful` mode for persistent connections:

```bash
bun run supergateway:stateful
```

## Resources

- [Supergateway GitHub](https://github.com/supercorp-ai/supergateway)
- [Supergateway npm](https://www.npmjs.com/package/supergateway)
- [MCP Streamable HTTP Spec](https://modelcontextprotocol.io/specification/2025-03-26/basic/transports)
