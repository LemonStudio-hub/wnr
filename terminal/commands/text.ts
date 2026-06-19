/**
 * Text processing commands
 */

import type { CommandDefinition, TerminalContext, CommandResult } from '../types';

// ============================================================================
// grep - Search text patterns
// ============================================================================

export const grepCommand: CommandDefinition = {
  name: 'grep',
  description: 'Search for patterns in text',
  usage: 'grep [-i] [-v] [-n] [-c] [-l] [-r] PATTERN [file...]',
  execute: (args, ctx, stdin) => {
    let ignoreCase = false;
    let invertMatch = false;
    let showLineNumbers = false;
    let countOnly = false;
    let filesOnly = false;
    let recursive = false;
    let pattern = '';
    let files: string[] = [];

    for (let i = 0; i < args.length; i++) {
      const arg = args[i];
      if (arg === '-i' || arg === '--ignore-case') { ignoreCase = true; continue; }
      if (arg === '-v' || arg === '--invert-match') { invertMatch = true; continue; }
      if (arg === '-n' || arg === '--line-number') { showLineNumbers = true; continue; }
      if (arg === '-c' || arg === '--count') { countOnly = true; continue; }
      if (arg === '-l' || arg === '--files-with-matches') { filesOnly = true; continue; }
      if (arg === '-r' || arg === '--recursive') { recursive = true; continue; }
      if (arg === '--') { files = args.slice(i + 1); break; }
      if (arg.startsWith('-')) continue;
      if (!pattern) {
        pattern = arg;
      } else {
        files.push(arg);
      }
    }

    if (!pattern) {
      return { code: 1, stderr: 'grep: missing pattern' };
    }

    let regex: RegExp;
    try {
      const flags = ignoreCase ? 'gi' : 'g';
      regex = new RegExp(pattern, flags);
    } catch (e) {
      return { code: 1, stderr: `grep: invalid regular expression '${pattern}'` };
    }

    const searchContent = (content: string, filename?: string): string[] => {
      const lines = content.split('\n');
      const matches: string[] = [];
      let matchCount = 0;

      for (let i = 0; i < lines.length; i++) {
        const line = lines[i];
        const isMatch = regex.test(line);
        regex.lastIndex = 0; // Reset regex state

        if (isMatch !== invertMatch) {
          matchCount++;
          if (!countOnly && !filesOnly) {
            let prefix = '';
            if (filename && files.length > 1) prefix += `\x1b[35m${filename}\x1b[0m:`;
            if (showLineNumbers) prefix += `\x1b[32m${i + 1}\x1b[0m:`;
            matches.push(prefix + highlightMatch(line, pattern, ignoreCase));
          }
        }
      }

      if (countOnly) {
        return [`${filename ? filename + ':' : ''}${matchCount}`];
      }
      if (filesOnly && matchCount > 0) {
        return [filename || ''];
      }

      return matches;
    };

    const searchFile = (path: string, name: string): string[] => {
      try {
        const stat = ctx.fs.statSync(path);
        if (stat.isDirectory()) {
          if (!recursive) return [`grep: ${name}: Is a directory`];
          const results: string[] = [];
          const items = ctx.fs.readdirSync(path);
          for (const item of items) {
            const childPath = path + '/' + item;
            results.push(...searchFile(childPath, item));
          }
          return results;
        }
        const content = ctx.fs.readFileSync(path, 'utf-8');
        return searchContent(content, name);
      } catch (e) {
        return [`grep: ${name}: No such file or directory`];
      }
    };

    let results: string[] = [];

    if (files.length === 0 && stdin) {
      results = searchContent(stdin);
    } else if (files.length === 0) {
      return { code: 1, stderr: 'grep: no input files' };
    } else {
      for (const file of files) {
        const path = file.startsWith('/') ? file : ctx.cwd + '/' + file;
        results.push(...searchFile(path, file));
      }
    }

    if (results.length === 0) return { code: 1 };
    return { code: 0, stdout: results.join('\n') + '\n' };
  },
};

// ============================================================================
// sed - Stream editor
// ============================================================================

