/**
 * Package management commands
 */

import type { CommandDefinition, TerminalContext, CommandResult } from '../types';

// ============================================================================
// npm - Package manager
// ============================================================================

export const npmCommand: CommandDefinition = {
  name: 'npm',
  description: 'Node package manager',
  usage: 'npm <command> [args...]',
  execute: async (args, ctx) => {
    if (args.length === 0) {
      return {
        code: 0,
        stdout: `Usage: npm <command>

where <command> is one of:
  init        create a package.json file
  install     install a package
  list        list installed packages
  run         run a script
  test        test a package
  publish     publish a package
  config      manage npm configuration
  help        get help on npm

npm -v                     print npm version
npm <cmd> -h               quick help on <cmd>
npm help <term>            search for help on <term>
npm help npm               involved overview

Specify configs in the ini-formatted file:
    ~/.npmrc
or on the command line via: npm <command> --key value

npm@10.0.0 ${ctx.cwd}
`
      };
    }

    const command = args[0];
    const commandArgs = args.slice(1);

    switch (command) {
      case 'init':
        return await npmInit(ctx, commandArgs);
      case 'install':
      case 'i':
      case 'add':
        return await npmInstall(ctx, commandArgs);
      case 'uninstall':
      case 'remove':
      case 'rm':
      case 'r':
        return await npmUninstall(ctx, commandArgs);
      case 'list':
      case 'ls':
        return await npmList(ctx, commandArgs);
      case 'run':
      case 'run-script':
        return await npmRun(ctx, commandArgs);
      case 'test':
      case 't':
        return await npmTest(ctx, commandArgs);
      case 'start':
        return await npmStart(ctx, commandArgs);
      case 'version':
        return npmVersion(ctx, commandArgs);
      case 'config':
        return npmConfig(ctx, commandArgs);
      case 'help':
        return npmHelp(ctx, commandArgs);
      case '-v':
      case '--version':
        return { code: 0, stdout: '10.0.0\n' };
      default:
        return { code: 1, stderr: `npm ERR! Unknown command: "${command}"\nnpm ERR! Run "npm help" for usage.\n` };
    }
  },
};

// ============================================================================
// npm init
// ============================================================================

async function npmInit(ctx: TerminalContext, args: string[]): Promise<CommandResult> {
  const packageJsonPath = ctx.cwd + '/package.json';

  try {
    ctx.fs.statSync(packageJsonPath);
    return { code: 1, stderr: 'npm ERR! package.json already exists\n' };
  } catch (e) {
    // File doesn't exist, create it
  }

  const packageJson = {
    name: ctx.cwd.split('/').pop() || 'my-project',
    version: '1.0.0',
    description: '',
    main: 'index.js',
    scripts: {
      test: 'echo "Error: no test specified" && exit 1',
    },
    keywords: [],
    author: ctx.user,
    license: 'ISC',
  };

  if (args.includes('-y') || args.includes('--yes')) {
    ctx.fs.writeFileSync(packageJsonPath, JSON.stringify(packageJson, null, 2) + '\n');
    return { code: 0, stdout: 'Wrote to ' + packageJsonPath + '\n\n' + JSON.stringify(packageJson, null, 2) + '\n' };
  }

  // Interactive mode not supported in browser
  ctx.fs.writeFileSync(packageJsonPath, JSON.stringify(packageJson, null, 2) + '\n');
  return { code: 0, stdout: 'Wrote to ' + packageJsonPath + '\n\n' + JSON.stringify(packageJson, null, 2) + '\n' };
}

// ============================================================================
// npm install
// ============================================================================

