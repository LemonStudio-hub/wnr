/**
 * Filesystem commands
 */

import type { CommandDefinition, TerminalContext, CommandResult, LsEntry } from '../types';
import { normalizePath, resolvePath, basename } from './core';

// ============================================================================
// ls - List directory contents
// ============================================================================

export const lsCommand: CommandDefinition = {
  name: 'ls',
  description: 'List directory contents',
  usage: 'ls [-l] [-a] [-h] [-R] [directory...]',
  execute: (args, ctx) => {
    let showAll = false;
    let longFormat = false;
    let humanReadable = false;
    let recursive = false;
    let targets: string[] = [];

    // Parse flags
    for (const arg of args) {
      if (arg === '--') continue;
      if (arg.startsWith('-') && arg.length > 1) {
        for (const flag of arg.slice(1)) {
          switch (flag) {
            case 'a': showAll = true; break;
            case 'l': longFormat = true; break;
            case 'h': humanReadable = true; break;
            case 'R': recursive = true; break;
          }
        }
      } else {
        targets.push(arg);
      }
    }

    if (targets.length === 0) targets = ['.'];

    const output: string[] = [];

    for (const target of targets) {
      const path = resolvePath(ctx.cwd, target);

      try {
        const stat = ctx.fs.statSync(path);

        if (stat.isFile()) {
          if (longFormat) {
            output.push(formatLsEntry(getFileEntry(ctx, path)));
          } else {
            output.push(basename(path));
          }
          continue;
        }

        if (!stat.isDirectory()) continue;

        if (targets.length > 1) {
          output.push(`${path}:`);
        }

        const entries = listDirectory(ctx, path, showAll);

        if (longFormat) {
          output.push(`total ${entries.length}`);
          for (const entry of entries) {
            output.push(formatLsEntry(entry, humanReadable));
          }
        } else {
          output.push(entries.map(e => {
            if (e.type === 'directory') return `\x1b[1;34m${e.name}\x1b[0m`;
            if (e.name.endsWith('.js') || e.name.endsWith('.ts')) return `\x1b[0;32m${e.name}\x1b[0m`;
            return e.name;
          }).join(longFormat ? '\n' : '  '));
        }

        if (recursive && targets.length > 1) output.push('');
      } catch (e) {
        output.push(`ls: cannot access '${target}': No such file or directory`);
      }
    }

    return { code: 0, stdout: output.join('\n') + '\n' };
  },
};

// ============================================================================
// cat - Display file contents
// ============================================================================

export const catCommand: CommandDefinition = {
  name: 'cat',
  description: 'Display file contents',
  usage: 'cat [-n] [-b] [file...]',
  execute: (args, ctx, stdin) => {
    let showNumbers = false;
    let numberNonBlank = false;
    let files: string[] = [];

    for (const arg of args) {
      if (arg === '-n') { showNumbers = true; continue; }
      if (arg === '-b') { numberNonBlank = true; showNumbers = true; continue; }
      if (arg === '--') continue;
      files.push(arg);
    }

    // If no files and stdin available, use stdin
    if (files.length === 0 && stdin) {
      if (showNumbers) {
        return { code: 0, stdout: addLineNumbers(stdin, numberNonBlank) };
      }
      return { code: 0, stdout: stdin };
    }

    if (files.length === 0) {
      return { code: 0, stdout: '' };
    }

    const output: string[] = [];

    for (const file of files) {
      const path = resolvePath(ctx.cwd, file);

      try {
        const stat = ctx.fs.statSync(path);
        if (stat.isDirectory()) {
          output.push(`cat: ${file}: Is a directory`);
          continue;
        }

        const content = ctx.fs.readFileSync(path, 'utf-8');
        if (showNumbers) {
          output.push(addLineNumbers(content, numberNonBlank));
        } else {
          output.push(content);
        }
      } catch (e) {
        output.push(`cat: ${file}: No such file or directory`);
      }
    }

    return { code: 0, stdout: output.join('') };
  },
};

// ============================================================================
// head - Display first lines of file
// ============================================================================

