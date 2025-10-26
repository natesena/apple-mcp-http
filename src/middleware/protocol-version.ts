/**
 * MCP Protocol Version Validation Middleware
 *
 * Validates the MCP-Protocol-Version header on incoming requests.
 * Supports version "2025-06-18" (latest) and defaults to "2025-03-26"
 * for backwards compatibility when header is missing.
 */

export interface ProtocolVersionResult {
  valid: boolean;
  version?: string;
  error?: string;
}

const SUPPORTED_VERSIONS = ['2025-06-18', '2025-03-26'];
const DEFAULT_VERSION = '2025-03-26';
const LATEST_VERSION = '2025-06-18';

/**
 * Validates the MCP-Protocol-Version header from a request
 *
 * @param req - Request object with header method (Hono-style)
 * @returns ProtocolVersionResult with validation status
 */
export function validateProtocolVersion(req: {
  header: (name: string) => string | undefined
}): ProtocolVersionResult {
  const versionHeader = req.header('MCP-Protocol-Version');

  // If no version header is provided, default to 2025-03-26 for backwards compatibility
  if (!versionHeader) {
    return {
      valid: true,
      version: DEFAULT_VERSION,
    };
  }

  // Check if the provided version is supported
  if (SUPPORTED_VERSIONS.includes(versionHeader)) {
    return {
      valid: true,
      version: versionHeader,
    };
  }

  // Unsupported version
  return {
    valid: false,
    version: versionHeader,
    error: `Unsupported MCP protocol version: ${versionHeader}. Supported versions: ${SUPPORTED_VERSIONS.join(', ')}`,
  };
}

/**
 * Creates a JSON-RPC error response for protocol version mismatch
 *
 * @param version - The unsupported version that was provided
 * @param error - Error message
 * @returns JSON-RPC error response object
 */
export function createVersionErrorResponse(version: string, error: string) {
  return {
    jsonrpc: '2.0',
    error: {
      code: -32600,
      message: 'Invalid Request',
      data: {
        reason: error,
        providedVersion: version,
        supportedVersions: SUPPORTED_VERSIONS,
      },
    },
    id: null,
  };
}