async function npmInstall(ctx: TerminalContext, args: string[]): Promise<CommandResult> {
  const output: string[] = [];
  const nodeModulesPath = ctx.cwd + '/node_modules';

  // Ensure node_modules exists
  try {
    ctx.fs.statSync(nodeModulesPath);
  } catch (e) {
    ctx.fs.mkdirSync(nodeModulesPath, { recursive: true });
  }

  if (args.length === 0) {
    // Install from package.json
    const packageJsonPath = ctx.cwd + '/package.json';
    try {
      const content = ctx.fs.readFileSync(packageJsonPath, 'utf-8');
      const packageJson = JSON.parse(content);
      const deps = { ...packageJson.dependencies, ...packageJson.devDependencies };

      output.push(`added ${Object.keys(deps).length} packages in 1s`);

      // Create mock installed packages
      for (const [name, version] of Object.entries(deps)) {
        const pkgPath = nodeModulesPath + '/' + name;
        try {
          ctx.fs.statSync(pkgPath);
        } catch (e) {
          ctx.fs.mkdirSync(pkgPath, { recursive: true });
          ctx.fs.writeFileSync(pkgPath + '/package.json', JSON.stringify({
            name,
            version: (version as string).replace(/[^0-9.]/g, '') || '1.0.0',
            main: 'index.js',
          }, null, 2));
          ctx.fs.writeFileSync(pkgPath + '/index.js', `// ${name}\nmodule.exports = {};\n`);
        }
      }
    } catch (e) {
      return { code: 1, stderr: 'npm ERR! no package.json found\n' };
    }
  } else {
    // Install specific packages
    for (const arg of args) {
      if (arg.startsWith('-')) continue;

      let name = arg;
      let version = 'latest';

      if (arg.includes('@') && !arg.startsWith('@')) {
        const parts = arg.split('@');
        name = parts[0];
        version = parts[1];
      } else if (arg.includes('@', 1)) {
        const lastAt = arg.lastIndexOf('@');
        name = arg.slice(0, lastAt);
        version = arg.slice(lastAt + 1);
      }

      const pkgPath = nodeModulesPath + '/' + name;
      try {
        ctx.fs.statSync(pkgPath);
        output.push(`up to date in 0.1s`);
      } catch (e) {
        ctx.fs.mkdirSync(pkgPath, { recursive: true });
        ctx.fs.writeFileSync(pkgPath + '/package.json', JSON.stringify({
          name,
          version: version === 'latest' ? '1.0.0' : version.replace(/[^0-9.]/g, ''),
          main: 'index.js',
        }, null, 2));
        ctx.fs.writeFileSync(pkgPath + '/index.js', `// ${name}\nmodule.exports = {};\n`);

        // Update package.json
        try {
          const packageJsonPath = ctx.cwd + '/package.json';
          const content = ctx.fs.readFileSync(packageJsonPath, 'utf-8');
          const packageJson = JSON.parse(content);
          if (!packageJson.dependencies) packageJson.dependencies = {};
          packageJson.dependencies[name] = version === 'latest' ? '^1.0.0' : version;
          ctx.fs.writeFileSync(packageJsonPath, JSON.stringify(packageJson, null, 2) + '\n');
        } catch (e) {}

        output.push(`added ${name} in 0.5s`);
      }
    }

    output.unshift(`added ${args.filter(a => !a.startsWith('-')).length} packages in 1s`);
  }

  output.push('');
  return { code: 0, stdout: output.join('\n') + '\n' };
}

// ============================================================================
// npm uninstall
// ============================================================================

async function npmUninstall(ctx: TerminalContext, args: string[]): Promise<CommandResult> {
  const output: string[] = [];
  const nodeModulesPath = ctx.cwd + '/node_modules';

  for (const arg of args) {
    if (arg.startsWith('-')) continue;

    const pkgPath = nodeModulesPath + '/' + arg;
    try {
      // Remove package directory
      removeDirectory(ctx, pkgPath);

      // Update package.json
      try {
        const packageJsonPath = ctx.cwd + '/package.json';
        const content = ctx.fs.readFileSync(packageJsonPath, 'utf-8');
        const packageJson = JSON.parse(content);
        if (packageJson.dependencies) {
          delete packageJson.dependencies[arg];
        }
        if (packageJson.devDependencies) {
          delete packageJson.devDependencies[arg];
        }
        ctx.fs.writeFileSync(packageJsonPath, JSON.stringify(packageJson, null, 2) + '\n');
      } catch (e) {}

      output.push(`removed ${arg}`);
    } catch (e) {
      output.push(`npm ERR! Package "${arg}" is not installed`);
    }
  }

  return { code: 0, stdout: output.join('\n') + '\n' };
}

