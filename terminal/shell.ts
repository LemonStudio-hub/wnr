/**
 * Shell engine - command parsing and execution
 */

import type { TerminalContext, CommandResult, CommandDefinition, ParsedCommand, ShellOptions } from './types';
import { coreCommands, filesystemCommands, textCommands, systemCommands, networkCommands, packageCommands } from './commands';
import { normalizePath, resolvePath } from './commands/core';

// ============================================================================
// Shell
// ============================================================================

export class Shell {
  ctx: TerminalContext;
  commands: Map<string, CommandDefinition> = new Map();
  history: string[] = [];
  historyIndex: number = -1;
  aliases: Record<string, string> = {};
  private maxHistory: number = 1000;

  constructor(options: ShellOptions) {
    this.ctx = {
      fs: options.fs,
      cwd: options.cwd || '/',
      env: {
        HOME: options.cwd || '/',
        USER: options.user || 'user',
        HOSTNAME: options.hostname || 'vtp-browser',
        SHELL: '/bin/bash',
        PATH: '/usr/local/bin:/usr/bin:/bin',
        TERM: 'xterm-256color',
        LANG: 'en_US.UTF-8',
        PWD: options.cwd || '/',
        OLDPWD: options.cwd || '/',
        ...options.env,
      },
      user: options.user || 'user',
      hostname: options.hostname || 'vtp-browser',
      cols: options.cols || 80,
      rows: options.rows || 24,
      startTime: Date.now(),
    };

    // Register all commands
    this.registerCommands([...coreCommands, ...filesystemCommands, ...textCommands, ...systemCommands, ...networkCommands, ...packageCommands]);

    // Set up default aliases
    this.aliases = {
      'll': 'ls -la',
      'la': 'ls -a',
      'l': 'ls -CF',
      '..': 'cd ..',
      '...': 'cd ../..',
    };
  }

  // ============================================================================
  // Command Registration
  // ============================================================================

  registerCommand(cmd: CommandDefinition): void {
    this.commands.set(cmd.name, cmd);
    if (cmd.aliases) {
      for (const alias of cmd.aliases) {
        this.commands.set(alias, cmd);
      }
    }
  }

  registerCommands(cmds: CommandDefinition[]): void {
    for (const cmd of cmds) {
      this.registerCommand(cmd);
    }
  }

  // ============================================================================
  // Command Parsing
  // ============================================================================

  parse(input: string): ParsedCommand | null {
    input = input.trim();
    if (!input || input.startsWith('#')) return null;

    // Handle aliases
    const firstWord = input.split(/\s+/)[0];
    if (this.aliases[firstWord]) {
      input = this.aliases[firstWord] + input.slice(firstWord.length);
    }

    // Parse the command
    const tokens = this.tokenize(input);
    if (tokens.length === 0) return null;

    const result: ParsedCommand = {
      command: tokens[0],
      args: [],
      redirects: [],
      background: false,
    };

    let i = 1;
    while (i < tokens.length) {
      const token = tokens[i];

      // Check for pipe
      if (token === '|') {
        const rest = tokens.slice(i + 1).join(' ');
        result.pipe = this.parse(rest);
        break;
      }

      // Check for background
      if (token === '&') {
        result.background = true;
        break;
      }

      // Check for redirects
      if (token === '>>') {
        result.redirects.push({ type: 'append', target: tokens[++i] });
      } else if (token === '2>>') {
        result.redirects.push({ type: 'append-stderr', target: tokens[++i] });
      } else if (token === '2>') {
        result.redirects.push({ type: 'stderr', target: tokens[++i] });
      } else if (token === '&>' || token === '>&') {
        result.redirects.push({ type: 'stdout-stderr', target: tokens[++i] });
      } else if (token === '>') {
        result.redirects.push({ type: 'stdout', target: tokens[++i] });
      } else if (token.startsWith('>') && !token.startsWith('>>')) {
        result.redirects.push({ type: 'stdout', target: token.slice(1) });
      } else if (token.startsWith('2>')) {
        result.redirects.push({ type: 'stderr', target: token.slice(2) });
      } else {
        // Handle variable expansion
        if (token.startsWith('$')) {
          const varName = token.slice(1);
          result.args.push(this.ctx.env[varName] || '');
        } else {
          result.args.push(token);
        }
      }

      i++;
    }

    return result;
  }