export const headCommand: CommandDefinition = {
  name: 'head',
  description: 'Display first lines of file',
  usage: 'head [-n count] [-c bytes] [file...]',
  execute: (args, ctx, stdin) => {
    let lines = 10;
    let bytes = 0;
    let files: string[] = [];

    for (let i = 0; i < args.length; i++) {
      if (args[i] === '-n' && i + 1 < args.length) {
        lines = parseInt(args[++i], 10);
      } else if (args[i] === '-c' && i + 1 < args.length) {
        bytes = parseInt(args[++i], 10);
      } else if (!args[i].startsWith('-')) {
        files.push(args[i]);
      }
    }

    const getContent = (content: string): string => {
      if (bytes > 0) return content.slice(0, bytes);
      return content.split('\n').slice(0, lines).join('\n');
    };

    if (files.length === 0 && stdin) {
      return { code: 0, stdout: getContent(stdin) };
    }

    if (files.length === 0) return { code: 0, stdout: '' };

    const output: string[] = [];
    for (const file of files) {
      const path = resolvePath(ctx.cwd, file);
      try {
        const content = ctx.fs.readFileSync(path, 'utf-8');
        if (files.length > 1) output.push(`==> ${file} <==`);
        output.push(getContent(content));
      } catch (e) {
        output.push(`head: cannot open '${file}' for reading: No such file or directory`);
      }
    }

    return { code: 0, stdout: output.join('\n') + '\n' };
  },
};

// ============================================================================
// tail - Display last lines of file
// ============================================================================

export const tailCommand: CommandDefinition = {
  name: 'tail',
  description: 'Display last lines of file',
  usage: 'tail [-n count] [-c bytes] [file...]',
  execute: (args, ctx, stdin) => {
    let lines = 10;
    let bytes = 0;
    let files: string[] = [];

    for (let i = 0; i < args.length; i++) {
      if (args[i] === '-n' && i + 1 < args.length) {
        lines = parseInt(args[++i], 10);
      } else if (args[i] === '-c' && i + 1 < args.length) {
        bytes = parseInt(args[++i], 10);
      } else if (!args[i].startsWith('-')) {
        files.push(args[i]);
      }
    }

    const getContent = (content: string): string => {
      if (bytes > 0) return content.slice(-bytes);
      const allLines = content.split('\n');
      return allLines.slice(-lines).join('\n');
    };

    if (files.length === 0 && stdin) {
      return { code: 0, stdout: getContent(stdin) };
    }

    if (files.length === 0) return { code: 0, stdout: '' };

    const output: string[] = [];
    for (const file of files) {
      const path = resolvePath(ctx.cwd, file);
      try {
        const content = ctx.fs.readFileSync(path, 'utf-8');
        if (files.length > 1) output.push(`==> ${file} <==`);
        output.push(getContent(content));
      } catch (e) {
        output.push(`tail: cannot open '${file}' for reading: No such file or directory`);
      }
    }

    return { code: 0, stdout: output.join('\n') + '\n' };
  },
};

// ============================================================================
// touch - Create empty file / update timestamp
// ============================================================================

export const touchCommand: CommandDefinition = {
  name: 'touch',
  description: 'Create empty file or update timestamp',
  usage: 'touch [-c] [file...]',
  execute: (args, ctx) => {
    let noCreate = false;
    let files: string[] = [];

    for (const arg of args) {
      if (arg === '-c') { noCreate = true; continue; }
      if (arg === '--') continue;
      files.push(arg);
    }

    if (files.length === 0) {
      return { code: 1, stderr: 'touch: missing file operand' };
    }

    for (const file of files) {
      const path = resolvePath(ctx.cwd, file);

      try {
        ctx.fs.statSync(path);
        // File exists - update timestamp (no-op in virtual fs)
      } catch (e) {
        if (noCreate) continue;
        // Create empty file
        try {
          // Ensure parent directory exists
          const parent = path.substring(0, path.lastIndexOf('/')) || '/';
          ctx.fs.mkdirSync(parent, { recursive: true });
          ctx.fs.writeFileSync(path, '');
        } catch (e2) {
          return { code: 1, stderr: `touch: cannot touch '${file}': No such file or directory` };
        }
      }
    }

    return { code: 0 };
  },
};

