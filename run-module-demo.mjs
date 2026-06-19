#!/usr/bin/env node

/**
 * Demo script for the Module Loader.
 *
 * This script demonstrates loading CommonJS modules from the virtual filesystem.
 */
import BrowserFS from 'browserfs';
import { dirname, join } from 'path';
import { fileURLToPath } from 'url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const rootDir = join(__dirname, '..');

console.log('📦 Module Loader Demo\n');

// 1. Initialize BrowserFS
console.log('1. Initializing BrowserFS...');
const bfs = await new Promise((resolve, reject) => {
  BrowserFS.configure({ fs: 'InMemory' }, (err) => {
    if (err) reject(new Error('BrowserFS init failed: ' + err.message));
    else resolve(BrowserFS.BFSRequire('fs'));
  });
});
console.log('   ✅ BrowserFS initialized\n');

// 2. Path utilities (inline for Node.js compatibility)
const pathUtils = {
  isAbsolute: (p) => p.startsWith('/'),
  isRelative: (p) => p.startsWith('./') || p.startsWith('../'),
  dirname: (p) => {
    const lastSlash = p.lastIndexOf('/');
    if (lastSlash === -1) return '.';
    return p.slice(0, lastSlash) || '/';
  },
  basename: (p, ext) => {
    const base = p.slice(p.lastIndexOf('/') + 1);
    if (ext && base.endsWith(ext)) return base.slice(0, -ext.length);
    return base;
  },
  extname: (p) => {
    const base = pathUtils.basename(p);
    const dotIndex = base.lastIndexOf('.');
    if (dotIndex === -1 || dotIndex === 0) return '';
    return base.slice(dotIndex);
  },
  join: (...parts) => {
    const filtered = parts.filter(Boolean);
    if (filtered.length === 0) return '.';
    const joined = filtered.join('/');
    return pathUtils.normalize(joined);
  },
  resolve: (...paths) => {
    let resolved = '';
    for (let i = paths.length - 1; i >= 0; i--) {
      const path = paths[i];
      if (path === '') continue;
      if (path.startsWith('/')) {
        resolved = path + (resolved ? '/' + resolved : '');
        break;
      } else {
        resolved = path + (resolved ? '/' + resolved : '');
      }
    }
    return pathUtils.normalize(resolved || '/');
  },
  normalize: (p) => {
    if (p === '') return '.';
    const isAbs = p.startsWith('/');
    const parts = p.split('/').filter(Boolean);
    const resolved = [];
    for (const part of parts) {
      if (part === '.') continue;
      if (part === '..') {
        if (resolved.length > 0 && resolved[resolved.length - 1] !== '..') {
          resolved.pop();
        } else if (!isAbs) {
          resolved.push('..');
        }
      } else {
        resolved.push(part);
      }
    }
    const normalized = resolved.join('/');
    return isAbs ? '/' + normalized : normalized || '.';
  },
};

// 3. Simple Module Loader implementation
const EXTENSIONS = ['.js', '.json', '.node'];

class SimpleModuleLoader {
  constructor(fs, basePath = '/') {
    this.fs = fs;
    this.basePath = basePath;
    this.cache = new Map();
    this.loading = new Set();
    this.builtins = new Map();

    // Register built-in modules
    this.builtins.set('path', {
      join: (...args) => pathUtils.join(...args),
      resolve: (...args) => pathUtils.resolve(...args),
      dirname: (p) => pathUtils.dirname(p),
      basename: (p, ext) => pathUtils.basename(p, ext),
      extname: (p) => pathUtils.extname(p),
      isAbsolute: (p) => pathUtils.isAbsolute(p),
      normalize: (p) => pathUtils.normalize(p),
      sep: '/',
      delimiter: ':',
    });

    this.builtins.set('os', {
      platform: () => 'browser',
      arch: () => 'javascript',
      type: () => 'BrowserFS',
      tmpdir: () => '/tmp',
      homedir: () => '/home',
      EOL: '\n',
    });
  }

  require(request) {
    // Handle built-in modules
    const builtinName = request.replace(/^node:/, '');
    if (this.builtins.has(builtinName)) {
      return this.builtins.get(builtinName);
    }

    // Resolve the module filename
    const filename = this.resolve(request, null);

    // Load and return the module
    return this.loadModule(filename);
  }

