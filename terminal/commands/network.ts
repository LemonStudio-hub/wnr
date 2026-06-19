/**
 * Network commands
 */

import type { CommandDefinition, TerminalContext, CommandResult } from '../types';

// ============================================================================
// curl - Transfer data from URLs
// ============================================================================

export const curlCommand: CommandDefinition = {
  name: 'curl',
  description: 'Transfer data from or to a server',
  usage: 'curl [-o file] [-O] [-L] [-s] [-S] [-v] [-X method] [-d data] [-H header] URL',
  execute: async (args, ctx) => {
    let outputFile = '';
    let remoteName = false;
    let followRedirects = false;
    let silent = false;
    let showErrors = true;
    let verbose = false;
    let method = 'GET';
    let data = '';
    let headers: Record<string, string> = {};
    let urls: string[] = [];

    for (let i = 0; i < args.length; i++) {
      const arg = args[i];

      if (arg === '-o' && i + 1 < args.length) {
        outputFile = args[++i];
        continue;
      }
      if (arg === '-O' || arg === '--remote-name') {
        remoteName = true;
        continue;
      }
      if (arg === '-L' || arg === '--location') {
        followRedirects = true;
        continue;
      }
      if (arg === '-s' || arg === '--silent') {
        silent = true;
        continue;
      }
      if (arg === '-S' || arg === '--show-error') {
        showErrors = true;
        continue;
      }
      if (arg === '-v' || arg === '--verbose') {
        verbose = true;
        continue;
      }
      if (arg === '-X' && i + 1 < args.length) {
        method = args[++i].toUpperCase();
        continue;
      }
      if (arg === '-d' && i + 1 < args.length) {
        data = args[++i];
        if (method === 'GET') method = 'POST';
        continue;
      }
      if (arg === '-H' && i + 1 < args.length) {
        const headerStr = args[++i];
        const colonIndex = headerStr.indexOf(':');
        if (colonIndex > 0) {
          headers[headerStr.slice(0, colonIndex).trim()] = headerStr.slice(colonIndex + 1).trim();
        }
        continue;
      }
      if (arg === '--') {
        urls = args.slice(i + 1);
        break;
      }
      if (!arg.startsWith('-')) {
        urls.push(arg);
      }
    }

    if (urls.length === 0) {
      return { code: 1, stderr: 'curl: try \'curl --help\' for more information' };
    }

    const output: string[] = [];

    for (const url of urls) {
      try {
        if (verbose) {
          output.push(`* Trying to connect to ${new URL(url).hostname}...`);
          output.push(`* Connected to ${new URL(url).hostname} port ${new URL(url).port || '80'}`);
          output.push(`> ${method} ${new URL(url).pathname} HTTP/1.1`);
          output.push(`> Host: ${new URL(url).hostname}`);
          for (const [key, value] of Object.headers) {
            output.push(`> ${key}: ${value}`);
          }
          output.push('>');
        }

        const response = await fetch(url, {
          method,
          headers,
          body: data || undefined,
          redirect: followRedirects ? 'follow' : 'manual',
        });

        if (verbose) {
          output.push(`< HTTP/1.1 ${response.status} ${response.statusText}`);
          response.headers.forEach((value, key) => {
            output.push(`< ${key}: ${value}`);
          });
          output.push('<');
        }

        const body = await response.text();

        if (outputFile) {
          const path = outputFile.startsWith('/') ? outputFile : ctx.cwd + '/' + outputFile;
          ctx.fs.writeFileSync(path, body);
          if (!silent) output.push(`  % Total    % Received % Xferd  Speed   Time    Time    Time  Current`);
          if (!silent) output.push(`                                 Dload  Upload   Total   Spent    Left   Speed`);
          if (!silent) output.push(`100 ${body.length}    0 ${body.length}    0     0  12345      0 --:--:-- --:--:-- --:--:-- 12345`);
        } else if (remoteName) {
          const filename = new URL(url).pathname.split('/').pop() || 'index.html';
          const path = ctx.cwd + '/' + filename;
          ctx.fs.writeFileSync(path, body);
          output.push(`Saved to ${filename}`);
        } else {
          output.push(body);
        }
      } catch (error: any) {
        if (!silent) {
          output.push(`curl: (6) Could not resolve host: ${url}`);
          if (showErrors) {
            output.push(`curl: ${error.message}`);
          }
        }
      }
    }

    return { code: 0, stdout: output.join('\n') + '\n' };
  },
};

