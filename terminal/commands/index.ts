/**
 * Terminal commands barrel export
 */

export { coreCommands, normalizePath, resolvePath, dirname, basename } from './core';
export { filesystemCommands } from './filesystem';
export { textCommands } from './text';
export { systemCommands } from './system';
export { networkCommands } from './network';
export { packageCommands } from './package';

export type { CommandDefinition, CommandResult, TerminalContext } from '../types';
