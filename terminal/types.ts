/**
 * Terminal type definitions
 */

// ============================================================================
// Terminal Context
// ============================================================================

export interface TerminalContext {
  /** BrowserFS filesystem instance */
  fs: any;
  /** Current working directory */
  cwd: string;
  /** Environment variables */
  env: Record<string, string>;
  /** Current user */
  user: string;
  /** Hostname */
  hostname: string;
  /** Terminal columns */
  cols: number;
  /** Terminal rows */
  rows: number;
  /** Start time for uptime calculation */
  startTime: number;
}

// ============================================================================
// Command Types
// ============================================================================

export interface CommandResult {
  /** Exit code (0 = success) */
  code: number;
  /** Standard output */
  stdout?: string;
  /** Standard error */
  stderr?: string;
}

export interface CommandDefinition {
  /** Command name */
  name: string;
  /** Short description */
  description: string;
  /** Usage string */
  usage: string;
  /** Command aliases */
  aliases?: string[];
  /** Execute the command */
  execute: (args: string[], ctx: TerminalContext, stdin?: string) => CommandResult | Promise<CommandResult>;
}

// ============================================================================
// Parsed Command
// ============================================================================

export interface Redirect {
  /** Redirect type */
  type: 'stdout' | 'stderr' | 'append' | 'stdout-stderr' | 'append-stderr';
  /** Target file */
  target: string;
}

export interface ParsedCommand {
  /** Command name */
  command: string;
  /** Command arguments */
  args: string[];
  /** Output redirects */
  redirects: Redirect[];
  /** Run in background */
  background: boolean;
  /** Next command in pipe */
  pipe?: ParsedCommand;
}

// ============================================================================
// Shell Options
// ============================================================================

export interface ShellOptions {
  /** Filesystem instance */
  fs: any;
  /** Initial working directory */
  cwd?: string;
  /** Initial environment variables */
  env?: Record<string, string>;
  /** Username */
  user?: string;
  /** Hostname */
  hostname?: string;
  /** Terminal columns */
  cols?: number;
  /** Terminal rows */
  rows?: number;
}

// ============================================================================
// ls Output
// ============================================================================

export interface LsEntry {
  name: string;
  type: 'file' | 'directory' | 'symlink';
  size: number;
  mode: number;
  mtime: Date;
  permissions: string;
}

// ============================================================================
// File Stats
// ============================================================================

export interface FileStats {
  isFile: boolean;
  isDirectory: boolean;
  isSymlink: boolean;
  size: number;
  mode: number;
  mtime: Date;
  atime: Date;
  ctime: Date;
}

// ============================================================================
// Completion
// ============================================================================

export interface CompletionResult {
  /** Completed text */
  text: string;
  /** Whether there are more completions */
  hasMore: boolean;
}
