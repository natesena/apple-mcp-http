import { spawn, ChildProcess, spawnSync } from 'node:child_process';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import * as readline from 'node:readline';
import { JsonRpcMessage } from '../types/jsonrpc.js';
import * as logger from '../utils/logger.js';

const __dirname = dirname(fileURLToPath(import.meta.url));

/**
 * Configuration options for the StdioBridge
 */
export interface StdioBridgeConfig {
  /** Maximum number of restart attempts */
  maxRetries?: number;
  /** Initial backoff delay in milliseconds */
  initialBackoffMs?: number;
  /** Maximum backoff delay in milliseconds */
  maxBackoffMs?: number;
  /** Path to the apple-mcp index.ts file */
  appleMcpPath?: string;
  /** Runtime to use (bun, tsx, or node) - auto-detected if not specified */
  runtime?: 'bun' | 'tsx' | 'node';
}

/**
 * Default configuration values
 */
const DEFAULT_CONFIG: StdioBridgeConfig & { maxRetries: number; initialBackoffMs: number; maxBackoffMs: number; appleMcpPath: string } = {
  maxRetries: 5,
  initialBackoffMs: 1000,
  maxBackoffMs: 30000,
  appleMcpPath: resolve(__dirname, '../../../apple-mcp/index.ts'),
};

/**
 * Bridge that spawns apple-mcp as a child process and communicates via stdio
 */
export class StdioBridge {
  private process: ChildProcess | null = null;
  private messageHandlers: Set<(message: JsonRpcMessage) => void> = new Set();
  private errorHandlers: Set<(error: Error) => void> = new Set();
  private retryCount = 0;
  private backoffMs: number;
  private config: StdioBridgeConfig & { maxRetries: number; initialBackoffMs: number; maxBackoffMs: number; appleMcpPath: string };
  private isShuttingDown = false;
  private restartTimeout: NodeJS.Timeout | null = null;
  private lineReader: readline.Interface | null = null;
  private runtime: 'bun' | 'tsx' | 'node';

  constructor(config: StdioBridgeConfig = {}) {
    this.config = { ...DEFAULT_CONFIG, ...config };
    this.backoffMs = this.config.initialBackoffMs;
    this.runtime = this.config.runtime || this.detectRuntime();
  }

  /**
   * Detect which runtime to use
   */
  private detectRuntime(): 'bun' | 'tsx' | 'node' {
    // Try bun first (preferred for apple-mcp)
    try {
      const result = spawnSync('which', ['bun'], { stdio: 'ignore' });
      if (result.status === 0) {
        return 'bun';
      }
    } catch (e) {
      // bun not found
    }

    // Try tsx (for TypeScript support)
    try {
      const result = spawnSync('which', ['tsx'], { stdio: 'ignore' });
      if (result.status === 0) {
        return 'tsx';
      }
    } catch (e) {
      // tsx not found
    }

    // Fall back to node
    return 'node';
  }

  /**
   * Start the apple-mcp process
   */
  async start(): Promise<void> {
    if (this.process) {
      logger.debug('StdioBridge: Process already running');
      return;
    }

    logger.info('StdioBridge: Starting apple-mcp process...');
    logger.debug(`StdioBridge: apple-mcp path: ${this.config.appleMcpPath}`);
    logger.debug(`StdioBridge: Using runtime: ${this.runtime}`);

    try {
      // Determine command and args based on runtime
      let command: string;
      let args: string[];

      switch (this.runtime) {
        case 'bun':
          command = 'bun';
          args = ['run', this.config.appleMcpPath];
          break;
        case 'tsx':
          command = 'tsx';
          args = [this.config.appleMcpPath];
          break;
        case 'node':
          // For node, we need to use --loader or compile first
          // For simplicity, we'll require tsx to be installed for TS support
          command = 'npx';
          args = ['tsx', this.config.appleMcpPath];
          break;
        default:
          throw new Error(`Unknown runtime: ${this.runtime}`);
      }

      // Spawn the apple-mcp process
      this.process = spawn(command, args, {
        stdio: ['pipe', 'pipe', 'pipe'],
        env: {
          ...process.env,
          NODE_ENV: process.env.NODE_ENV || 'production',
        },
      });

      // Set up stdio streams
      this.setupStdioHandlers();

      // Set up process lifecycle handlers
      this.setupProcessHandlers();

      logger.info(`StdioBridge: Process started with PID ${this.process.pid}`);

      // Reset retry count on successful start
      this.retryCount = 0;
      this.backoffMs = this.config.initialBackoffMs;
    } catch (error) {
      const err = error instanceof Error ? error : new Error(String(error));
      logger.error('StdioBridge: Failed to start process:', err);
      throw err;
    }
  }

  /**
   * Set up handlers for stdout and stderr
   */
  private setupStdioHandlers(): void {
    if (!this.process || !this.process.stdout || !this.process.stderr) {
      throw new Error('Process or stdio streams not available');
    }

    // Use readline to parse newline-delimited JSON from stdout
    this.lineReader = readline.createInterface({
      input: this.process.stdout,
      crlfDelay: Infinity,
    });

    this.lineReader.on('line', (line: string) => {
      try {
        // Skip empty lines
        if (!line.trim()) {
          return;
        }

        // Parse JSON-RPC message
        const message = JSON.parse(line) as JsonRpcMessage;
        logger.debug('StdioBridge: Received message from apple-mcp:', message);

        // Notify all message handlers
        this.messageHandlers.forEach(handler => {
          try {
            handler(message);
          } catch (error) {
            logger.error('StdioBridge: Error in message handler:', error);
          }
        });
      } catch (error) {
        logger.error('StdioBridge: Failed to parse JSON from stdout:', line, error);
      }
    });

    // Forward stderr to our logger
    this.process.stderr.on('data', (data: Buffer) => {
      const text = data.toString().trim();
      if (text) {
        logger.debug(`apple-mcp: ${text}`);
      }
    });
  }

