/**
 * System commands
 */

import type { CommandDefinition, TerminalContext, CommandResult } from '../types';

// ============================================================================
// uname - System information
// ============================================================================

export const unameCommand: CommandDefinition = {
  name: 'uname',
  description: 'Print system information',
  usage: 'uname [-a] [-s] [-n] [-r] [-v] [-m] [-o]',
  execute: (args) => {
    let all = false;
    let showKernel = false;
    let showNode = false;
    let showRelease = false;
    let showVersion = false;
    let showMachine = false;
    let showOS = false;

    for (const arg of args) {
      if (arg === '-a') { all = true; continue; }
      if (arg === '-s') { showKernel = true; continue; }
      if (arg === '-n') { showNode = true; continue; }
      if (arg === '-r') { showRelease = true; continue; }
      if (arg === '-v') { showVersion = true; continue; }
      if (arg === '-m') { showMachine = true; continue; }
      if (arg === '-o') { showOS = true; continue; }
    }

    // If no flags, show kernel name
    if (!all && !showKernel && !showNode && !showRelease && !showVersion && !showMachine && !showOS) {
      showKernel = true;
    }

    const parts: string[] = [];
    const userAgent = navigator.userAgent;

    if (all || showKernel) parts.push('BrowserFS');
    if (all || showNode) parts.push('vtp-browser');
    if (all || showRelease) parts.push('1.0.0');
    if (all || showVersion) parts.push('#1 SMP PREEMPT_DYNAMIC Browser');
    if (all || showMachine) {
      const arch = userAgent.includes('x86') ? 'x86_64' : userAgent.includes('arm') ? 'aarch64' : 'x86_64';
      parts.push(arch);
    }
    if (all || showOS) parts.push('GNU/Linux');

    return { code: 0, stdout: parts.join(' ') + '\n' };
  },
};

// ============================================================================
// whoami - Current user
// ============================================================================

export const whoamiCommand: CommandDefinition = {
  name: 'whoami',
  description: 'Print current user name',
  usage: 'whoami',
  execute: (_args, ctx) => {
    return { code: 0, stdout: ctx.user + '\n' };
  },
};

// ============================================================================
// hostname - Hostname
// ============================================================================

export const hostnameCommand: CommandDefinition = {
  name: 'hostname',
  description: 'Print or set the system hostname',
  usage: 'hostname [-f] [-i]',
  execute: (args, ctx) => {
    let showFQDN = false;
    let showIP = false;

    for (const arg of args) {
      if (arg === '-f' || arg === '--fqdn') { showFQDN = true; continue; }
      if (arg === '-i' || arg === '--ip-address') { showIP = true; continue; }
    }

    if (showIP) {
      return { code: 0, stdout: '127.0.0.1\n' };
    }

    if (showFQDN) {
      return { code: 0, stdout: `${ctx.hostname}.local\n` };
    }

    return { code: 0, stdout: ctx.hostname + '\n' };
  },
};

// ============================================================================
// date - Current date/time
// ============================================================================

export const dateCommand: CommandDefinition = {
  name: 'date',
  description: 'Print or set the system date and time',
  usage: 'date [-u] [+FORMAT] [YYYY-MM-DD HH:MM:SS]',
  execute: (args) => {
    let utc = false;
    let format = '';

    for (const arg of args) {
      if (arg === '-u' || arg === '--utc') { utc = true; continue; }
      if (arg.startsWith('+')) { format = arg.slice(1); continue; }
    }

    const now = new Date();
    let output: string;

    if (format) {
      output = formatDate(now, format, utc);
    } else {
      output = now.toString();
    }

    return { code: 0, stdout: output + '\n' };
  },
};

// ============================================================================
// uptime - Uptime
// ============================================================================