  private tokenize(input: string): string[] {
    const tokens: string[] = [];
    let current = '';
    let inSingleQuote = false;
    let inDoubleQuote = false;
    let escaped = false;

    for (let i = 0; i < input.length; i++) {
      const char = input[i];

      if (escaped) {
        current += char;
        escaped = false;
        continue;
      }

      if (char === '\\' && !inSingleQuote) {
        escaped = true;
        continue;
      }

      if (char === "'" && !inDoubleQuote) {
        inSingleQuote = !inSingleQuote;
        continue;
      }

      if (char === '"' && !inSingleQuote) {
        inDoubleQuote = !inDoubleQuote;
        continue;
      }

      if (char === ' ' && !inSingleQuote && !inDoubleQuote) {
        if (current) {
          tokens.push(current);
          current = '';
        }
        continue;
      }

      // Handle special characters
      if (!inSingleQuote && !inDoubleQuote) {
        if (char === '>' || char === '<' || char === '|' || char === '&') {
          if (current) {
            tokens.push(current);
            current = '';
          }

          // Handle >> and 2>
          if (char === '>' && i + 1 < input.length && input[i + 1] === '>') {
            tokens.push('>>');
            i++;
          } else if (char === '2' && i + 1 < input.length && input[i + 1] === '>') {
            if (i + 2 < input.length && input[i + 2] === '>') {
              tokens.push('2>>');
              i += 2;
            } else {
              tokens.push('2>');
              i++;
            }
          } else if (char === '&' && i + 1 < input.length && input[i + 1] === '>') {
            tokens.push('&>');
            i++;
          } else {
            tokens.push(char);
          }
          continue;
        }
      }

      current += char;
    }

    if (current) {
      tokens.push(current);
    }

    return tokens;
  }

  // ============================================================================
  // Command Execution
  // ============================================================================