export const sedCommand: CommandDefinition = {
  name: 'sed',
  description: 'Stream editor for filtering and transforming text',
  usage: 'sed [-i] [-e] COMMAND [file...]',
  execute: (args, ctx, stdin) => {
    let inPlace = false;
    let commands: string[] = [];
    let files: string[] = [];

    for (let i = 0; i < args.length; i++) {
      const arg = args[i];
      if (arg === '-i' || arg === '--in-place') { inPlace = true; continue; }
      if (arg === '-e' && i + 1 < args.length) { commands.push(args[++i]); continue; }
      if (arg === '--') { files = args.slice(i + 1); break; }
      if (arg.startsWith('-')) continue;
      if (commands.length === 0) {
        commands.push(arg);
      } else {
        files.push(arg);
      }
    }

    if (commands.length === 0) {
      return { code: 1, stderr: 'sed: missing command' };
    }

    const applyCommands = (content: string): string => {
      let result = content;

      for (const cmd of commands) {
        // s/pattern/replacement/flags
        const subMatch = cmd.match(/^s(.)(.+)\1(.*)\1([gip]*)$/);
        if (subMatch) {
          const [, , pattern, replacement, flags] = subMatch;
          try {
            const regexFlags = flags.includes('g') ? 'g' : '';
            const regex = new RegExp(pattern, regexFlags);
            result = result.replace(regex, replacement);
          } catch (e) {
            // Invalid regex
          }
          continue;
        }

        // d - delete lines
        if (cmd === 'd') {
          result = '';
          continue;
        }

        // p - print
        if (cmd === 'p') {
          // Just return the content
          continue;
        }
      }

      return result;
    };

    const processFile = (file: string): string => {
      const path = file.startsWith('/') ? file : ctx.cwd + '/' + file;
      try {
        const content = ctx.fs.readFileSync(path, 'utf-8');
        const result = applyCommands(content);

        if (inPlace) {
          ctx.fs.writeFileSync(path, result);
        }

        return result;
      } catch (e) {
        return `sed: can't read ${file}: No such file or directory\n`;
      }
    };

    let output: string;

    if (files.length === 0 && stdin) {
      output = applyCommands(stdin);
    } else if (files.length === 0) {
      return { code: 0, stdout: '' };
    } else {
      output = files.map(processFile).join('');
    }

    return { code: 0, stdout: output };
  },
};

// ============================================================================
// cut - Cut columns from lines
// ============================================================================

export const cutCommand: CommandDefinition = {
  name: 'cut',
  description: 'Cut out selected portions of each line',
  usage: 'cut [-d DELIM] [-f LIST] [-c LIST] [file...]',
  execute: (args, ctx, stdin) => {
    let delimiter = '\t';
    let fieldList = '';
    let charList = '';
    let files: string[] = [];

    for (let i = 0; i < args.length; i++) {
      const arg = args[i];
      if (arg === '-d' && i + 1 < args.length) { delimiter = args[++i]; continue; }
      if (arg === '-f' && i + 1 < args.length) { fieldList = args[++i]; continue; }
      if (arg === '-c' && i + 1 < args.length) { charList = args[++i]; continue; }
      if (arg === '--') { files = args.slice(i + 1); break; }
      if (!arg.startsWith('-')) files.push(arg);
    }

    const processContent = (content: string): string => {
      const lines = content.split('\n');
      const result: string[] = [];

      for (const line of lines) {
        if (fieldList) {
          const fields = line.split(delimiter);
          const indices = parseFieldList(fieldList, fields.length);
          result.push(indices.map(i => fields[i] || '').join(delimiter));
        } else if (charList) {
          const indices = parseFieldList(charList, line.length);
          result.push(indices.map(i => line[i] || '').join(''));
        } else {
          result.push(line);
        }
      }

      return result.join('\n');
    };

    let output: string;

    if (files.length === 0 && stdin) {
      output = processContent(stdin);
    } else if (files.length === 0) {
      return { code: 0, stdout: '' };
    } else {
      const results: string[] = [];
      for (const file of files) {
        const path = file.startsWith('/') ? file : ctx.cwd + '/' + file;
        try {
          const content = ctx.fs.readFileSync(path, 'utf-8');
          results.push(processContent(content));
        } catch (e) {
          results.push(`cut: ${file}: No such file or directory`);
        }
      }
      output = results.join('\n');
    }

    return { code: 0, stdout: output + '\n' };
  },
};