// ============================================================================
// mkdir - Create directory
// ============================================================================

export const mkdirCommand: CommandDefinition = {
  name: 'mkdir',
  description: 'Create directories',
  usage: 'mkdir [-p] [-m mode] [directory...]',
  execute: (args, ctx) => {
    let parents = false;
    let dirs: string[] = [];

    for (let i = 0; i < args.length; i++) {
      if (args[i] === '-p') { parents = true; continue; }
      if (args[i] === '-m' && i + 1 < args.length) { i++; continue; }
      if (args[i] === '--') continue;
      dirs.push(args[i]);
    }

    if (dirs.length === 0) {
      return { code: 1, stderr: 'mkdir: missing operand' };
    }

    for (const dir of dirs) {
      const path = resolvePath(ctx.cwd, dir);

      try {
        ctx.fs.statSync(path);
        if (!parents) {
          return { code: 1, stderr: `mkdir: cannot create directory '${dir}': File exists` };
        }
      } catch (e) {
        try {
          ctx.fs.mkdirSync(path, { recursive: parents });
        } catch (e2: any) {
          if (!parents) {
            return { code: 1, stderr: `mkdir: cannot create directory '${dir}': No such file or directory` };
          }
        }
      }
    }

    return { code: 0 };
  },
};

// ============================================================================
// rm - Remove files/directories
// ============================================================================

export const rmCommand: CommandDefinition = {
  name: 'rm',
  description: 'Remove files or directories',
  usage: 'rm [-r] [-f] [-i] [file...]',
  execute: (args, ctx) => {
    let recursive = false;
    let force = false;
    let interactive = false;
    let files: string[] = [];

    for (const arg of args) {
      if (arg === '-r' || arg === '-R' || arg === '--recursive') { recursive = true; continue; }
      if (arg === '-f' || arg === '--force') { force = true; continue; }
      if (arg === '-i') { interactive = true; continue; }
      if (arg === '-rf' || arg === '-fr') { recursive = true; force = true; continue; }
      if (arg === '--') continue;
      files.push(arg);
    }

    if (files.length === 0) {
      if (force) return { code: 0 };
      return { code: 1, stderr: 'rm: missing operand' };
    }

    for (const file of files) {
      const path = resolvePath(ctx.cwd, file);

      try {
        const stat = ctx.fs.statSync(path);

        if (stat.isDirectory()) {
          if (!recursive) {
            return { code: 1, stderr: `rm: cannot remove '${file}': Is a directory` };
          }
          removeDirectory(ctx, path);
        } else {
          ctx.fs.unlinkSync(path);
        }
      } catch (e) {
        if (!force) {
          return { code: 1, stderr: `rm: cannot remove '${file}': No such file or directory` };
        }
      }
    }

    return { code: 0 };
  },
};

// ============================================================================
// cp - Copy files
// ============================================================================

export const cpCommand: CommandDefinition = {
  name: 'cp',
  description: 'Copy files and directories',
  usage: 'cp [-r] [-f] source... destination',
  execute: (args, ctx) => {
    let recursive = false;
    let force = false;
    let sources: string[] = [];

    for (const arg of args) {
      if (arg === '-r' || arg === '-R' || arg === '--recursive') { recursive = true; continue; }
      if (arg === '-f' || arg === '--force') { force = true; continue; }
      if (arg === '--') continue;
      sources.push(arg);
    }

    if (sources.length < 2) {
      return { code: 1, stderr: 'cp: missing file operand' };
    }

    const dest = sources.pop()!;
    const destPath = resolvePath(ctx.cwd, dest);

    // Check if destination is directory
    let destIsDir = false;
    try {
      const stat = ctx.fs.statSync(destPath);
      destIsDir = stat.isDirectory();
    } catch (e) {
      // Destination doesn't exist
    }

    for (const source of sources) {
      const sourcePath = resolvePath(ctx.cwd, source);
      const sourceName = basename(sourcePath);
      const targetPath = destIsDir ? destPath + '/' + sourceName : destPath;

      try {
        const stat = ctx.fs.statSync(sourcePath);

        if (stat.isDirectory()) {
          if (!recursive) {
            return { code: 1, stderr: `cp: -r not specified; omitting directory '${source}'` };
          }
          copyDirectory(ctx, sourcePath, targetPath);
        } else {
          const content = ctx.fs.readFileSync(sourcePath, 'utf-8');
          // Ensure target directory exists
          const targetDir = targetPath.substring(0, targetPath.lastIndexOf('/')) || '/';
          ctx.fs.mkdirSync(targetDir, { recursive: true });
          ctx.fs.writeFileSync(targetPath, content);
        }
      } catch (e) {
        return { code: 1, stderr: `cp: cannot stat '${source}': No such file or directory` };
      }
    }

    return { code: 0 };
  },
};