  resolve(request, parent) {
    // Handle absolute paths
    if (pathUtils.isAbsolute(request)) {
      return this.resolveFileOrDirectory(request);
    }

    // Handle relative paths
    if (pathUtils.isRelative(request)) {
      const fromDir = parent ? pathUtils.dirname(parent) : this.basePath;
      const resolvedPath = pathUtils.resolve(fromDir, request);
      return this.resolveFileOrDirectory(resolvedPath);
    }

    // Handle node_modules
    return this.resolveNodeModule(request, parent ? pathUtils.dirname(parent) : this.basePath);
  }

  resolveFileOrDirectory(path) {
    // Try as exact file
    if (this.isFile(path)) return path;

    // Try with extensions
    for (const ext of EXTENSIONS) {
      const filePath = path + ext;
      if (this.isFile(filePath)) return filePath;
    }

    // Try as directory
    if (this.isDirectory(path)) {
      return this.resolveDirectory(path);
    }

    throw new Error(`Cannot find module '${path}'`);
  }

  resolveDirectory(dirPath) {
    // Try package.json main field
    try {
      const pkgPath = pathUtils.join(dirPath, 'package.json');
      if (this.isFile(pkgPath)) {
        const pkg = JSON.parse(this.fs.readFileSync(pkgPath, 'utf-8'));
        if (pkg.main) {
          const mainPath = pathUtils.join(dirPath, pkg.main);
          try {
            return this.resolveFileOrDirectory(mainPath);
          } catch {
            // Fall through to index.js
          }
        }
      }
    } catch {
      // Ignore errors
    }

    // Try index.js
    const indexPath = pathUtils.join(dirPath, 'index.js');
    if (this.isFile(indexPath)) return indexPath;

    // Try with extensions
    for (const ext of EXTENSIONS) {
      const indexPath = pathUtils.join(dirPath, 'index' + ext);
      if (this.isFile(indexPath)) return indexPath;
    }

    throw new Error(`Cannot find module in directory '${dirPath}'`);
  }

  resolveNodeModule(name, fromDir) {
    // Parse scoped package name
    let scope = null;
    let packageName = name;
    if (name.startsWith('@')) {
      const slashIndex = name.indexOf('/');
      if (slashIndex !== -1) {
        scope = name.slice(0, slashIndex);
        packageName = name.slice(slashIndex + 1);
      }
    }

    // Search node_modules directories
    let currentDir = fromDir;
    while (currentDir !== '/' && currentDir !== '') {
      const nodeModulesDir = pathUtils.join(currentDir, 'node_modules');

      if (this.isDirectory(nodeModulesDir)) {
        const modulePath = scope
          ? pathUtils.join(nodeModulesDir, scope, packageName)
          : pathUtils.join(nodeModulesDir, packageName);

        try {
          return this.resolveFileOrDirectory(modulePath);
        } catch {
          // Continue searching
        }
      }

      // Move up one directory
      const parentDir = pathUtils.dirname(currentDir);
      if (parentDir === currentDir) break;
      currentDir = parentDir;
    }

    throw new Error(`Cannot find module '${name}'`);
  }

  loadModule(filename) {
    // Check cache first
    if (this.cache.has(filename)) {
      return this.cache.get(filename).exports;
    }

    // Check for circular dependencies
    if (this.loading.has(filename)) {
      return this.getPartialExports(filename);
    }

    // Mark as loading
    this.loading.add(filename);

    try {
      // Read the file
      const source = this.fs.readFileSync(filename, 'utf-8');

      // Create module object
      const module = {
        id: filename,
        filename,
        dirname: pathUtils.dirname(filename),
        exports: {},
        loaded: false,
        children: [],
      };

      // Create require function for this module
      const require = (request) => {
        // Handle built-in modules
        const builtinName = request.replace(/^node:/, '');
        if (this.builtins.has(builtinName)) {
          return this.builtins.get(builtinName);
        }

        // Resolve relative to this module
        const childFilename = this.resolve(request, module.filename);

        // Load the module
        const childExports = this.loadModule(childFilename);

        // Track child module
        const childModule = this.cache.get(childFilename);
        if (childModule && !module.children.includes(childModule)) {
          module.children.push(childModule);
        }

        return childExports;
      };

      // Add require.resolve
      require.resolve = (request) => this.resolve(request, module.filename);

      // Add require.cache
      require.cache = Object.fromEntries(this.cache);

      // Handle JSON files specially
      if (filename.endsWith('.json')) {
        module.exports = JSON.parse(source);
        module.loaded = true;
        this.cache.set(filename, module);
        this.loading.delete(filename);
        return module.exports;
      }

      // Wrap and execute JavaScript
      const wrapped = `(function(exports, require, module, __filename, __dirname) { ${source} });`;
      const compiled = eval(wrapped);

      // Execute the module
      compiled.call(
        module.exports,
        module.exports,
        require,
        module,
        module.filename,
        module.dirname
      );

      // Mark as loaded
      module.loaded = true;

      // Cache the module
      this.cache.set(filename, module);

      // Remove from loading set
      this.loading.delete(filename);

      return module.exports;
    } catch (error) {
      // Remove from loading set on error
      this.loading.delete(filename);
      throw error;
    }
  }