// ============================================================================
// tr - Translate/delete characters
// ============================================================================

export const trCommand: CommandDefinition = {
  name: 'tr',
  description: 'Translate or delete characters',
  usage: 'tr [-d] [-s] SET1 [SET2]',
  execute: (args, ctx, stdin) => {
    let deleteMode = false;
    let squeezeMode = false;
    let set1 = '';
    let set2 = '';
    let positionalArgs: string[] = [];

    for (const arg of args) {
      if (arg === '-d') { deleteMode = true; continue; }
      if (arg === '-s') { squeezeMode = true; continue; }
      if (arg === '--') continue;
      positionalArgs.push(arg);
    }

    set1 = positionalArgs[0] || '';
    set2 = positionalArgs[1] || '';

    if (!set1) {
      return { code: 1, stderr: 'tr: missing operand' };
    }

    const content = stdin || '';

    const expandSet = (set: string): string => {
      let result = '';
      for (let i = 0; i < set.length; i++) {
        if (set[i] === '\\' && i + 1 < set.length) {
          switch (set[i + 1]) {
            case 'n': result += '\n'; i++; break;
            case 't': result += '\t'; i++; break;
            case 'r': result += '\r'; i++; break;
            case '\\': result += '\\'; i++; break;
            default: result += set[i]; break;
          }
        } else if (i + 2 < set.length && set[i + 1] === '-') {
          // Range: a-z
          const start = set.charCodeAt(i);
          const end = set.charCodeAt(i + 2);
          for (let c = start; c <= end; c++) {
            result += String.fromCharCode(c);
          }
          i += 2;
        } else {
          result += set[i];
        }
      }
      return result;
    };

    const expandedSet1 = expandSet(set1);
    const expandedSet2 = expandSet(set2);

    let result = '';

    if (deleteMode) {
      for (const char of content) {
        if (!expandedSet1.includes(char)) {
          result += char;
        }
      }
    } else {
      const map = new Map<string, string>();
      for (let i = 0; i < expandedSet1.length; i++) {
        map.set(expandedSet1[i], expandedSet2[i] || expandedSet2[expandedSet2.length - 1] || '');
      }

      for (const char of content) {
        result += map.get(char) || char;
      }
    }

    if (squeezeMode) {
      result = result.replace(/(.)\1+/g, '$1');
    }

    return { code: 0, stdout: result };
  },
};

// ============================================================================
// diff - Compare files
// ============================================================================

export const diffCommand: CommandDefinition = {
  name: 'diff',
  description: 'Compare files line by line',
  usage: 'diff [-u] [-y] file1 file2',
  execute: (args, ctx) => {
    let unified = false;
    let sideBySide = false;
    let files: string[] = [];

    for (const arg of args) {
      if (arg === '-u' || arg === '--unified') { unified = true; continue; }
      if (arg === '-y' || arg === '--side-by-side') { sideBySide = true; continue; }
      if (arg === '--') continue;
      files.push(arg);
    }

    if (files.length < 2) {
      return { code: 1, stderr: 'diff: missing operand' };
    }

    const path1 = files[0].startsWith('/') ? files[0] : ctx.cwd + '/' + files[0];
    const path2 = files[1].startsWith('/') ? files[1] : ctx.cwd + '/' + files[1];

    let content1: string;
    let content2: string;

    try {
      content1 = ctx.fs.readFileSync(path1, 'utf-8');
    } catch (e) {
      return { code: 1, stderr: `diff: ${files[0]}: No such file or directory` };
    }

    try {
      content2 = ctx.fs.readFileSync(path2, 'utf-8');
    } catch (e) {
      return { code: 1, stderr: `diff: ${files[1]}: No such file or directory` };
    }

    if (content1 === content2) return { code: 0 };

    const lines1 = content1.split('\n');
    const lines2 = content2.split('\n');

    // Simple diff output
    const output: string[] = [];

    if (unified) {
      output.push(`--- ${files[0]}`);
      output.push(`+++ ${files[1]}`);

      const maxLines = Math.max(lines1.length, lines2.length);
      for (let i = 0; i < maxLines; i++) {
        const line1 = lines1[i];
        const line2 = lines2[i];

        if (line1 === line2) {
          output.push(` ${line1 || ''}`);
        } else {
          if (line1 !== undefined) output.push(`-${line1}`);
          if (line2 !== undefined) output.push(`+${line2}`);
        }
      }
    } else {
      const maxLines = Math.max(lines1.length, lines2.length);
      for (let i = 0; i < maxLines; i++) {
        const line1 = lines1[i];
        const line2 = lines2[i];

        if (line1 !== line2) {
          output.push(`${i + 1}c${i + 1}`);
          if (line1 !== undefined) output.push(`< ${line1}`);
          if (line2 !== undefined) output.push(`> ${line2}`);
        }
      }
    }

    return { code: 1, stdout: output.join('\n') + '\n' };
  },
};

