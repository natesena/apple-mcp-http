/**
 * JSON-RPC 2.0 type definitions
 */

export interface JsonRpcRequest {
  jsonrpc: '2.0';
  method: string;
  params?: any;
  id?: string | number | null;
}

export interface JsonRpcResponse {
  jsonrpc: '2.0';
  result?: any;
  error?: JsonRpcError;
  id: string | number | null;
}

export interface JsonRpcError {
  code: number;
  message: string;
  data?: any;
}

export interface JsonRpcNotification {
  jsonrpc: '2.0';
  method: string;
  params?: any;
}

export type JsonRpcMessage = JsonRpcRequest | JsonRpcResponse | JsonRpcNotification;

/**
 * Type guard to check if a message is a notification (no id field)
 */
export function isJsonRpcNotification(msg: JsonRpcMessage): msg is JsonRpcNotification {
  return !('id' in msg);
}

/**
 * Type guard to check if a message is a request (has method and id)
 */
export function isJsonRpcRequest(msg: JsonRpcMessage): msg is JsonRpcRequest {
  return 'method' in msg && 'id' in msg;
}

/**
 * Type guard to check if a message is a response (has result or error, and id)
 */
export function isJsonRpcResponse(msg: JsonRpcMessage): msg is JsonRpcResponse {
  return ('result' in msg || 'error' in msg) && 'id' in msg;
}