// ============================================================================
// mv - Move/rename files
// ============================================================================

export const mvCommand: CommandDefinition = {
  name: 'mv',
  description: 'Move/rename files',
  usage: 'mv [-f] source... destination',
  execute: (args, ctx) => {
    let force = false;
    let sources: string[] = [];

    for (const arg of args) {
      if (arg === '-f' || arg === '--force') { force = true; continue; }
      if (arg === '--') continue;
      sources.push(arg);
    }

    if (sources.length < 2) {
      return { code: 1, stderr: 'mv: missing file operand' };
    }

    const dest = sources.pop()!;
    const destPath = resolvePath(ctx.cwd, dest);

    // Check if destination is directory
    let destIsDir = false;
    try {
      const stat = ctx.fs.statSync(destPath);
      destIsDir = stat.isDirectory();
    } catch (e) {}

    for (const source of sources) {
      const sourcePath = resolvePath(ctx.cwd, source);
      const sourceName = basename(sourcePath);
      const targetPath = destIsDir ? destPath + '/' + sourceName : destPath;

      try {
        const content = ctx.fs.readFileSync(sourcePath, 'utf-8');
        const targetDir = targetPath.substring(0, targetPath.lastIndexOf('/')) || '/';
        ctx.fs.mkdirSync(targetDir, { recursive: true });
        ctx.fs.writeFileSync(targetPath, content);
        ctx.fs.unlinkSync(sourcePath);
      } catch (e) {
        return { code: 1, stderr: `mv: cannot stat '${source}': No such file or directory` };
      }
    }

    return { code: 0 };
  },
};

// ============================================================================
// find - Find files
// ============================================================================

export const findCommand: CommandDefinition = {
  name: 'find',
  description: 'Search for files',
  usage: 'find [path...] [-name pattern] [-type f|d]',
  execute: (args, ctx) => {
    let paths: string[] = [];
    let namePattern = '';
    let typeFilter = '';

    for (let i = 0; i < args.length; i++) {
      if (args[i] === '-name' && i + 1 < args.length) {
        namePattern = args[++i];
      } else if (args[i] === '-type' && i + 1 < args.length) {
        typeFilter = args[++i];
      } else if (!args[i].startsWith('-')) {
        paths.push(args[i]);
      }
    }

    if (paths.length === 0) paths = ['.'];

    const results: string[] = [];

    for (const searchPath of paths) {
      const fullPath = resolvePath(ctx.cwd, searchPath);
      findFiles(ctx, fullPath, namePattern, typeFilter, results);
    }

    return { code: 0, stdout: results.join('\n') + '\n' };
  },
};

// ============================================================================
// wc - Word count
// ============================================================================