// ============================================================================
// tee - Read from stdin and write to stdout and file
// ============================================================================

export const teeCommand: CommandDefinition = {
  name: 'tee',
  description: 'Read from stdin and write to stdout and files',
  usage: 'tee [-a] [file...]',
  execute: (args, ctx, stdin) => {
    let append = false;
    let files: string[] = [];

    for (const arg of args) {
      if (arg === '-a' || arg === '--append') { append = true; continue; }
      if (arg === '--') continue;
      files.push(arg);
    }

    const content = stdin || '';

    for (const file of files) {
      const path = file.startsWith('/') ? file : ctx.cwd + '/' + file;
      try {
        if (append) {
          const existing = ctx.fs.readFileSync(path, 'utf-8');
          ctx.fs.writeFileSync(path, existing + content);
        } else {
          ctx.fs.writeFileSync(path, content);
        }
      } catch (e) {
        // File doesn't exist, create it
        ctx.fs.writeFileSync(path, content);
      }
    }

    return { code: 0, stdout: content };
  },
};

// ============================================================================
// xargs - Build and execute command lines from stdin
// ============================================================================

export const xargsCommand: CommandDefinition = {
  name: 'xargs',
  description: 'Build and execute command lines from standard input',
  usage: 'xargs [-0] [-n NUM] [command [initial-arguments]]',
  execute: (args, ctx, stdin) => {
    let nullTerminated = false;
    let maxArgs = 0;
    let command = '';
    let cmdArgs: string[] = [];

    for (let i = 0; i < args.length; i++) {
      if (args[i] === '-0') { nullTerminated = true; continue; }
      if (args[i] === '-n' && i + 1 < args.length) { maxArgs = parseInt(args[++i], 10); continue; }
      if (args[i] === '--') continue;
      if (!command) {
        command = args[i];
      } else {
        cmdArgs.push(args[i]);
      }
    }

    if (!command) command = 'echo';

    const inputArgs = (stdin || '').trim().split(nullTerminated ? '\0' : /\s+/).filter(Boolean);

    if (inputArgs.length === 0) return { code: 0, stdout: '' };

    // For now, just pass all args to the command
    // In a real implementation, we'd execute the command
    return { code: 0, stdout: inputArgs.join(' ') + '\n' };
  },
};

// ============================================================================
// All text commands
// ============================================================================

export const textCommands = [
  grepCommand,
  sedCommand,
  cutCommand,
  trCommand,
  diffCommand,
  teeCommand,
  xargsCommand,
];

// ============================================================================
// Helper functions
// ============================================================================

function highlightMatch(line: string, pattern: string, ignoreCase: boolean): string {
  try {
    const flags = ignoreCase ? 'gi' : 'g';
    const regex = new RegExp(pattern, flags);
    return line.replace(regex, (match) => `\x1b[1;31m${match}\x1b[0m`);
  } catch (e) {
    return line;
  }
}

function parseFieldList(list: string, max: number): number[] {
  const indices: number[] = [];
  const parts = list.split(',');

  for (const part of parts) {
    if (part.includes('-')) {
      const [start, end] = part.split('-').map(Number);
      for (let i = start; i <= Math.min(end, max); i++) {
        indices.push(i - 1); // Convert to 0-based
      }
    } else {
      const idx = parseInt(part, 10);
      if (idx > 0 && idx <= max) {
        indices.push(idx - 1);
      }
    }
  }

  return indices;
}