  async execute(input: string): Promise<CommandResult> {
    // Add to history
    if (input.trim()) {
      this.history.push(input.trim());
      if (this.history.length > this.maxHistory) {
        this.history.shift();
      }
      this.historyIndex = this.history.length;
    }

    // Parse the command
    const parsed = this.parse(input);
    if (!parsed) return { code: 0 };

    // Handle special commands
    if (parsed.command === 'history') {
      const count = parsed.args[0] ? parseInt(parsed.args[0], 10) : this.history.length;
      const start = Math.max(0, this.history.length - count);
      const output = this.history.slice(start).map((cmd, i) => `  ${start + i + 1}  ${cmd}`).join('\n');
      return { code: 0, stdout: output + '\n' };
    }

    if (parsed.command === 'alias') {
      if (parsed.args.length === 0) {
        const output = Object.entries(this.aliases).map(([k, v]) => `alias ${k}='${v}'`).join('\n');
        return { code: 0, stdout: output + '\n' };
      }

      for (const arg of parsed.args) {
        const eqIndex = arg.indexOf('=');
        if (eqIndex > 0) {
          const name = arg.slice(0, eqIndex);
          const value = arg.slice(eqIndex + 1).replace(/^["']|["']$/g, '');
          this.aliases[name] = value;
        }
      }
      return { code: 0 };
    }

    if (parsed.command === 'unalias') {
      for (const arg of parsed.args) {
        delete this.aliases[arg];
      }
      return { code: 0 };
    }

    // Find the command
    const cmd = this.commands.get(parsed.command);
    if (!cmd) {
      return { code: 127, stderr: `${parsed.command}: command not found\n` };
    }

    // Expand paths in arguments
    const expandedArgs = parsed.args.map(arg => {
      if (arg === '~') return this.ctx.env.HOME || '/';
      if (arg.startsWith('~/')) return (this.ctx.env.HOME || '/') + arg.slice(1);
      if (arg.startsWith('$')) {
        const varName = arg.slice(1);
        return this.ctx.env[varName] || '';
      }
      return arg;
    });

    // Expand globs
    const globExpandedArgs: string[] = [];
    for (const arg of expandedArgs) {
      if (arg.includes('*') || arg.includes('?')) {
        const expanded = this.expandGlob(arg);
        globExpandedArgs.push(...expanded);
      } else {
        globExpandedArgs.push(arg);
      }
    }

    // Execute the command
    let result: CommandResult;
    try {
      result = await cmd.execute(globExpandedArgs, this.ctx);
    } catch (error: any) {
      result = { code: 1, stderr: `${parsed.command}: ${error.message}\n` };
    }

    // Handle pipes
    if (parsed.pipe && result.stdout) {
      const pipeResult = await this.executeWithStdin(parsed.pipe, result.stdout);
      return pipeResult;
    }

    // Handle redirects
    if (parsed.redirects.length > 0) {
      for (const redirect of parsed.redirects) {
        const targetPath = redirect.target.startsWith('/')
          ? redirect.target
          : this.ctx.cwd + '/' + redirect.target;

        const parentDir = targetPath.substring(0, targetPath.lastIndexOf('/')) || '/';
        this.ctx.fs.mkdirSync(parentDir, { recursive: true });

        if (redirect.type === 'stdout' || redirect.type === 'stdout-stderr') {
          this.ctx.fs.writeFileSync(targetPath, result.stdout || '');
          result.stdout = undefined;
        } else if (redirect.type === 'append' || redirect.type === 'append-stderr') {
          let existing = '';
          try {
            existing = this.ctx.fs.readFileSync(targetPath, 'utf-8');
          } catch (e) {}
          this.ctx.fs.writeFileSync(targetPath, existing + (result.stdout || ''));
          result.stdout = undefined;
        } else if (redirect.type === 'stderr') {
          this.ctx.fs.writeFileSync(targetPath, result.stderr || '');
          result.stderr = undefined;
        }
      }
    }

    return result;
  }

  private async executeWithStdin(parsed: ParsedCommand, stdin: string): Promise<CommandResult> {
    const cmd = this.commands.get(parsed.command);
    if (!cmd) {
      return { code: 127, stderr: `${parsed.command}: command not found\n` };
    }

    let result: CommandResult;
    try {
      result = await cmd.execute(parsed.args, this.ctx, stdin);
    } catch (error: any) {
      result = { code: 1, stderr: `${parsed.command}: ${error.message}\n` };
    }

    // Handle additional pipes
    if (parsed.pipe && result.stdout) {
      return this.executeWithStdin(parsed.pipe, result.stdout);
    }

    return result;
  }

  // ============================================================================
  // Glob Expansion
  // ============================================================================

  private expandGlob(pattern: string): string[] {
    const parts = pattern.split('/');
    const results: string[] = [];

    const expand = (dirPath: string, remaining: string[]): void => {
      if (remaining.length === 0) {
        results.push(dirPath);
        return;
      }

      const part = remaining[0];
      const rest = remaining.slice(1);

      if (part === '*' || part === '**') {
        try {
          const items = this.ctx.fs.readdirSync(dirPath);
          for (const item of items) {
            if (item.startsWith('.') && !part.startsWith('.')) continue;
            const childPath = dirPath === '/' ? '/' + item : dirPath + '/' + item;
            if (part === '**') {
              expand(childPath, rest);
              try {
                const stat = this.ctx.fs.statSync(childPath);
                if (stat.isDirectory()) {
                  expand(childPath, remaining);
                }
              } catch (e) {}
            } else {
              expand(childPath, rest);
            }
          }
        } catch (e) {}
      } else if (part.includes('*') || part.includes('?')) {
        const regex = new RegExp('^' + part.replace(/\*/g, '.*').replace(/\?/g, '.') + '$');
        try {
          const items = this.ctx.fs.readdirSync(dirPath);
          for (const item of items) {
            if (regex.test(item)) {
              const childPath = dirPath === '/' ? '/' + item : dirPath + '/' + item;
              expand(childPath, rest);
            }
          }
        } catch (e) {}
      } else {
        const childPath = dirPath === '/' ? '/' + part : dirPath + '/' + part;
        expand(childPath, rest);
      }
    };

    if (pattern.startsWith('/')) {
      expand('/', parts.slice(1));
    } else {
      expand(this.ctx.cwd, parts);
    }

    return results.length > 0 ? results : [pattern];
  }

  // ============================================================================
  // Tab Completion
  // ============================================================================

  complete(input: string): { completions: string[]; commonPrefix: string } {
    const tokens = input.split(/\s+/);
    const isFirstToken = tokens.length <= 1;

    if (isFirstToken) {
      // Complete command names
      const prefix = tokens[0] || '';
      const commands = Array.from(this.commands.keys())
        .filter(cmd => cmd.startsWith(prefix))
        .sort();

      return {
        completions: commands,
        commonPrefix: this.commonPrefix(commands),
      };
    }

    // Complete file paths
    const lastToken = tokens[tokens.length - 1];
    const dirPart = lastToken.includes('/')
      ? lastToken.substring(0, lastToken.lastIndexOf('/'))
      : '';
    const filePart = lastToken.includes('/')
      ? lastToken.substring(lastToken.lastIndexOf('/') + 1)
      : lastToken;

    const dirPath = dirPart.startsWith('/')
      ? dirPart
      : this.ctx.cwd + (dirPart ? '/' + dirPart : '');

    try {
      const items = this.ctx.fs.readdirSync(dirPath);
      const matches = items.filter((item: string) => item.startsWith(filePart));

      if (matches.length === 1) {
        const fullPath = dirPath + '/' + matches[0];
        try {
          const stat = this.ctx.fs.statSync(fullPath);
          const suffix = stat.isDirectory() ? '/' : ' ';
          return {
            completions: [matches[0] + suffix],
            commonPrefix: matches[0] + suffix,
          };
        } catch (e) {}
      }

      return {
        completions: matches.sort(),
        commonPrefix: this.commonPrefix(matches),
      };
    } catch (e) {
      return { completions: [], commonPrefix: '' };
    }
  }

  private commonPrefix(strings: string[]): string {
    if (strings.length === 0) return '';

    let prefix = strings[0];
    for (let i = 1; i < strings.length; i++) {
      while (strings[i].indexOf(prefix) !== 0) {
        prefix = prefix.slice(0, -1);
      }
    }
    return prefix;
  }

  // ============================================================================
  // Environment
  // ============================================================================

  getEnv(key: string): string {
    return this.ctx.env[key] || '';
  }

  setEnv(key: string, value: string): void {
    this.ctx.env[key] = value;
  }

  // ============================================================================
  // Prompt
  // ============================================================================

  getPrompt(): string {
    const cwd = this.ctx.cwd === this.ctx.env.HOME
      ? '~'
      : this.ctx.cwd.startsWith(this.ctx.env.HOME)
        ? '~' + this.ctx.cwd.slice(this.ctx.env.HOME.length)
        : this.ctx.cwd;

    return `\x1b[1;32m${this.ctx.user}@${this.ctx.hostname}\x1b[0m:\x1b[1;34m${cwd}\x1b[0m$ `;
  }

  // ============================================================================
  // History Navigation
  // ============================================================================

  historyUp(): string | null {
    if (this.historyIndex > 0) {
      this.historyIndex--;
      return this.history[this.historyIndex];
    }
    return null;
  }

  historyDown(): string | null {
    if (this.historyIndex < this.history.length - 1) {
      this.historyIndex++;
      return this.history[this.historyIndex];
    }
    this.historyIndex = this.history.length;
    return null;
  }

  // ============================================================================
  // Built-in Tests
  // ============================================================================

  testFile(path: string, flag: string): boolean {
    const fullPath = path.startsWith('/') ? path : this.ctx.cwd + '/' + path;

    try {
      const stat = this.ctx.fs.statSync(fullPath);

      switch (flag) {
        case '-e': return true; // exists
        case '-f': return stat.isFile(); // regular file
        case '-d': return stat.isDirectory(); // directory
        case '-r': return true; // readable (always true in virtual fs)
        case '-w': return true; // writable (always true in virtual fs)
        case '-x': return true; // executable (always true in virtual fs)
        case '-s': return (stat.size || 0) > 0; // not empty
        case '-L': return false; // symlink (not supported in virtual fs)
        default: return false;
      }
    } catch (e) {
      return false;
    }
  }
}

// ============================================================================
// Factory
// ============================================================================

export function createShell(options: ShellOptions): Shell {
  return new Shell(options);
}