export const wcCommand: CommandDefinition = {
  name: 'wc',
  description: 'Count lines, words, and bytes',
  usage: 'wc [-l] [-w] [-c] [file...]',
  execute: (args, ctx, stdin) => {
    let showLines = false;
    let showWords = false;
    let showBytes = false;
    let files: string[] = [];

    for (const arg of args) {
      if (arg === '-l') { showLines = true; continue; }
      if (arg === '-w') { showWords = true; continue; }
      if (arg === '-c' || arg === '-m') { showBytes = true; continue; }
      if (arg === '--') continue;
      files.push(arg);
    }

    // If no flags, show all
    if (!showLines && !showWords && !showBytes) {
      showLines = showWords = showBytes = true;
    }

    const countContent = (content: string) => ({
      lines: content.split('\n').length - 1,
      words: content.split(/\s+/).filter(Boolean).length,
      bytes: content.length,
    });

    const formatResult = (counts: { lines: number; words: number; bytes: number }, name?: string) => {
      const parts: string[] = [];
      if (showLines) parts.push(String(counts.lines).padStart(7));
      if (showWords) parts.push(String(counts.words).padStart(7));
      if (showBytes) parts.push(String(counts.bytes).padStart(7));
      if (name) parts.push(name);
      return parts.join(' ');
    };

    if (files.length === 0 && stdin) {
      return { code: 0, stdout: formatResult(countContent(stdin)) + '\n' };
    }

    if (files.length === 0) return { code: 0, stdout: '' };

    const output: string[] = [];
    let totalLines = 0, totalWords = 0, totalBytes = 0;

    for (const file of files) {
      const path = resolvePath(ctx.cwd, file);
      try {
        const content = ctx.fs.readFileSync(path, 'utf-8');
        const counts = countContent(content);
        totalLines += counts.lines;
        totalWords += counts.words;
        totalBytes += counts.bytes;
        output.push(formatResult(counts, file));
      } catch (e) {
        output.push(`wc: ${file}: No such file or directory`);
      }
    }

    if (files.length > 1) {
      output.push(formatResult({ lines: totalLines, words: totalWords, bytes: totalBytes }, 'total'));
    }

    return { code: 0, stdout: output.join('\n') + '\n' };
  },
};

// ============================================================================
// sort - Sort lines
// ============================================================================

export const sortCommand: CommandDefinition = {
  name: 'sort',
  description: 'Sort lines of text',
  usage: 'sort [-r] [-n] [-u] [-f] [file...]',
  execute: (args, ctx, stdin) => {
    let reverse = false;
    let numeric = false;
    let unique = false;
    let ignoreCase = false;
    let files: string[] = [];

    for (const arg of args) {
      if (arg === '-r' || arg === '--reverse') { reverse = true; continue; }
      if (arg === '-n' || arg === '--numeric-sort') { numeric = true; continue; }
      if (arg === '-u' || arg === '--unique') { unique = true; continue; }
      if (arg === '-f' || arg === '--ignore-case') { ignoreCase = true; continue; }
      if (arg === '--') continue;
      files.push(arg);
    }

    let content = stdin || '';

    for (const file of files) {
      const path = resolvePath(ctx.cwd, file);
      try {
        content += ctx.fs.readFileSync(path, 'utf-8');
      } catch (e) {
        return { code: 1, stderr: `sort: cannot read '${file}': No such file or directory` };
      }
    }

    let lines = content.split('\n').filter(l => l !== '' || content.endsWith('\n'));

    if (numeric) {
      lines.sort((a, b) => {
        const na = parseFloat(a);
        const nb = parseFloat(b);
        if (!isNaN(na) && !isNaN(nb)) return na - nb;
        return a.localeCompare(b);
      });
    } else if (ignoreCase) {
      lines.sort((a, b) => a.toLowerCase().localeCompare(b.toLowerCase()));
    } else {
      lines.sort();
    }

    if (reverse) lines.reverse();
    if (unique) lines = [...new Set(lines)];

    return { code: 0, stdout: lines.join('\n') + '\n' };
  },
};

// ============================================================================
// uniq - Remove duplicate lines
// ============================================================================