export const uptimeCommand: CommandDefinition = {
  name: 'uptime',
  description: 'Tell how long the system has been running',
  usage: 'uptime [-p] [-s]',
  execute: (args, ctx) => {
    let pretty = false;
    let since = false;

    for (const arg of args) {
      if (arg === '-p' || arg === '--pretty') { pretty = true; continue; }
      if (arg === '-s' || arg === '--since') { since = true; continue; }
    }

    const uptimeMs = Date.now() - ctx.startTime;
    const uptimeSec = Math.floor(uptimeMs / 1000);
    const days = Math.floor(uptimeSec / 86400);
    const hours = Math.floor((uptimeSec % 86400) / 3600);
    const minutes = Math.floor((uptimeSec % 3600) / 60);
    const seconds = uptimeSec % 60;

    if (since) {
      const startDate = new Date(ctx.startTime);
      return { code: 0, stdout: startDate.toISOString() + '\n' };
    }

    if (pretty) {
      const parts: string[] = [];
      if (days > 0) parts.push(`${days} day${days !== 1 ? 's' : ''}`);
      if (hours > 0) parts.push(`${hours} hour${hours !== 1 ? 's' : ''}`);
      if (minutes > 0) parts.push(`${minutes} minute${minutes !== 1 ? 's' : ''}`);
      return { code: 0, stdout: `up ${parts.join(', ')}\n` };
    }

    const timeStr = `${hours}:${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
    const loadAvg = '0.00, 0.00, 0.00';
    const userCount = 1;

    return {
      code: 0,
      stdout: ` ${timeStr} up ${days} days, ${hours}:${String(minutes).padStart(2, '0')}, ${userCount} user, load average: ${loadAvg}\n`
    };
  },
};

// ============================================================================
// free - Memory usage
// ============================================================================

export const freeCommand: CommandDefinition = {
  name: 'free',
  description: 'Display amount of free and used memory',
  usage: 'free [-h] [-b] [-k] [-m] [-g]',
  execute: (args) => {
    let humanReadable = false;
    let unit = 'K';

    for (const arg of args) {
      if (arg === '-h' || arg === '--human') { humanReadable = true; continue; }
      if (arg === '-b') { unit = 'B'; continue; }
      if (arg === '-k') { unit = 'K'; continue; }
      if (arg === '-m') { unit = 'M'; continue; }
      if (arg === '-g') { unit = 'G'; continue; }
    }

    // Get memory info from performance API
    const memory = (performance as any).memory;
    const totalHeap = memory ? memory.totalJSHeapSize : 100 * 1024 * 1024;
    const usedHeap = memory ? memory.usedJSHeapSize : 50 * 1024 * 1024;
    const heapLimit = memory ? memory.jsHeapSizeLimit : 2 * 1024 * 1024 * 1024;

    // Simulate system memory
    const totalMem = 8 * 1024 * 1024 * 1024; // 8GB
    const usedMem = 4 * 1024 * 1024 * 1024;   // 4GB
    const freeMem = totalMem - usedMem;
    const sharedMem = 512 * 1024 * 1024;
    const buffCache = 1 * 1024 * 1024 * 1024;
    const availableMem = freeMem + buffCache;
    const swapTotal = 2 * 1024 * 1024 * 1024;
    const swapUsed = 512 * 1024 * 1024;
    const swapFree = swapTotal - swapUsed;

    const formatSize = (bytes: number): string => {
      if (humanReadable) {
        const units = ['B', 'K', 'M', 'G', 'T'];
        let i = 0;
        let size = bytes;
        while (size >= 1024 && i < units.length - 1) {
          size /= 1024;
          i++;
        }
        return `${size.toFixed(i === 0 ? 0 : 1)}${units[i]}`;
      }

      switch (unit) {
        case 'B': return String(bytes);
        case 'K': return String(Math.floor(bytes / 1024));
        case 'M': return String(Math.floor(bytes / (1024 * 1024)));
        case 'G': return String(Math.floor(bytes / (1024 * 1024 * 1024)));
        default: return String(Math.floor(bytes / 1024));
      }
    };

    const output = [
      '              total        used        free      shared  buff/cache   available',
      `Mem:    ${formatSize(totalMem).padStart(12)}${formatSize(usedMem).padStart(12)}${formatSize(freeMem).padStart(12)}${formatSize(sharedMem).padStart(12)}${formatSize(buffCache).padStart(12)}${formatSize(availableMem).padStart(12)}`,
      `Swap:   ${formatSize(swapTotal).padStart(12)}${formatSize(swapUsed).padStart(12)}${formatSize(swapFree).padStart(12)}`,
    ];

    return { code: 0, stdout: output.join('\n') + '\n' };
  },
};

// ============================================================================
// ps - Process list
// ============================================================================

export const psCommand: CommandDefinition = {
  name: 'ps',
  description: 'Report process status',
  usage: 'ps [-a] [-u] [-x] [-e] [-f]',
  execute: (args) => {
    let showAll = false;
    let showUser = false;
    let showExtended = false;
    let fullFormat = false;

    for (const arg of args) {
      if (arg === '-a') { showAll = true; continue; }
      if (arg === '-u') { showUser = true; continue; }
      if (arg === '-x') { showExtended = true; continue; }
      if (arg === '-e' || arg === '-A') { showAll = true; showExtended = true; continue; }
      if (arg === '-f') { fullFormat = true; continue; }
      if (arg === '-ef') { showAll = true; showExtended = true; fullFormat = true; continue; }
      if (arg === '-aux') { showAll = true; showUser = true; showExtended = true; continue; }
    }

    const pid = Math.floor(Math.random() * 30000) + 1000;
    const now = new Date();
    const timeStr = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;

    const output: string[] = [];

    if (fullFormat) {
      output.push('UID        PID  PPID  C STIME TTY          TIME CMD');
      output.push(`user      ${String(pid).padStart(5)}     1  0 ${timeStr} pts/0    00:00:00 /bin/bash`);
      output.push(`user      ${String(pid + 1).padStart(5)}     1  0 ${timeStr} pts/0    00:00:00 node`);
      output.push(`user      ${String(pid + 2).padStart(5)} ${String(pid + 1).padStart(5)}  0 ${timeStr} pts/0    00:00:00 ps -ef`);
    } else if (showUser) {
      output.push('USER       PID %CPU %MEM    VSZ   RSS TTY      STAT START   TIME COMMAND');
      output.push(`user      ${String(pid).padStart(5)}  0.0  0.1  12345  6789 pts/0    Ss   ${timeStr}   0:00 /bin/bash`);
      output.push(`user      ${String(pid + 1).padStart(5)}  0.5  0.5  98765 43210 pts/0    Sl   ${timeStr}   0:01 node`);
    } else {
      output.push('  PID TTY          TIME CMD');
      output.push(`${String(pid).padStart(5)} pts/0    00:00:00 bash`);
      output.push(`${String(pid + 1).padStart(5)} pts/0    00:00:00 node`);
      output.push(`${String(pid + 2).padStart(5)} pts/0    00:00:00 ps`);
    }

    return { code: 0, stdout: output.join('\n') + '\n' };
  },
};

// ============================================================================
// top - Process monitor
// ============================================================================

export const topCommand: CommandDefinition = {
  name: 'top',
  description: 'Display Linux processes',
  usage: 'top [-b] [-n count]',
  execute: (args, ctx) => {
    const now = new Date();
    const uptimeMs = Date.now() - ctx.startTime;
    const uptimeDays = Math.floor(uptimeMs / 86400000);
    const uptimeHours = Math.floor((uptimeMs % 86400000) / 3600000);
    const uptimeMinutes = Math.floor((uptimeMs % 3600000) / 60000);

    const memory = (performance as any).memory;
    const usedHeap = memory ? Math.floor(memory.usedJSHeapSize / (1024 * 1024)) : 50;
    const totalHeap = memory ? Math.floor(memory.totalJSHeapSize / (1024 * 1024)) : 100;

    const output = [
      `top - ${now.toLocaleTimeString()} up ${uptimeDays} days, ${uptimeHours}:${String(uptimeMinutes).padStart(2, '0')},  1 user,  load average: 0.00, 0.01, 0.05`,
      `Tasks:   3 total,   1 running,   2 sleeping,   0 stopped,   0 zombie`,
      `%Cpu(s):  0.3 us,  0.1 sy,  0.0 ni, 99.5 id,  0.0 wa,  0.0 hi,  0.0 si,  0.0 st`,
      `MiB Mem :   8192.0 total,   4096.0 free,   2048.0 used,   2048.0 buff/cache`,
      `MiB Swap:   2048.0 total,   1536.0 free,    512.0 used.   5632.0 avail Mem`,
      '',
      '    PID USER      PR  NI    VIRT    RES    SHR S  %CPU  %MEM     TIME+ COMMAND',
      `   ${String(1000 + Math.floor(Math.random() * 100)).padStart(5)} user      20   0   ${String(totalHeap).padStart(6)} ${String(usedHeap).padStart(6)}   3456 S   0.0   0.1   0:00.12 bash`,
      `   ${String(1100 + Math.floor(Math.random() * 100)).padStart(5)} user      20   0  198765  43210  12345 S   0.5   0.5   0:05.67 node`,
      `   ${String(1200 + Math.floor(Math.random() * 100)).padStart(5)} user      20   0   12345   6789   3456 R   0.0   0.1   0:00.01 top`,
    ];

    return { code: 0, stdout: output.join('\n') + '\n' };
  },
};

// ============================================================================
// kill - Kill process
// ============================================================================

export const killCommand: CommandDefinition = {
  name: 'kill',
  description: 'Send a signal to a process',
  usage: 'kill [-s SIGNAL] pid...',
  execute: (args) => {
    let signal = '15'; // SIGTERM
    let pids: string[] = [];

    for (let i = 0; i < args.length; i++) {
      if (args[i] === '-s' && i + 1 < args.length) {
        signal = args[++i];
        continue;
      }
      if (args[i] === '-l') {
        return {
          code: 0,
          stdout: ' 1) SIGHUP\t 2) SIGINT\t 3) SIGQUIT\t 4) SIGILL\n' +
                  ' 5) SIGTRAP\t 6) SIGABRT\t 7) SIGBUS\t 8) SIGFPE\n' +
                  ' 9) SIGKILL\t10) SIGUSR1\t11) SIGSEGV\t12) SIGUSR2\n' +
                  '13) SIGPIPE\t14) SIGALRM\t15) SIGTERM\t16) SIGSTKFLT\n' +
                  '17) SIGCHLD\t18) SIGCONT\t19) SIGSTOP\t20) SIGTSTP\n' +
                  '21) SIGTTIN\t22) SIGTTOU\t23) SIGURG\t24) SIGXCPU\n' +
                  '25) SIGXFSZ\t26) SIGVTALRM\t27) SIGPROF\t28) SIGWINCH\n' +
                  '29) SIGIO\t30) SIGPWR\t31) SIGSYS\n'
        };
      }
      if (args[i].startsWith('-')) {
        signal = args[i].slice(1);
        continue;
      }
      pids.push(args[i]);
    }

    if (pids.length === 0) {
      return { code: 1, stderr: 'kill: usage: kill [-s sigspec | -n signum | -sigspec] pid | jobspec ... or kill -l [sigspec]' };
    }

    // In browser environment, we can't actually kill processes
    // Just return success
    return { code: 0 };
  },
};

// ============================================================================
// sleep - Sleep for specified time
// ============================================================================

export const sleepCommand: CommandDefinition = {
  name: 'sleep',
  description: 'Sleep for a specified time',
  usage: 'sleep NUMBER[SUFFIX]...',
  execute: async (args) => {
    if (args.length === 0) {
      return { code: 1, stderr: 'sleep: missing operand' };
    }

    let seconds = 0;

    for (const arg of args) {
      const match = arg.match(/^(\d+(?:\.\d+)?)(s|m|h|d)?$/);
      if (!match) {
        return { code: 1, stderr: `sleep: invalid time interval '${arg}'` };
      }

      const value = parseFloat(match[1]);
      const unit = match[2] || 's';

      switch (unit) {
        case 's': seconds += value; break;
        case 'm': seconds += value * 60; break;
        case 'h': seconds += value * 3600; break;
        case 'd': seconds += value * 86400; break;
      }
    }

    // Limit to 10 seconds for browser safety
    if (seconds > 10) {
      return { code: 1, stderr: 'sleep: maximum sleep time is 10 seconds in browser environment' };
    }

    await new Promise(resolve => setTimeout(resolve, seconds * 1000));
    return { code: 0 };
  },
};

// ============================================================================
// which - Locate a command
// ============================================================================

export const whichCommand: CommandDefinition = {
  name: 'which',
  description: 'Locate a command',
  usage: 'which [-a] command...',
  execute: (args, ctx) => {
    let showAll = false;
    let commands: string[] = [];

    for (const arg of args) {
      if (arg === '-a') { showAll = true; continue; }
      commands.push(arg);
    }

    if (commands.length === 0) return { code: 1 };

    // In browser environment, all commands are built-in
    const output: string[] = [];
    for (const cmd of commands) {
      output.push(`/usr/bin/${cmd}`);
    }

    return { code: 0, stdout: output.join('\n') + '\n' };
  },
};

// ============================================================================
// type - Display information about command type
// ============================================================================

export const typeCommand: CommandDefinition = {
  name: 'type',
  description: 'Display information about command type',
  usage: 'type [-a] [-t] [-p] name...',
  execute: (args) => {
    let showAll = false;
    let typeOnly = false;
    let pathOnly = false;
    let names: string[] = [];

    for (const arg of args) {
      if (arg === '-a') { showAll = true; continue; }
      if (arg === '-t') { typeOnly = true; continue; }
      if (arg === '-p') { pathOnly = true; continue; }
      names.push(arg);
    }

    if (names.length === 0) return { code: 1 };

    // All commands are builtins in this shell
    const output: string[] = [];
    for (const name of names) {
      if (typeOnly) {
        output.push('builtin');
      } else if (pathOnly) {
        // No external commands
      } else {
        output.push(`${name} is a shell builtin`);
      }
    }

    return { code: 0, stdout: output.join('\n') + '\n' };
  },
};

// ============================================================================
// All system commands
// ============================================================================

export const systemCommands = [
  unameCommand,
  whoamiCommand,
  hostnameCommand,
  dateCommand,
  uptimeCommand,
  freeCommand,
  psCommand,
  topCommand,
  killCommand,
  sleepCommand,
  whichCommand,
  typeCommand,
];

// ============================================================================
// Helper functions
// ============================================================================

function formatDate(date: Date, format: string, utc: boolean): string {
  const get = (fn: () => number) => fn();
  const pad = (n: number, len = 2) => String(n).padStart(len, '0');

  const replacements: Record<string, string> = {
    '%Y': String(utc ? date.getUTCFullYear() : date.getFullYear()),
    '%m': pad(utc ? date.getUTCMonth() + 1 : date.getMonth() + 1),
    '%d': pad(utc ? date.getUTCDate() : date.getDate()),
    '%H': pad(utc ? date.getUTCHours() : date.getHours()),
    '%M': pad(utc ? date.getUTCMinutes() : date.getMinutes()),
    '%S': pad(utc ? date.getUTCSeconds() : date.getSeconds()),
    '%Z': utc ? 'UTC' : Intl.DateTimeFormat().resolvedOptions().timeZone,
    '%a': ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'][utc ? date.getUTCDay() : date.getDay()],
    '%A': ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'][utc ? date.getUTCDay() : date.getDay()],
    '%b': ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'][utc ? date.getUTCMonth() : date.getMonth()],
    '%B': ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'][utc ? date.getUTCMonth() : date.getMonth()],
    '%s': String(Math.floor(date.getTime() / 1000)),
  };

  let result = format;
  for (const [key, value] of Object.entries(replacements)) {
    result = result.replace(new RegExp(key.replace('%', '\\%'), 'g'), value);
  }

  return result;
}
