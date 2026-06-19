/**
 * Core shell commands
 */

import type { CommandDefinition, TerminalContext, CommandResult } from '../types';

// ============================================================================
// cd - Change directory
// ============================================================================

export const cdCommand: CommandDefinition = {
  name: 'cd',
  description: 'Change the current directory',
  usage: 'cd [directory]',
  execute: (args, ctx) => {
    const target = args[0] || ctx.env.HOME || '/';

    try {
      let newPath: string;

      if (target === '-') {
        // Go to previous directory
        newPath = ctx.env.OLDPWD || ctx.cwd;
      } else if (target === '~' || target.startsWith('~/')) {
        // Home directory
        const home = ctx.env.HOME || '/';
        newPath = target === '~' ? home : home + target.slice(1);
      } else if (target.startsWith('/')) {
        newPath = target;
      } else {
        newPath = ctx.cwd === '/' ? '/' + target : ctx.cwd + '/' + target;
      }

      // Normalize path
      newPath = normalizePath(newPath);

      // Check if directory exists
      const stat = ctx.fs.statSync(newPath);
      if (!stat.isDirectory()) {
        return { code: 1, stderr: `cd: ${target}: Not a directory` };
      }

      // Update context
      ctx.env.OLDPWD = ctx.cwd;
      ctx.cwd = newPath;

      return { code: 0 };
    } catch (e: any) {
      return { code: 1, stderr: `cd: ${target}: No such file or directory` };
    }
  },
};

// ============================================================================
// pwd - Print working directory
// ============================================================================

export const pwdCommand: CommandDefinition = {
  name: 'pwd',
  description: 'Print the current working directory',
  usage: 'pwd',
  execute: (_args, ctx) => {
    return { code: 0, stdout: ctx.cwd };
  },
};

// ============================================================================
// echo - Display text
// ============================================================================

export const echoCommand: CommandDefinition = {
  name: 'echo',
  description: 'Display text',
  usage: 'echo [-n] [-e] [text...]',
  execute: (args) => {
    let noNewline = false;
    let interpretEscapes = false;
    let textArgs = args;

    // Parse flags
    while (textArgs.length > 0) {
      if (textArgs[0] === '-n') {
        noNewline = true;
        textArgs = textArgs.slice(1);
      } else if (textArgs[0] === '-e') {
        interpretEscapes = true;
        textArgs = textArgs.slice(1);
      } else if (textArgs[0] === '--') {
        textArgs = textArgs.slice(1);
        break;
      } else if (textArgs[0].startsWith('-')) {
        // Unknown flag, treat as text
        break;
      } else {
        break;
      }
    }

    let output = textArgs.join(' ');

    if (interpretEscapes) {
      output = output
        .replace(/\\n/g, '\n')
        .replace(/\\t/g, '\t')
        .replace(/\\r/g, '\r')
        .replace(/\\\\/g, '\\')
        .replace(/\\0/g, '\0');
    }

    if (!noNewline) {
      output += '\n';
    }

    return { code: 0, stdout: output };
  },
};

// ============================================================================
// export - Set environment variables
// ============================================================================