// ============================================================================
// npm list
// ============================================================================

async function npmList(ctx: TerminalContext, args: string[]): Promise<CommandResult> {
  const nodeModulesPath = ctx.cwd + '/node_modules';
  const output: string[] = [];
  const depth = args.includes('-g') ? 0 : (args.includes('--depth=0') ? 0 : Infinity);

  let packageName = ctx.cwd.split('/').pop() || 'my-project';
  let packageVersion = '1.0.0';

  try {
    const content = ctx.fs.readFileSync(ctx.cwd + '/package.json', 'utf-8');
    const packageJson = JSON.parse(content);
    packageName = packageJson.name || packageName;
    packageVersion = packageJson.version || packageVersion;
  } catch (e) {}

  output.push(`${packageName}@${packageVersion} ${ctx.cwd}`);
  output.push('(empty)');

  try {
    const items = ctx.fs.readdirSync(nodeModulesPath);
    const packages: string[] = [];

    for (const item of items) {
      if (item.startsWith('.')) continue;

      const pkgPath = nodeModulesPath + '/' + item;
      try {
        const stat = ctx.fs.statSync(pkgPath);
        if (stat.isDirectory()) {
          try {
            const pkgContent = ctx.fs.readFileSync(pkgPath + '/package.json', 'utf-8');
            const pkg = JSON.parse(pkgContent);
            packages.push(`${pkg.name}@${pkg.version}`);
          } catch (e) {
            packages.push(item);
          }
        }
      } catch (e) {}
    }

    if (packages.length > 0) {
      output[1] = packages.join('\n├── ');
      output[1] = output[1].replace(/├── ([^]+$)/, '└── $1');
    }
  } catch (e) {}

  return { code: 0, stdout: output.join('\n') + '\n' };
}

// ============================================================================
// npm run
// ============================================================================

async function npmRun(ctx: TerminalContext, args: string[]): Promise<CommandResult> {
  if (args.length === 0) {
    // List available scripts
    try {
      const content = ctx.fs.readFileSync(ctx.cwd + '/package.json', 'utf-8');
      const packageJson = JSON.parse(content);

      if (!packageJson.scripts || Object.keys(packageJson.scripts).length === 0) {
        return { code: 0, stdout: '' };
      }

      const output = Object.entries(packageJson.scripts)
        .map(([name, script]) => `  ${name}\n    ${script}`)
        .join('\n');

      return { code: 0, stdout: `Scripts available in ${packageJson.name || 'project'} via \`npm run <script>\`:\n\n${output}\n` };
    } catch (e) {
      return { code: 1, stderr: 'npm ERR! no package.json found\n' };
    }
  }

  const scriptName = args[0];

  try {
    const content = ctx.fs.readFileSync(ctx.cwd + '/package.json', 'utf-8');
    const packageJson = JSON.parse(content);

    if (!packageJson.scripts || !packageJson.scripts[scriptName]) {
      return { code: 1, stderr: `npm ERR! Missing script: "${scriptName}"\nnpm ERR! \nnpm ERR! Did you mean one of these?\nnpm ERR!     test\n` };
    }

    const script = packageJson.scripts[scriptName];
    return { code: 0, stdout: `> ${packageJson.name || 'project'}@${packageJson.version || '1.0.0'} ${scriptName}\n> ${script}\n\n[Script execution not supported in browser terminal]\n` };
  } catch (e) {
    return { code: 1, stderr: 'npm ERR! no package.json found\n' };
  }
}

// ============================================================================
// npm test
// ============================================================================

async function npmTest(ctx: TerminalContext, args: string[]): Promise<CommandResult> {
  return npmRun(ctx, ['test', ...args]);
}

// ============================================================================
// npm start
// ============================================================================

async function npmStart(ctx: TerminalContext, args: string[]): Promise<CommandResult> {
  return npmRun(ctx, ['start', ...args]);
}

// ============================================================================
// npm version
// ============================================================================

