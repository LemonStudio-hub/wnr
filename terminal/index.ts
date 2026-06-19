/**
 * Terminal module barrel export
 */

export { Shell, createShell } from './shell';
export { TerminalApp, createTerminal } from './terminal';
export type {
  TerminalContext,
  CommandResult,
  CommandDefinition,
  ParsedCommand,
  ShellOptions,
  LsEntry,
  FileStats,
  CompletionResult,
} from './types';