export const exportCommand: CommandDefinition = {
  name: 'export',
  description: 'Set environment variables',
  usage: 'export [NAME=VALUE...]',
  execute: (args, ctx) => {
    if (args.length === 0) {
      // Print all exported variables
      const output = Object.entries(ctx.env)
        .sort(([a], [b]) => a.localeCompare(b))
        .map(([k, v]) => `declare -x ${k}="${v}"`)
        .join('\n');
      return { code: 0, stdout: output + '\n' };
    }

    for (const arg of args) {
      const eqIndex = arg.indexOf('=');
      if (eqIndex === -1) {
        // export NAME (no value)
        if (!ctx.env[arg]) {
          ctx.env[arg] = '';
        }
      } else {
        const key = arg.slice(0, eqIndex);
        const value = arg.slice(eqIndex + 1);
        // Remove surrounding quotes if present
        ctx.env[key] = value.replace(/^["']|["']$/g, '');
      }
    }

    return { code: 0 };
  },
};

// ============================================================================
// unset - Unset environment variables
// ============================================================================

export const unsetCommand: CommandDefinition = {
  name: 'unset',
  description: 'Unset environment variables',
  usage: 'unset [NAME...]',
  execute: (args, ctx) => {
    for (const key of args) {
      delete ctx.env[key];
    }
    return { code: 0 };
  },
};

// ============================================================================
// env - Print environment
// ============================================================================

export const envCommand: CommandDefinition = {
  name: 'env',
  description: 'Print environment variables',
  usage: 'env',
  execute: (_args, ctx) => {
    const output = Object.entries(ctx.env)
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([k, v]) => `${k}=${v}`)
      .join('\n');
    return { code: 0, stdout: output + '\n' };
  },
};

// ============================================================================
// set - Set shell options / print variables
// ============================================================================

export const setCommand: CommandDefinition = {
  name: 'set',
  description: 'Set shell options or print variables',
  usage: 'set [+|-o option] [name=value...]',
  execute: (args, ctx) => {
    if (args.length === 0) {
      // Print all variables
      const output = Object.entries(ctx.env)
        .sort(([a], [b]) => a.localeCompare(b))
        .map(([k, v]) => `${k}=${v}`)
        .join('\n');
      return { code: 0, stdout: output + '\n' };
    }
    return { code: 0 };
  },
};

// ============================================================================
// history - Command history
// ============================================================================

export const historyCommand: CommandDefinition = {
  name: 'history',
  description: 'Display command history',
  usage: 'history [n]',
  aliases: ['h'],
  execute: (_args, _ctx, _stdin, ..._rest: any[]) => {
    // History is managed by the shell, not the command
    // This is a placeholder - actual history is handled in shell.ts
    return { code: 0, stdout: '' };
  },
};

// ============================================================================
// alias - Create aliases
// ============================================================================

export const aliasCommand: CommandDefinition = {
  name: 'alias',
  description: 'Create command aliases',
  usage: 'alias [name[=value]...]',
  execute: (args, ctx) => {
    if (args.length === 0) {
      // Print aliases (handled by shell)
      return { code: 0, stdout: '' };
    }

    for (const arg of args) {
      const eqIndex = arg.indexOf('=');
      if (eqIndex === -1) {
        // Print specific alias
        continue;
      }
      // Set alias (handled by shell)
    }

    return { code: 0 };
  },
};

// ============================================================================
// unalias - Remove aliases
// ============================================================================

export const unaliasCommand: CommandDefinition = {
  name: 'unalias',
  description: 'Remove command aliases',
  usage: 'unalias [-a] [name...]',
  execute: () => {
    return { code: 0 };
  },
};

// ============================================================================
// clear - Clear terminal
// ============================================================================

export const clearCommand: CommandDefinition = {
  name: 'clear',
  description: 'Clear the terminal screen',
  usage: 'clear',
  aliases: ['cls'],
  execute: () => {
    return { code: 0, stdout: '\x1b[2J\x1b[H' };
  },
};

// ============================================================================
// exit - Exit shell
// ============================================================================

export const exitCommand: CommandDefinition = {
  name: 'exit',
  description: 'Exit the shell',
  usage: 'exit [code]',
  aliases: ['quit', 'q'],
  execute: (args) => {
    const code = args[0] ? parseInt(args[0], 10) : 0;
    return { code: isNaN(code) ? 0 : code };
  },
};

// ============================================================================
// true - Always succeed
// ============================================================================

export const trueCommand: CommandDefinition = {
  name: 'true',
  description: 'Always return success',
  usage: 'true',
  execute: () => ({ code: 0 }),
};

// ============================================================================
// false - Always fail
// ============================================================================

export const falseCommand: CommandDefinition = {
  name: 'false',
  description: 'Always return failure',
  usage: 'false',
  execute: () => ({ code: 1 }),
};

// ============================================================================
// test - Conditional test
// ============================================================================

export const testCommand: CommandDefinition = {
  name: 'test',
  description: 'Evaluate conditional expressions',
  usage: 'test EXPRESSION',
  aliases: ['['],
  execute: (args) => {
    if (args.length === 0) return { code: 1 };

    // Handle ] at end
    if (args[args.length - 1] === ']') {
      args = args.slice(0, -1);
    }

    if (args.length === 0) return { code: 1 };

    // -z STRING - true if string is empty
    if (args[0] === '-z' && args.length === 2) {
      return { code: args[1].length === 0 ? 0 : 1 };
    }

    // -n STRING - true if string is not empty
    if (args[0] === '-n' && args.length === 2) {
      return { code: args[1].length > 0 ? 0 : 1 };
    }

    // -f FILE - true if file exists and is regular
    if (args[0] === '-f' && args.length === 2) {
      // File test handled by shell
      return { code: 1 };
    }

    // -d FILE - true if file is directory
    if (args[0] === '-d' && args.length === 2) {
      return { code: 1 };
    }

    // STRING - true if string is not empty
    if (args.length === 1) {
      return { code: args[0].length > 0 ? 0 : 1 };
    }

    // a -eq b, a -ne b, a -lt b, a -le b, a -gt b, a -ge b
    if (args.length === 3) {
      const a = parseInt(args[0], 10);
      const op = args[1];
      const b = parseInt(args[2], 10);

      if (!isNaN(a) && !isNaN(b)) {
        switch (op) {
          case '-eq': return { code: a === b ? 0 : 1 };
          case '-ne': return { code: a !== b ? 0 : 1 };
          case '-lt': return { code: a < b ? 0 : 1 };
          case '-le': return { code: a <= b ? 0 : 1 };
          case '-gt': return { code: a > b ? 0 : 1 };
          case '-ge': return { code: a >= b ? 0 : 1 };
        }
      }

      // String comparison
      if (op === '=' || op === '==') return { code: args[0] === args[2] ? 0 : 1 };
      if (op === '!=') return { code: args[0] !== args[2] ? 0 : 1 };
    }

    return { code: 1 };
  },
};

// ============================================================================
// help - Display help
// ============================================================================

export const helpCommand: CommandDefinition = {
  name: 'help',
  description: 'Display help information',
  usage: 'help [command]',
  execute: (args, ctx) => {
    // Help is handled by shell to access command registry
    return { code: 0, stdout: '' };
  },
};

// ============================================================================
// All core commands
// ============================================================================

export const coreCommands: CommandDefinition[] = [
  cdCommand,
  pwdCommand,
  echoCommand,
  exportCommand,
  unsetCommand,
  envCommand,
  setCommand,
  historyCommand,
  aliasCommand,
  unaliasCommand,
  clearCommand,
  exitCommand,
  trueCommand,
  falseCommand,
  testCommand,
  helpCommand,
];

// ============================================================================
// Path utilities
// ============================================================================

export function normalizePath(path: string): string {
  const parts = path.split('/').filter(Boolean);
  const normalized: string[] = [];

  for (const part of parts) {
    if (part === '.') continue;
    if (part === '..') {
      normalized.pop();
    } else {
      normalized.push(part);
    }
  }

  return '/' + normalized.join('/');
}

export function resolvePath(cwd: string, path: string): string {
  if (path.startsWith('/')) {
    return normalizePath(path);
  }
  return normalizePath(cwd + '/' + path);
}

export function dirname(path: string): string {
  const parts = path.split('/');
  parts.pop();
  return parts.join('/') || '/';
}

export function basename(path: string): string {
  const parts = path.split('/');
  return parts[parts.length - 1] || '';
}