function npmVersion(ctx: TerminalContext, args: string[]): CommandResult {
  try {
    const content = ctx.fs.readFileSync(ctx.cwd + '/package.json', 'utf-8');
    const packageJson = JSON.parse(content);

    if (args.length === 0) {
      const output = Object.entries({
        npm: '10.0.0',
        node: '20.0.0',
        ...Object.fromEntries(
          Object.entries(packageJson).filter(([k]) => k === 'name' || k === 'version')
        ),
      }).map(([k, v]) => `${k}: '${v}'`).join('\n');

      return { code: 0, stdout: output + '\n' };
    }

    const newVersion = args[0];
    packageJson.version = newVersion;
    ctx.fs.writeFileSync(ctx.cwd + '/package.json', JSON.stringify(packageJson, null, 2) + '\n');

    return { code: 0, stdout: `v${newVersion}\n` };
  } catch (e) {
    return { code: 1, stderr: 'npm ERR! no package.json found\n' };
  }
}

// ============================================================================
// npm config
// ============================================================================

function npmConfig(ctx: TerminalContext, args: string[]): CommandResult {
  if (args.length === 0 || args[0] === 'list') {
    const output = [
      '; "builtin" config from /usr/local/lib/node_modules/npm/npmrc',
      '',
      'prefix = "/usr/local"',
      '',
      '; node bin location = /usr/local/bin/node',
      '; node version = v20.0.0',
      '; npm prefix = /usr/local',
    ];
    return { code: 0, stdout: output.join('\n') + '\n' };
  }

  if (args[0] === 'get' && args[1]) {
    return { code: 0, stdout: '\n' };
  }

  if (args[0] === 'set' && args[1] && args[2]) {
    return { code: 0 };
  }

  return { code: 0 };
}

// ============================================================================
// npm help
// ============================================================================

function npmHelp(ctx: TerminalContext, args: string[]): CommandResult {
  if (args.length === 0) {
    return {
      code: 0,
      stdout: `Usage: npm <command>

npm install        install all the dependencies in a project
npm install <pkg>  install a specific package
npm uninstall <pkg> remove a specific package
npm list           list installed packages
npm init           create a package.json file
npm run <script>   run a script from package.json
npm test           run the test script
npm publish        publish a package to the registry
npm config         manage npm configuration
npm version        bump the version of a package

npm <cmd> -h       quick help on <cmd>
npm help <term>    search for help on <term>
`
    };
  }

  const topic = args[0];
  return {
    code: 0,
    stdout: `npm help: help topic "${topic}" not found

Did you mean one of these?
    install
    uninstall
    list
    init
    run
    test
`
  };
}

// ============================================================================
// node - Node.js runtime
// ============================================================================

export const nodeCommand: CommandDefinition = {
  name: 'node',
  description: 'Node.js runtime',
  usage: 'node [options] [script.js]',
  execute: async (args, ctx) => {
    if (args.length === 0) {
      return {
        code: 0,
        stdout: `Welcome to Node.js v20.0.0.
Type ".help" for more information.
>
`
      };
    }

    const script = args[0];

    if (script === '-v' || script === '--version') {
      return { code: 0, stdout: 'v20.0.0\n' };
    }

    if (script === '-e' || script === '--eval') {
      const code = args[1];
      if (!code) return { code: 1, stderr: 'node: missing code argument\n' };

      try {
        const result = eval(code);
        return { code: 0, stdout: String(result) + '\n' };
      } catch (e: any) {
        return { code: 1, stderr: e.message + '\n' };
      }
    }

    const path = script.startsWith('/') ? script : ctx.cwd + '/' + script;

    try {
      const content = ctx.fs.readFileSync(path, 'utf-8');
      try {
        const result = eval(content);
        return { code: 0, stdout: result !== undefined ? String(result) + '\n' : '' };
      } catch (e: any) {
        return { code: 1, stderr: e.stack || e.message + '\n' };
      }
    } catch (e) {
      return { code: 1, stderr: `node:internal/modules/cjs/loader:1080\n  throw err;\n  ^\n\nError: Cannot find module '${script}'\n` };
    }
  },
};

// ============================================================================
// All package commands
// ============================================================================

export const packageCommands = [
  npmCommand,
  nodeCommand,
];

// ============================================================================
// Helper functions
// ============================================================================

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
