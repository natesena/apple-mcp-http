/**
 * Logger utility that outputs to stderr to avoid interfering with stdout
 * (which may be used for MCP communication or other purposes)
 */

export function info(message: string, ...args: any[]): void {
  console.error(`[INFO] ${message}`, ...args);
}

export function warn(message: string, ...args: any[]): void {
  console.error(`[WARN] ${message}`, ...args);
}

export function error(message: string, ...args: any[]): void {
  console.error(`[ERROR] ${message}`, ...args);
}

export function debug(message: string, ...args: any[]): void {
  console.error(`[DEBUG] ${message}`, ...args);
}