  getPartialExports(filename) {
    if (this.cache.has(filename)) {
      return this.cache.get(filename).exports;
    }

    // Create a temporary module with empty exports
    const tempModule = {
      id: filename,
      filename,
      dirname: pathUtils.dirname(filename),
      exports: {},
      loaded: false,
      children: [],
    };
    this.cache.set(filename, tempModule);
    return tempModule.exports;
  }

  isFile(path) {
    try {
      const stat = this.fs.statSync(path);
      return stat.isFile();
    } catch {
      return false;
    }
  }

  isDirectory(path) {
    try {
      const stat = this.fs.statSync(path);
      return stat.isDirectory();
    } catch {
      return false;
    }
  }

  getCacheStats() {
    return {
      size: this.cache.size,
      modules: Array.from(this.cache.keys()),
    };
  }
}

// 4. Set up test modules in the virtual filesystem
console.log('2. Creating test modules in virtual filesystem...');

// Create directory structure
bfs.mkdirSync('/modules', { recursive: true });
bfs.mkdirSync('/modules/node_modules', { recursive: true });
bfs.mkdirSync('/modules/node_modules/lodash', { recursive: true });

// Module: math.js
bfs.writeFileSync('/modules/math.js', `
const PI = 3.14159;

function add(a, b) {
  return a + b;
}

function multiply(a, b) {
  return a * b;
}

function circleArea(radius) {
  return PI * radius * radius;
}

module.exports = {
  PI,
  add,
  multiply,
  circleArea,
};
`);

// Module: utils.js
bfs.writeFileSync('/modules/utils.js', `
const os = require('os');
const path = require('path');

function getPlatform() {
  return os.platform();
}

function getTempDir() {
  return os.tmpdir();
}

function joinPaths(...args) {
  return path.join(...args);
}

module.exports = {
  getPlatform,
  getTempDir,
  joinPaths,
};
`);

// Module: app.js (depends on math and utils)
bfs.writeFileSync('/modules/app.js', `
const math = require('./math');
const utils = require('./utils');

const radius = 5;
const area = math.circleArea(radius);

console.log('Platform:', utils.getPlatform());
console.log('Temp dir:', utils.getTempDir());
console.log('PI:', math.PI);
console.log('Circle area (r=5):', area);
console.log('2 + 3 =', math.add(2, 3));
console.log('4 * 5 =', math.multiply(4, 5));

module.exports = {
  area,
  description: 'A simple app using math and utils modules',
};
`);

// Module: config.json
bfs.writeFileSync('/modules/config.json', JSON.stringify({
  name: 'demo-app',
  version: '1.0.0',
  debug: true,
}, null, 2));

// Module: lodash/index.js (simulated)
bfs.writeFileSync('/modules/node_modules/lodash/index.js', `
function map(arr, fn) {
  return arr.map(fn);
}

function filter(arr, fn) {
  return arr.filter(fn);
}

function reduce(arr, fn, initial) {
  return arr.reduce(fn, initial);
}

function flatten(arr) {
  return arr.flat();
}

function uniq(arr) {
  return [...new Set(arr)];
}

module.exports = {
  map,
  filter,
  reduce,
  flatten,
  uniq,
};
`);

// Module: lodash/package.json
bfs.writeFileSync('/modules/node_modules/lodash/package.json', JSON.stringify({
  name: 'lodash',
  version: '4.17.21',
  main: 'index.js',
}));

// Module: data.js (uses lodash)
bfs.writeFileSync('/modules/data.js', `
const _ = require('lodash');

const numbers = [1, 2, 2, 3, 3, 3, 4, 4, 4, 4];

const doubled = _.map(numbers, n => n * 2);
const evens = _.filter(numbers, n => n % 2 === 0);
const sum = _.reduce(numbers, (acc, n) => acc + n, 0);
const unique = _.uniq(numbers);
const flattened = _.flatten([[1, 2], [3, 4], [5]]);

module.exports = {
  doubled,
  evens,
  sum,
  unique,
  flattened,
};
`);

