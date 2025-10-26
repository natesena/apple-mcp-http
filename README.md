# apple-mcp-http

HTTP wrapper for apple-mcp server, providing MCP Streamable HTTP transport on top of the existing stdio implementation.

## Overview

apple-mcp-http is a wrapper repository that adds HTTP/SSE transport capabilities to the apple-mcp server. It uses apple-mcp as a git submodule, allowing easy upstream updates while providing a web-compatible interface.

## Features

- ✅ MCP Streamable HTTP transport (spec version 2025-06-18)
- ✅ Multiple concurrent client connections
- ✅ Server-Sent Events (SSE) streaming
- ✅ Secure session management
- ✅ DNS rebinding attack prevention
- ✅ Easy upstream updates via git submodule

## Architecture

```
HTTP Client → POST /mcp → Session Manager → Message Router → Stdio Bridge
                                                                    ↓
                                                              apple-mcp (submodule)
                                                                    ↓
                                                            stdout responses
                                                                    ↓
SSE/JSON Response ← HTTP Client ← Message Router ← Stdio Bridge
```

## Installation

```bash
# Clone with submodule
git clone --recursive https://github.com/yourusername/apple-mcp-http.git
cd apple-mcp-http

# Install dependencies
bun install

# Start development server
bun run dev
```

## Updating apple-mcp Submodule

To pull in the latest changes from upstream apple-mcp:

```bash
# Update submodule to latest main branch
git submodule update --remote apple-mcp

# Commit the update
git add apple-mcp
git commit -m "Update apple-mcp to latest version"
```

## Development

```bash
# Start development server with hot reload
bun run dev

# Run tests
bun test

# Build for production
bun run build

# Start production server
bun run start
```

## Configuration

Environment variables:

- `PORT` - HTTP server port (default: 3000)
- `HOST` - Bind address (default: 127.0.0.1)
- `NODE_ENV` - Environment (development/production)

## API Endpoints

### POST /mcp
Main MCP JSON-RPC endpoint. Accepts JSON-RPC requests and returns either:
- Single JSON response (Content-Type: application/json)
- SSE stream (Content-Type: text/event-stream)

### GET /mcp
Opens SSE stream for server-initiated messages.

### GET /health
Health check endpoint.

### DELETE /mcp
Terminate session (requires Mcp-Session-Id header).

## Security

- Origin header validation (localhost only)
- Server bound to 127.0.0.1 (not exposed to network)
- Secure session IDs (UUID v4)
- Rate limiting (100 requests / 15 minutes)
- HTTPS recommended for production

## Project Structure

```
apple-mcp-http/
├── apple-mcp/              # Git submodule
├── src/
│   ├── index.ts           # HTTP server entry point
│   ├── bridge/            # Stdio bridge to apple-mcp
│   ├── session/           # Session management
│   ├── router/            # Message routing
│   ├── sse/               # SSE streaming
│   ├── middleware/        # Security middleware
│   ├── routes/            # HTTP routes
│   └── utils/             # Utilities
├── tests/
│   ├── unit/
│   └── integration/
└── dist/                   # Build output
```

## License

MIT

## Credits

- Built on top of [apple-mcp](https://github.com/dhravya/apple-mcp) by Dhravya Shah
- Uses [Model Context Protocol](https://modelcontextprotocol.io/) by Anthropic