export const uniqCommand: CommandDefinition = {
  name: 'uniq',
  description: 'Remove duplicate lines',
  usage: 'uniq [-c] [-d] [-u] [input [output]]',
  execute: (args, ctx, stdin) => {
    let count = false;
    let duplicates = false;
    let unique = false;
    let files: string[] = [];

    for (const arg of args) {
      if (arg === '-c' || arg === '--count') { count = true; continue; }
      if (arg === '-d' || arg === '--repeated') { duplicates = true; continue; }
      if (arg === '-u' || arg === '--unique') { unique = true; continue; }
      if (arg === '--') continue;
      files.push(arg);
    }

    let content = stdin || '';
    if (files.length > 0) {
      const path = resolvePath(ctx.cwd, files[0]);
      try {
        content = ctx.fs.readFileSync(path, 'utf-8');
      } catch (e) {
        return { code: 1, stderr: `uniq: cannot read '${files[0]}': No such file or directory` };
      }
    }

    const lines = content.split('\n');
    const result: string[] = [];
    let currentLine = '';
    let currentCount = 0;

    for (const line of lines) {
      if (line === currentLine) {
        currentCount++;
      } else {
        if (currentLine !== '' || currentCount > 0) {
          if (count) {
            result.push(`${String(currentCount).padStart(7)} ${currentLine}`);
          } else if (duplicates && currentCount > 1) {
            result.push(currentLine);
          } else if (unique && currentCount === 1) {
            result.push(currentLine);
          } else if (!duplicates && !unique) {
            result.push(currentLine);
          }
        }
        currentLine = line;
        currentCount = 1;
      }
    }

    // Handle last line
    if (currentLine !== '' || currentCount > 0) {
      if (count) {
        result.push(`${String(currentCount).padStart(7)} ${currentLine}`);
      } else if (duplicates && currentCount > 1) {
        result.push(currentLine);
      } else if (unique && currentCount === 1) {
        result.push(currentLine);
      } else if (!duplicates && !unique) {
        result.push(currentLine);
      }
    }

    return { code: 0, stdout: result.join('\n') + '\n' };
  },
};

// ============================================================================
// chmod - Change permissions (stub)
// ============================================================================

export const chmodCommand: CommandDefinition = {
  name: 'chmod',
  description: 'Change file permissions',
  usage: 'chmod MODE file...',
  execute: (args, ctx) => {
    if (args.length < 2) {
      return { code: 1, stderr: 'chmod: missing operand' };
    }

    // Virtual filesystem doesn't support permissions
    // Just check files exist
    for (const file of args.slice(1)) {
      const path = resolvePath(ctx.cwd, file);
      try {
        ctx.fs.statSync(path);
      } catch (e) {
        return { code: 1, stderr: `chmod: cannot access '${file}': No such file or directory` };
      }
    }

    return { code: 0 };
  },
};

// ============================================================================
// ln - Create links (stub)
// ============================================================================

export const lnCommand: CommandDefinition = {
  name: 'ln',
  description: 'Create links',
  usage: 'ln [-s] target link_name',
  execute: (args) => {
    if (args.length < 2) {
      return { code: 1, stderr: 'ln: missing operand' };
    }
    return { code: 0 };
  },
};

// ============================================================================
// df - Disk usage
// ============================================================================

export const dfCommand: CommandDefinition = {
  name: 'df',
  description: 'Report file system disk space usage',
  usage: 'df [-h] [file...]',
  execute: (args, ctx) => {
    const humanReadable = args.includes('-h') || args.includes('--human-readable');

    const output = [
      'Filesystem     1K-blocks    Used Available Use% Mounted on',
    ];

    // Simulate virtual filesystem stats
    const total = 1024 * 1024; // 1GB
    const used = 1024 * 100;   // 100MB
    const available = total - used;
    const usePercent = Math.round((used / total) * 100);

    if (humanReadable) {
      output.push(`virtual        ${formatBytes(total)}  ${formatBytes(used)}  ${formatBytes(available)}  ${usePercent}% /`);
    } else {
      output.push(`virtual          ${total}    ${used}    ${available}  ${usePercent}% /`);
    }

    return { code: 0, stdout: output.join('\n') + '\n' };
  },
};

// ============================================================================
// du - Directory usage
// ============================================================================