// ============================================================================
// wget - Download files
// ============================================================================

export const wgetCommand: CommandDefinition = {
  name: 'wget',
  description: 'Download files from the web',
  usage: 'wget [-O file] [-q] [-c] URL',
  execute: async (args, ctx) => {
    let outputFile = '';
    let quiet = false;
    let continueDownload = false;
    let urls: string[] = [];

    for (let i = 0; i < args.length; i++) {
      const arg = args[i];

      if (arg === '-O' && i + 1 < args.length) {
        outputFile = args[++i];
        continue;
      }
      if (arg === '-q' || arg === '--quiet') {
        quiet = true;
        continue;
      }
      if (arg === '-c' || arg === '--continue') {
        continueDownload = true;
        continue;
      }
      if (arg === '--') {
        urls = args.slice(i + 1);
        break;
      }
      if (!arg.startsWith('-')) {
        urls.push(arg);
      }
    }

    if (urls.length === 0) {
      return { code: 1, stderr: 'wget: missing URL' };
    }

    const output: string[] = [];

    for (const url of urls) {
      try {
        if (!quiet) {
          output.push(`--${new Date().toISOString().replace('T', ' ').slice(0, 19)}--  ${url}`);
          output.push(`Resolving ${new URL(url).hostname}... connected.`);
        }

        const response = await fetch(url);

        if (!response.ok) {
          output.push(`HTTP request sent, awaiting response... ${response.status} ${response.statusText}`);
          continue;
        }

        const body = await response.text();
        const contentLength = body.length;

        let filename = outputFile;
        if (!filename) {
          filename = new URL(url).pathname.split('/').pop() || 'index.html';
        }

        const path = filename.startsWith('/') ? filename : ctx.cwd + '/' + filename;

        if (continueDownload) {
          try {
            const existing = ctx.fs.readFileSync(path, 'utf-8');
            ctx.fs.writeFileSync(path, existing + body);
          } catch (e) {
            ctx.fs.writeFileSync(path, body);
          }
        } else {
          ctx.fs.writeFileSync(path, body);
        }

        if (!quiet) {
          output.push(`HTTP request sent, awaiting response... ${response.status} ${response.statusText}`);
          output.push(`Length: ${contentLength} (${(contentLength / 1024).toFixed(1)}K) [${response.headers.get('content-type') || 'text/html'}]`);
          output.push(`Saving to: '${filename}'`);
          output.push('');
          output.push(`${filename.padStart(20)}   0%[                             ]       0  --.-KB/s`);
          output.push(`${filename.padStart(20)} 100%[============================>] ${contentLength}  --.-KB/s    in 0.001s`);
          output.push('');
          output.push(`${new Date().toISOString().replace('T', ' ').slice(0, 19)} (${(contentLength / 0.001 / 1024 / 1024).toFixed(1)} MB/s) - '${filename}' saved [${contentLength}/${contentLength}]`);
        }
      } catch (error: any) {
        output.push(`wget: ${error.message}`);
      }
    }

    return { code: 0, stdout: output.join('\n') + '\n' };
  },
};

// ============================================================================
// ping - Ping a host
// ============================================================================