// Module: circular-a.js (circular dependency test)
bfs.writeFileSync('/modules/circular-a.js', `
const b = require('./circular-b');

console.log('Loading circular-a, b.loaded:', b.loaded);

module.exports = {
  name: 'a',
  loaded: true,
  getB: () => b,
};
`);

// Module: circular-b.js (circular dependency test)
bfs.writeFileSync('/modules/circular-b.js', `
const a = require('./circular-a');

console.log('Loading circular-b, a.loaded:', a.loaded);

module.exports = {
  name: 'b',
  loaded: true,
  getA: () => a,
};
`);

console.log('   ✅ Test modules created\n');

// 5. Initialize ModuleLoader
console.log('3. Initializing ModuleLoader...');
const loader = new SimpleModuleLoader(bfs, '/modules');
console.log('   ✅ ModuleLoader initialized\n');

// 6. Load and test modules
console.log('4. Loading modules...\n');

// Test 1: Simple module
console.log('--- Test 1: Simple module (math.js) ---');
try {
  const math = loader.require('./math');
  console.log('   ✅ math.js loaded successfully');
  console.log('   PI:', math.PI);
  console.log('   add(2, 3):', math.add(2, 3));
  console.log('   circleArea(5):', math.circleArea(5));
} catch (error) {
  console.error('   ❌ Failed:', error.message);
}
console.log();

// Test 2: Module with built-in dependencies
console.log('--- Test 2: Module with built-ins (utils.js) ---');
try {
  const utils = loader.require('./utils');
  console.log('   ✅ utils.js loaded successfully');
  console.log('   platform:', utils.getPlatform());
  console.log('   tempDir:', utils.getTempDir());
  console.log('   joinPaths:', utils.joinPaths('/home', 'user'));
} catch (error) {
  console.error('   ❌ Failed:', error.message);
}
console.log();

// Test 3: Module with local dependencies
console.log('--- Test 3: Module with dependencies (app.js) ---');
try {
  const app = loader.require('./app');
  console.log('   ✅ app.js loaded successfully');
  console.log('   area:', app.area);
  console.log('   description:', app.description);
} catch (error) {
  console.error('   ❌ Failed:', error.message);
}
console.log();

// Test 4: JSON module
console.log('--- Test 4: JSON module (config.json) ---');
try {
  const config = loader.require('./config.json');
  console.log('   ✅ config.json loaded successfully');
  console.log('   name:', config.name);
  console.log('   version:', config.version);
  console.log('   debug:', config.debug);
} catch (error) {
  console.error('   ❌ Failed:', error.message);
}
console.log();

// Test 5: Node module
console.log('--- Test 5: Node module (lodash) ---');
try {
  const _ = loader.require('lodash');
  console.log('   ✅ lodash loaded successfully');
  console.log('   map([1,2,3], n => n*2):', _.map([1, 2, 3], n => n * 2));
  console.log('   uniq([1,1,2,2,3]):', _.uniq([1, 1, 2, 2, 3]));
} catch (error) {
  console.error('   ❌ Failed:', error.message);
}
console.log();

// Test 6: Module using node module
console.log('--- Test 6: Module using node module (data.js) ---');
try {
  const data = loader.require('./data');
  console.log('   ✅ data.js loaded successfully');
  console.log('   doubled:', data.doubled);
  console.log('   evens:', data.evens);
  console.log('   sum:', data.sum);
  console.log('   unique:', data.unique);
  console.log('   flattened:', data.flattened);
} catch (error) {
  console.error('   ❌ Failed:', error.message);
}
console.log();

// Test 7: Circular dependencies
console.log('--- Test 7: Circular dependencies ---');
try {
  const a = loader.require('./circular-a');
  console.log('   ✅ circular-a loaded successfully');
  console.log('   a.name:', a.name);
  console.log('   a.loaded:', a.loaded);
  console.log('   a.getB().name:', a.getB().name);
} catch (error) {
  console.error('   ❌ Failed:', error.message);
}
console.log();

// 7. Cache statistics
console.log('5. Cache Statistics:');
const stats = loader.getCacheStats();
console.log(`   Cached modules: ${stats.size}`);
console.log(`   Modules: ${stats.modules.join(', ')}`);
console.log();

console.log('✨ Module Loader Demo Complete!');