  /**
   * Set up handlers for process lifecycle events
   */
  private setupProcessHandlers(): void {
    if (!this.process) {
      return;
    }

    this.process.on('error', (error: Error) => {
      logger.error('StdioBridge: Process error:', error);

      // Notify error handlers
      this.errorHandlers.forEach(handler => {
        try {
          handler(error);
        } catch (err) {
          logger.error('StdioBridge: Error in error handler:', err);
        }
      });

      // Attempt restart if not shutting down
      if (!this.isShuttingDown) {
        this.scheduleRestart();
      }
    });

    this.process.on('exit', (code: number | null, signal: string | null) => {
      logger.info(`StdioBridge: Process exited with code ${code}, signal ${signal}`);

      // Clean up
      this.cleanup();

      // Attempt restart if not shutting down and exit was unexpected
      if (!this.isShuttingDown && code !== 0) {
        this.scheduleRestart();
      }
    });
  }

  /**
   * Schedule a restart with exponential backoff
   */
  private scheduleRestart(): void {
    if (this.retryCount >= this.config.maxRetries) {
      logger.error(`StdioBridge: Max retries (${this.config.maxRetries}) reached. Not restarting.`);

      const error = new Error('Max restart attempts reached');
      this.errorHandlers.forEach(handler => {
        try {
          handler(error);
        } catch (err) {
          logger.error('StdioBridge: Error in error handler:', err);
        }
      });

      return;
    }

    this.retryCount++;
    logger.info(`StdioBridge: Scheduling restart attempt ${this.retryCount}/${this.config.maxRetries} in ${this.backoffMs}ms`);

    this.restartTimeout = setTimeout(async () => {
      try {
        await this.start();
      } catch (error) {
        logger.error('StdioBridge: Restart failed:', error);

        // Increase backoff for next attempt
        this.backoffMs = Math.min(this.backoffMs * 2, this.config.maxBackoffMs);

        // Try again
        this.scheduleRestart();
      }
    }, this.backoffMs);

    // Increase backoff for next attempt
    this.backoffMs = Math.min(this.backoffMs * 2, this.config.maxBackoffMs);
  }

  /**
   * Send a JSON-RPC message to the apple-mcp process
   */
  sendMessage(message: JsonRpcMessage): void {
    if (!this.process || !this.process.stdin) {
      throw new Error('Process not running or stdin not available');
    }

    try {
      const json = JSON.stringify(message);
      logger.debug('StdioBridge: Sending message to apple-mcp:', message);

      // Write newline-delimited JSON to stdin
      this.process.stdin.write(json + '\n');
    } catch (error) {
      logger.error('StdioBridge: Failed to send message:', error);
      throw error;
    }
  }

  /**
   * Register a handler for incoming messages
   */
  onMessage(handler: (message: JsonRpcMessage) => void): void {
    this.messageHandlers.add(handler);
  }

  /**
   * Unregister a message handler
   */
  offMessage(handler: (message: JsonRpcMessage) => void): void {
    this.messageHandlers.delete(handler);
  }

  /**
   * Register a handler for errors
   */
  onError(handler: (error: Error) => void): void {
    this.errorHandlers.add(handler);
  }

  /**
   * Unregister an error handler
   */
  offError(handler: (error: Error) => void): void {
    this.errorHandlers.delete(handler);
  }

  /**
   * Clean up resources
   */
  private cleanup(): void {
    if (this.lineReader) {
      this.lineReader.close();
      this.lineReader = null;
    }

    if (this.restartTimeout) {
      clearTimeout(this.restartTimeout);
      this.restartTimeout = null;
    }

    this.process = null;
  }

  /**
   * Stop the apple-mcp process
   */
  async stop(): Promise<void> {
    logger.info('StdioBridge: Stopping process...');
    this.isShuttingDown = true;

    if (this.restartTimeout) {
      clearTimeout(this.restartTimeout);
      this.restartTimeout = null;
    }

    if (this.process) {
      return new Promise<void>((resolve) => {
        if (!this.process) {
          resolve();
          return;
        }

        const timeout = setTimeout(() => {
          if (this.process && !this.process.killed) {
            logger.warn('StdioBridge: Process did not exit gracefully, killing...');
            this.process.kill('SIGKILL');
          }
          resolve();
        }, 5000);

        this.process.once('exit', () => {
          clearTimeout(timeout);
          this.cleanup();
          logger.info('StdioBridge: Process stopped');
          resolve();
        });

        // Try graceful shutdown first
        this.process.kill('SIGTERM');
      });
    }
  }

  /**
   * Check if the process is running
   */
  isRunning(): boolean {
    return this.process !== null && !this.process.killed;
  }

  /**
   * Get the current retry count
   */
  getRetryCount(): number {
    return this.retryCount;
  }
}