export const duCommand: CommandDefinition = {
  name: 'du',
  description: 'Estimate file space usage',
  usage: 'du [-h] [-s] [directory...]',
  execute: (args, ctx) => {
    let humanReadable = false;
    let summary = false;
    let targets: string[] = [];

    for (const arg of args) {
      if (arg === '-h') { humanReadable = true; continue; }
      if (arg === '-s') { summary = true; continue; }
      if (arg === '--') continue;
      targets.push(arg);
    }

    if (targets.length === 0) targets = ['.'];

    const output: string[] = [];

    for (const target of targets) {
      const path = resolvePath(ctx.cwd, target);
      try {
        const size = getDirectorySize(ctx, path);
        const sizeStr = humanReadable ? formatBytes(size) : String(size);
        output.push(`${sizeStr}\t${target}`);
      } catch (e) {
        output.push(`du: cannot access '${target}': No such file or directory`);
      }
    }

    return { code: 0, stdout: output.join('\n') + '\n' };
  },
};

// ============================================================================
// stat - File status
// ============================================================================

export const statCommand: CommandDefinition = {
  name: 'stat',
  description: 'Display file status',
  usage: 'stat [file...]',
  execute: (args, ctx) => {
    if (args.length === 0) {
      return { code: 1, stderr: 'stat: missing operand' };
    }

    const output: string[] = [];

    for (const file of args) {
      const path = resolvePath(ctx.cwd, file);
      try {
        const stat = ctx.fs.statSync(path);
        output.push(`  File: ${file}`);
        output.push(`  Size: ${stat.size || 0}\tBlocks: ${Math.ceil((stat.size || 0) / 512) * 8}\tIO Block: 4096\t${stat.isDirectory() ? 'directory' : 'regular file'}`);
        output.push(`Access: (${formatMode(stat.mode || 0o644)}/${octalMode(stat.mode || 0o644)})\tUid: ( 1000/  user)\tGid: ( 1000/  user)`);
        output.push(`Modify: ${stat.mtime ? new Date(stat.mtime).toISOString() : '1970-01-01T00:00:00.000Z'}`);
        output.push(`Change: ${stat.ctime ? new Date(stat.ctime).toISOString() : '1970-01-01T00:00:00.000Z'}`);
        output.push('');
      } catch (e) {
        output.push(`stat: cannot stat '${file}': No such file or directory`);
      }
    }

    return { code: 0, stdout: output.join('\n') };
  },
};

// ============================================================================
// All filesystem commands
// ============================================================================

export const filesystemCommands = [
  lsCommand,
  catCommand,
  headCommand,
  tailCommand,
  touchCommand,
  mkdirCommand,
  rmCommand,
  cpCommand,
  mvCommand,
  findCommand,
  wcCommand,
  sortCommand,
  uniqCommand,
  chmodCommand,
  lnCommand,
  dfCommand,
  duCommand,
  statCommand,
];

function getFileEntry(ctx: TerminalContext, filePath: string): LsEntry {
  const stat = ctx.fs.statSync(filePath);
  return {
    name: basename(filePath),
    type: stat.isDirectory() ? 'directory' : 'file',
    size: stat.size || 0,
    mode: stat.mode || 0o644,
    mtime: stat.mtime ? new Date(stat.mtime) : new Date(),
    permissions: formatMode(stat.mode || 0o644),
  };
}

function listDirectory(ctx: TerminalContext, dirPath: string, showAll: boolean): LsEntry[] {
  const entries: LsEntry[] = [];
  const items = ctx.fs.readdirSync(dirPath);

  for (const item of items) {
    if (!showAll && item.startsWith('.')) continue;

    const fullPath = dirPath === '/' ? '/' + item : dirPath + '/' + item;
    try {
      const stat = ctx.fs.statSync(fullPath);
      entries.push({
        name: item,
        type: stat.isDirectory() ? 'directory' : 'file',
        size: stat.size || 0,
        mode: stat.mode || 0o644,
        mtime: stat.mtime ? new Date(stat.mtime) : new Date(),
        permissions: formatMode(stat.mode || 0o644),
      });
    } catch (e) {}
  }

  return entries.sort((a, b) => a.name.localeCompare(b.name));
}