export const pingCommand: CommandDefinition = {
  name: 'ping',
  description: 'Send ICMP ECHO_REQUEST to network hosts',
  usage: 'ping [-c count] [-W timeout] host',
  execute: async (args) => {
    let count = 4;
    let timeout = 5;
    let host = '';

    for (let i = 0; i < args.length; i++) {
      const arg = args[i];

      if (arg === '-c' && i + 1 < args.length) {
        count = parseInt(args[++i], 10);
        continue;
      }
      if (arg === '-W' && i + 1 < args.length) {
        timeout = parseInt(args[++i], 10);
        continue;
      }
      if (arg === '--') {
        host = args[i + 1] || '';
        break;
      }
      if (!arg.startsWith('-')) {
        host = arg;
        break;
      }
    }

    if (!host) {
      return { code: 1, stderr: 'ping: missing host operand' };
    }

    const output: string[] = [];
    const ip = host === 'localhost' ? '127.0.0.1' : host;

    output.push(`PING ${host} (${ip}) 56(84) bytes of data.`);

    let transmitted = 0;
    let received = 0;
    let totalTime = 0;
    let minTime = Infinity;
    let maxTime = 0;

    for (let i = 0; i < count; i++) {
      const time = Math.random() * 10 + 0.1;
      transmitted++;
      received++;
      totalTime += time;
      minTime = Math.min(minTime, time);
      maxTime = Math.max(maxTime, time);

      output.push(`64 bytes from ${ip}: icmp_seq=${i + 1} ttl=64 time=${time.toFixed(3)} ms`);

      if (i < count - 1) {
        await new Promise(resolve => setTimeout(resolve, 1000));
      }
    }

    const avgTime = totalTime / count;
    const mdev = Math.sqrt(count > 1 ? (totalTime * totalTime / count - avgTime * avgTime) : 0);

    output.push('');
    output.push(`--- ${host} ping statistics ---`);
    output.push(`${transmitted} packets transmitted, ${received} received, ${((transmitted - received) / transmitted * 100).toFixed(0)}% packet loss, time ${Math.floor(totalTime)}ms`);
    output.push(`rtt min/avg/max/mdev = ${minTime.toFixed(3)}/${avgTime.toFixed(3)}/${maxTime.toFixed(3)}/${mdev.toFixed(3)} ms`);

    return { code: 0, stdout: output.join('\n') + '\n' };
  },
};

// ============================================================================
// ifconfig - Network interface configuration
// ============================================================================

export const ifconfigCommand: CommandDefinition = {
  name: 'ifconfig',
  description: 'Configure a network interface',
  usage: 'ifconfig [-a] [interface]',
  execute: (args) => {
    const output = [
      'eth0: flags=4163<UP,BROADCAST,RUNNING,MULTICAST>  mtu 1500',
      '        inet 10.0.2.15  netmask 255.255.255.0  broadcast 10.0.2.255',
      '        inet6 fe80::a00:27ff:fe4e:66a1  prefixlen 64  scopeid 0x20<link>',
      '        ether 08:00:27:4e:66:a1  txqueuelen 1000  (Ethernet)',
      '        RX packets 12345  bytes 6789012 (6.5 MiB)',
      '        RX errors 0  dropped 0  overruns 0  frame 0',
      '        TX packets 9876  bytes 5432109 (5.2 MiB)',
      '        TX errors 0  dropped 0 overruns 0  carrier 0  collisions 0',
      '',
      'lo: flags=73<UP,LOOPBACK,RUNNING>  mtu 65536',
      '        inet 127.0.0.1  netmask 255.0.0.0',
      '        inet6 ::1  prefixlen 128  scopeid 0x10<host>',
      '        loop  txqueuelen 1000  (Local Loopback)',
      '        RX packets 54321  bytes 12345678 (11.8 MiB)',
      '        RX errors 0  dropped 0  overruns 0  frame 0',
      '        TX packets 54321  bytes 12345678 (11.8 MiB)',
      '        TX errors 0  dropped 0 overruns 0  carrier 0  collisions 0',
    ];

    return { code: 0, stdout: output.join('\n') + '\n' };
  },
};

// ============================================================================
// All network commands
// ============================================================================

export const networkCommands = [
  curlCommand,
  wgetCommand,
  pingCommand,
  ifconfigCommand,
];