function formatLsEntry(entry: LsEntry, humanReadable = false): string {
  const typeChar = entry.type === 'directory' ? 'd' : '-';
  const sizeStr = humanReadable ? formatBytes(entry.size) : String(entry.size).padStart(8);
  const date = entry.mtime.toLocaleDateString('en-US', { month: 'short', day: '2-digit', hour: '2-digit', minute: '2-digit' });
  const name = entry.type === 'directory' ? `\x1b[1;34m${entry.name}\x1b[0m` : entry.name;
  return `${typeChar}${entry.permissions}  1 user user ${sizeStr} ${date} ${name}`;
}

function formatMode(mode: number): string {
  const perms = ['---', '--x', '-w-', '-wx', 'r--', 'r-x', 'rw-', 'rwx'];
  return perms[(mode >> 6) & 7] + perms[(mode >> 3) & 7] + perms[mode & 7];
}

function octalMode(mode: number): string {
  return '0' + ((mode >> 6) & 7).toString() + ((mode >> 3) & 7).toString() + (mode & 7).toString();
}

function formatBytes(bytes: number): string {
  const units = ['B', 'K', 'M', 'G', 'T'];
  let i = 0;
  let size = bytes;

  while (size >= 1024 && i < units.length - 1) {
    size /= 1024;
    i++;
  }

  return `${size.toFixed(i === 0 ? 0 : 1)}${units[i]}`;
}

function addLineNumbers(content: string, nonBlank: boolean): string {
  const lines = content.split('\n');
  let lineNum = 1;

  return lines.map(line => {
    if (nonBlank && line.trim() === '') return line;
    return `${String(lineNum++).padStart(6)}\t${line}`;
  }).join('\n');
}

function removeDirectory(ctx: TerminalContext, dirPath: string): void {
  const items = ctx.fs.readdirSync(dirPath);

  for (const item of items) {
    const fullPath = dirPath + '/' + item;
    const stat = ctx.fs.statSync(fullPath);

    if (stat.isDirectory()) {
      removeDirectory(ctx, fullPath);
    } else {
      ctx.fs.unlinkSync(fullPath);
    }
  }

  ctx.fs.rmdirSync(dirPath);
}

function copyDirectory(ctx: TerminalContext, src: string, dest: string): void {
  ctx.fs.mkdirSync(dest, { recursive: true });
  const items = ctx.fs.readdirSync(src);

  for (const item of items) {
    const srcPath = src + '/' + item;
    const destPath = dest + '/' + item;
    const stat = ctx.fs.statSync(srcPath);

    if (stat.isDirectory()) {
      copyDirectory(ctx, srcPath, destPath);
    } else {
      const content = ctx.fs.readFileSync(srcPath, 'utf-8');
      ctx.fs.writeFileSync(destPath, content);
    }
  }
}

function findFiles(ctx: TerminalContext, dirPath: string, namePattern: string, typeFilter: string, results: string[]): void {
  try {
    const items = ctx.fs.readdirSync(dirPath);

    for (const item of items) {
      const fullPath = dirPath + '/' + item;
      try {
        const stat = ctx.fs.statSync(fullPath);
        const isDir = stat.isDirectory();
        const isFile = stat.isFile();

        // Check type filter
        if (typeFilter === 'f' && !isFile) continue;
        if (typeFilter === 'd' && !isDir) continue;

        // Check name pattern
        if (namePattern) {
          const regex = new RegExp('^' + namePattern.replace(/\*/g, '.*').replace(/\?/g, '.') + '$');
          if (!regex.test(item)) {
            if (isDir) findFiles(ctx, fullPath, namePattern, typeFilter, results);
            continue;
          }
        }

        results.push(fullPath);
        if (isDir) findFiles(ctx, fullPath, namePattern, typeFilter, results);
      } catch (e) {}
    }
  } catch (e) {}
}

function getDirectorySize(ctx: TerminalContext, dirPath: string): number {
  let size = 0;

  try {
    const items = ctx.fs.readdirSync(dirPath);

    for (const item of items) {
      const fullPath = dirPath + '/' + item;
      try {
        const stat = ctx.fs.statSync(fullPath);
        if (stat.isDirectory()) {
          size += getDirectorySize(ctx, fullPath);
        } else {
          size += stat.size || 0;
        }
      } catch (e) {}
    }
  } catch (e) {}

  return size;
}
