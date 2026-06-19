#!/usr/bin/env node

/**
 * Test script for the browser-side package manager
 *
 * Tests npm registry client, tar extraction, dependency resolution,
 * and package installation with mock data.
 */

import { ungzip } from 'pako';
import { satisfies, maxSatisfying, valid, coerce } from 'semver';

// ============================================================================
// Mock Data
// ============================================================================

const MOCK_PACKAGES = {
  'lodash': {
    name: 'lodash',
    description: 'Lodash modular utilities.',
    'dist-tags': { latest: '4.17.21' },
    versions: {
      '4.17.21': {
        name: 'lodash', version: '4.17.21', description: 'Lodash modular utilities.',
        main: 'lodash.js', dependencies: {},
        dist: { tarball: 'https://registry.npmjs.org/lodash/-/lodash-4.17.21.tgz', shasum: 'abc' },
      },
      '4.17.20': {
        name: 'lodash', version: '4.17.20', description: 'Lodash modular utilities.',
        main: 'lodash.js', dependencies: {},
        dist: { tarball: 'https://registry.npmjs.org/lodash/-/lodash-4.17.20.tgz', shasum: 'def' },
      },
    },
  },
  'express': {
    name: 'express',
    description: 'Fast, unopinionated, minimalist web framework',
    'dist-tags': { latest: '4.18.2' },
    versions: {
      '4.18.2': {
        name: 'express', version: '4.18.2', description: 'Web framework',
        main: 'index.js',
        dependencies: { 'debug': '4.3.4', 'ms': '2.1.2' },
        dist: { tarball: 'https://registry.npmjs.org/express/-/express-4.18.2.tgz', shasum: 'xyz' },
      },
    },
  },
  'debug': {
    name: 'debug',
    description: 'Lightweight debugging utility',
    'dist-tags': { latest: '4.3.4' },
    versions: {
      '4.3.4': {
        name: 'debug', version: '4.3.4', description: 'Debug utility',
        main: 'src/index.js', dependencies: { 'ms': '2.1.2' },
        dist: { tarball: 'https://registry.npmjs.org/debug/-/debug-4.3.4.tgz', shasum: 'ghi' },
      },
    },
  },
  'ms': {
    name: 'ms',
    description: 'Tiny millisecond conversion utility',
    'dist-tags': { latest: '2.1.2' },
    versions: {
      '2.1.2': {
        name: 'ms', version: '2.1.2', description: 'Millisecond utility',
        main: 'index.js', dependencies: {},
        dist: { tarball: 'https://registry.npmjs.org/ms/-/ms-2.1.2.tgz', shasum: 'jkl' },
      },
    },
  },
};

// ============================================================================
// Mock Virtual Filesystem
// ============================================================================

class MockFileSystem {
  constructor() {
    this.files = new Map();
    this.directories = new Set(['/']);
  }

  readFileSync(path, encoding) {
    if (!this.files.has(path)) throw new Error(`ENOENT: ${path}`);
    return this.files.get(path);
  }

  writeFileSync(path, content) {
    const parts = path.split('/');
    let current = '';
    for (let i = 0; i < parts.length - 1; i++) {
      if (parts[i]) { current += '/' + parts[i]; this.directories.add(current); }
    }
    this.files.set(path, content);
  }

  mkdirSync(path) {
    const parts = path.split('/');
    let current = '';
    for (const part of parts) {
      if (part) { current += '/' + part; this.directories.add(current); }
    }
  }

  existsSync(path) {
    return this.files.has(path) || this.directories.has(path);
  }

  getAllFiles() { return Array.from(this.files.keys()); }
}

// ============================================================================
// Registry Client (Mock)
// ============================================================================

class MockNpmRegistry {
  constructor(packages = MOCK_PACKAGES) {
    this.packages = packages;
  }

  async getPackage(name) {
    if (!this.packages[name]) throw new Error(`Package not found: ${name}`);
    return this.packages[name];
  }

  async getVersion(name, version) {
    const pkg = await this.getPackage(name);
    const resolved = pkg['dist-tags'][version] || version;
    const v = pkg.versions[resolved];
    if (!v) throw new Error(`Version ${version} not found for ${name}`);
    return v;
  }

  async getVersions(name) {
    return Object.keys((await this.getPackage(name)).versions);
  }

  getTarballUrl(name, version) {
    const scoped = name.startsWith('@') ? name.split('/')[1] : name;
    const encodedName = name.replace('/', '%2F');
    return `https://registry.npmjs.org/${encodedName}/-/${scoped}-${version}.tgz`;
  }
}

// ============================================================================
// Dependency Resolver (Mock)
// ============================================================================

class MockDependencyResolver {
  constructor(registry) {
    this.registry = registry;
    this.resolved = new Map();
    this.resolving = new Set();
  }

  async resolve(name, range) {
    const key = `${name}@${range}`;

    // Check if already resolved
    const existing = this.findResolved(name, range);
    if (existing) return existing;

    // Check for circular dependencies
    if (this.resolving.has(key)) {
      return { name, version: range, dependencies: {}, dist: { tarball: '', shasum: '' } };
    }

    this.resolving.add(key);

    try {
      const metadata = await this.registry.getPackage(name);
      const versions = Object.keys(metadata.versions);

      // Find best version
      let version;
      if (metadata['dist-tags'][range]) {
        version = metadata['dist-tags'][range];
      } else if (valid(range)) {
        version = range;
      } else {
        version = maxSatisfying(versions, range);
      }

      if (!version) throw new Error(`No version of ${name} satisfies ${range}`);

      const vm = metadata.versions[version];
      if (!vm) throw new Error(`Version ${version} not found for ${name}`);

      const resolved = {
        name, version,
        dependencies: vm.dependencies || {},
        dist: vm.dist,
        main: vm.main,
      };

      this.resolved.set(`${name}@${version}`, resolved);

      // Resolve dependencies recursively
      const resolvedDeps = {};
      for (const [depName, depRange] of Object.entries(resolved.dependencies)) {
        const dep = await this.resolve(depName, depRange);
        resolvedDeps[depName] = dep.version;
      }
      resolved.dependencies = resolvedDeps;

      return resolved;
    } finally {
      this.resolving.delete(key);
    }
  }

  findResolved(name, range) {
    for (const [key, pkg] of this.resolved) {
      if (key.startsWith(`${name}@`) && satisfies(pkg.version, range)) {
        return pkg;
      }
    }
    return null;
  }

  getResolved() { return new Map(this.resolved); }
}

// ============================================================================
// Package Installer (Mock)
// ============================================================================

class MockPackageInstaller {
  constructor(registry, fs) {
    this.registry = registry;
    this.fs = fs;
    this.installed = [];
    this.errors = [];
  }

  async install(name, options = {}) {
    const basePath = options.basePath || '/';
    const nodeModulesPath = (basePath === '/' ? '' : basePath) + '/node_modules';
    this.fs.mkdirSync(nodeModulesPath);

    try {
      const resolver = new MockDependencyResolver(this.registry);
      await resolver.resolve(name, options.version || 'latest');

      for (const [key, pkg] of resolver.getResolved()) {
        const pkgPath = `${nodeModulesPath}/${pkg.name}`;

        // Check if already installed
        try {
          const existing = JSON.parse(this.fs.readFileSync(`${pkgPath}/package.json`));
          if (existing.version === pkg.version) {
            this.installed.push({ name: pkg.name, version: pkg.version, path: pkgPath });
            continue;
          }
        } catch (e) { /* not installed */ }

        // Install
        this.fs.mkdirSync(pkgPath);
        this.fs.writeFileSync(`${pkgPath}/package.json`, JSON.stringify({
          name: pkg.name, version: pkg.version,
          main: pkg.main || 'index.js', dependencies: pkg.dependencies,
        }, null, 2));
        this.fs.writeFileSync(`${pkgPath}/index.js`, `// ${pkg.name}@${pkg.version}\nmodule.exports = {};`);

        this.installed.push({ name: pkg.name, version: pkg.version, path: pkgPath });
      }

      return { installed: this.installed, errors: this.errors, duration: 0 };
    } catch (error) {
      this.errors.push({ package: name, error: error.message });
      return { installed: this.installed, errors: this.errors, duration: 0 };
    }
  }
}

// ============================================================================
// Tar Utilities (Mock)
// ============================================================================

function createMockTar(files) {
  const BLOCK_SIZE = 512;
  const entries = [];

  for (const file of files) {
    const content = new TextEncoder().encode(file.content);
    const header = new Uint8Array(BLOCK_SIZE);

    // Filename
    const nameBytes = new TextEncoder().encode(file.name);
    header.set(nameBytes.slice(0, 100), 0);
    // Mode
    header.set(new TextEncoder().encode('0000644\0'), 100);
    // UID/GID
    header.set(new TextEncoder().encode('0000000\0'), 108);
    header.set(new TextEncoder().encode('0000000\0'), 116);
    // Size (octal)
    header.set(new TextEncoder().encode(content.length.toString(8).padStart(11, '0') + '\0'), 124);
    // Mtime
    header.set(new TextEncoder().encode(Math.floor(Date.now() / 1000).toString(8).padStart(11, '0') + '\0'), 136);
    // Checksum placeholder
    header.set(new TextEncoder().encode('        '), 148);
    // Type flag
    header[156] = 48; // '0' = file

    // Calculate checksum
    let checksum = 0;
    for (let i = 0; i < BLOCK_SIZE; i++) checksum += header[i];
    header.set(new TextEncoder().encode(checksum.toString(8).padStart(6, '0') + '\0 '), 148);

    entries.push(header, content);

    // Padding
    const padding = (BLOCK_SIZE - (content.length % BLOCK_SIZE)) % BLOCK_SIZE;
    if (padding > 0) entries.push(new Uint8Array(padding));
  }

  // End-of-archive
  entries.push(new Uint8Array(BLOCK_SIZE), new Uint8Array(BLOCK_SIZE));

  // Combine
  const totalSize = entries.reduce((sum, e) => sum + e.length, 0);
  const tar = new Uint8Array(totalSize);
  let offset = 0;
  for (const entry of entries) { tar.set(entry, offset); offset += entry.length; }
  return tar;
}

function parseTar(data) {
  const entries = [];
  let offset = 0;

  while (offset < data.length) {
    if (offset + 1024 <= data.length) {
      const isEnd = data.slice(offset, offset + 512).every(b => b === 0) &&
                    data.slice(offset + 512, offset + 1024).every(b => b === 0);
      if (isEnd) break;
    }

    const readStr = (off, len) => {
      let end = off;
      while (end < off + len && data[end] !== 0) end++;
      return new TextDecoder().decode(data.slice(off, end));
    };
    const readOct = (off, len) => parseInt(readStr(off, len).trim(), 8) || 0;

    const name = readStr(offset, 100);
    const size = readOct(offset + 124, 12);
    const typeflag = readStr(offset + 156, 1);

    if (!name) break;

    offset += 512;
    const entry = { name, type: typeflag === '5' ? 'directory' : 'file', size, data: null };

    if (entry.type === 'file' && size > 0) {
      entry.data = data.slice(offset, offset + size);
      offset += size;
      offset += (512 - (size % 512)) % 512;
    }

    entries.push(entry);
  }

  return entries;
}

function extractTarball(data, destPath, fs) {
  const entries = parseTar(data);
  fs.mkdirSync(destPath);

  for (const entry of entries) {
    const parts = entry.name.split('/').filter(p => p !== '');
    const stripped = parts.slice(1); // Strip "package/"
    if (stripped.length === 0) continue;

    const target = destPath + '/' + stripped.join('/');
    if (entry.type === 'directory') {
      fs.mkdirSync(target);
    } else if (entry.data) {
      const parent = target.substring(0, target.lastIndexOf('/'));
      if (parent) fs.mkdirSync(parent);
      fs.writeFileSync(target, new TextDecoder().decode(entry.data));
    }
  }
}

// ============================================================================
// Test Runner
// ============================================================================

let passed = 0;
let failed = 0;
const errors = [];

function assert(condition, message) {
  if (condition) { passed++; console.log(`  ✅ ${message}`); }
  else { failed++; errors.push(message); console.log(`  ❌ ${message}`); }
}

function assertEqual(actual, expected, message) {
  assert(actual === expected, message + (actual !== expected ? `: expected ${JSON.stringify(expected)}, got ${JSON.stringify(actual)}` : ''));
}

// ============================================================================
// Tests
// ============================================================================

console.log('\n═══════════════════════════════════════');
console.log('  npm Registry Client Tests');
console.log('═══════════════════════════════════════\n');

{
  const r = new MockNpmRegistry();

  console.log('📋 Test: Get package metadata');
  const pkg = await r.getPackage('lodash');
  assertEqual(pkg.name, 'lodash', 'Package name');
  assertEqual(pkg['dist-tags'].latest, '4.17.21', 'Latest version');
  assert(pkg.versions['4.17.21'] !== undefined, 'Version exists');

  console.log('\n📋 Test: Get specific version');
  const v = await r.getVersion('lodash', '4.17.21');
  assertEqual(v.version, '4.17.21', 'Version');
  assertEqual(v.main, 'lodash.js', 'Main field');

  console.log('\n📋 Test: Get version via dist-tag');
  const latest = await r.getVersion('lodash', 'latest');
  assertEqual(latest.version, '4.17.21', 'Latest resolves');

  console.log('\n📋 Test: Get versions list');
  const versions = await r.getVersions('lodash');
  assert(versions.includes('4.17.21'), 'Has 4.17.21');
  assert(versions.includes('4.17.20'), 'Has 4.17.20');

  console.log('\n📋 Test: Package not found');
  try { await r.getPackage('nonexistent'); assert(false, 'Should throw'); }
  catch (e) { assert(e.message.includes('Package not found'), 'Error message'); }

  console.log('\n📋 Test: Scoped package URL');
  const url = r.getTarballUrl('@babel/core', '7.22.0');
  assert(url.includes('%2F'), 'Encoded slash');
  assert(url.includes('core-7.22.0.tgz'), 'Package-version.tgz');
}

console.log('\n═══════════════════════════════════════');
console.log('  Semver Version Matching Tests');
console.log('═══════════════════════════════════════\n');

{
  console.log('📋 Test: Exact version');
  assert(satisfies('4.17.21', '4.17.21'), 'Exact match');
  assert(!satisfies('4.17.20', '4.17.21'), 'Exact mismatch');

  console.log('\n📋 Test: Caret range (^)');
  assert(satisfies('4.17.21', '^4.17.0'), 'Caret matches higher');
  assert(satisfies('4.17.21', '^4.17.21'), 'Caret matches exact');
  assert(!satisfies('5.0.0', '^4.17.0'), 'Caret rejects major');

  console.log('\n📋 Test: Tilde range (~)');
  assert(satisfies('4.17.21', '~4.17.0'), 'Tilde matches patch');
  assert(!satisfies('4.18.0', '~4.17.0'), 'Tilde rejects minor');

  console.log('\n📋 Test: maxSatisfying');
  assertEqual(maxSatisfying(['4.17.20', '4.17.21', '4.18.0'], '^4.17.0'), '4.18.0', 'Max satisfying');
  assertEqual(maxSatisfying(['4.17.20', '4.17.21'], '~4.17.0'), '4.17.21', 'Tilde max');

  console.log('\n📋 Test: Version coercion');
  assert(coerce('4') !== null, 'Coerce "4"');
  assertEqual(coerce('4').version, '4.0.0', 'Coerce result');
}

console.log('\n═══════════════════════════════════════');
console.log('  Dependency Resolver Tests');
console.log('═══════════════════════════════════════\n');

{
  const r = new MockNpmRegistry();

  console.log('📋 Test: Resolve single package');
  const resolver = new MockDependencyResolver(r);
  const lodash = await resolver.resolve('lodash', '^4.17.0');
  assertEqual(lodash.name, 'lodash', 'Name');
  assertEqual(lodash.version, '4.17.21', 'Version');
  assertEqual(Object.keys(lodash.dependencies).length, 0, 'No deps');

  console.log('\n📋 Test: Resolve package with dependencies');
  const resolver2 = new MockDependencyResolver(r);
  const express = await resolver2.resolve('express', '^4.18.0');
  assertEqual(express.name, 'express', 'Name');
  assertEqual(express.version, '4.18.2', 'Version');
  assert(Object.keys(express.dependencies).length > 0, 'Has deps');

  console.log('\n📋 Test: Resolve transitive dependencies');
  const all = resolver2.getResolved();
  assert(all.has('express@4.18.2'), 'Express resolved');
  assert(all.has('debug@4.3.4'), 'Debug resolved');
  assert(all.has('ms@2.1.2'), 'ms resolved');

  console.log('\n📋 Test: Deduplication');
  const resolver3 = new MockDependencyResolver(r);
  await resolver3.resolve('debug', '^4.3.0');
  await resolver3.resolve('debug', '~4.3.4');
  assertEqual(resolver3.getResolved().size, 2, 'Only debug + ms');
}

console.log('\n═══════════════════════════════════════');
console.log('  Tar Extraction Tests');
console.log('═══════════════════════════════════════\n');

{
  console.log('📋 Test: Parse tar archive');
  const tar = createMockTar([
    { name: 'package/index.js', content: 'module.exports = {};' },
    { name: 'package/package.json', content: '{"name":"test"}' },
  ]);
  const entries = parseTar(tar);
  assertEqual(entries.length, 2, 'Two entries');
  assertEqual(entries[0].name, 'package/index.js', 'First entry');
  assertEqual(entries[1].name, 'package/package.json', 'Second entry');

  console.log('\n📋 Test: Extract to filesystem');
  const fs = new MockFileSystem();
  extractTarball(tar, '/node_modules/test', fs);
  assert(fs.existsSync('/node_modules/test/index.js'), 'index.js exists');
  assert(fs.existsSync('/node_modules/test/package.json'), 'package.json exists');
  assertEqual(fs.readFileSync('/node_modules/test/index.js'), 'module.exports = {};', 'Content');

  console.log('\n📋 Test: Nested directories');
  const fs2 = new MockFileSystem();
  const tar2 = createMockTar([
    { name: 'package/src/a.js', content: '// a' },
    { name: 'package/src/lib/b.js', content: '// b' },
  ]);
  extractTarball(tar2, '/node_modules/pkg', fs2);
  assert(fs2.existsSync('/node_modules/pkg/src/a.js'), 'src/a.js');
  assert(fs2.existsSync('/node_modules/pkg/src/lib/b.js'), 'src/lib/b.js');
}

console.log('\n═══════════════════════════════════════');
console.log('  Package Installer Tests');
console.log('═══════════════════════════════════════\n');

{
  const r = new MockNpmRegistry();

  console.log('📋 Test: Install single package');
  const fs = new MockFileSystem();
  const installer = new MockPackageInstaller(r, fs);
  const result = await installer.install('lodash', { version: '^4.17.0' });
  assert(result.installed.length > 0, 'Packages installed');
  assert(result.errors.length === 0, 'No errors');
  assert(fs.existsSync('/node_modules/lodash/package.json'), 'package.json');
  assert(fs.existsSync('/node_modules/lodash/index.js'), 'index.js');
  const pkg = JSON.parse(fs.readFileSync('/node_modules/lodash/package.json'));
  assertEqual(pkg.name, 'lodash', 'Name');
  assertEqual(pkg.version, '4.17.21', 'Version');

  console.log('\n📋 Test: Install package with dependencies');
  const fs2 = new MockFileSystem();
  const installer2 = new MockPackageInstaller(r, fs2);
  const result2 = await installer2.install('express', { version: '^4.18.0' });
  assert(result2.installed.length > 1, 'Multiple packages');
  assert(fs2.existsSync('/node_modules/express/package.json'), 'express');
  assert(fs2.existsSync('/node_modules/debug/package.json'), 'debug');
  assert(fs2.existsSync('/node_modules/ms/package.json'), 'ms');

  console.log('\n📋 Test: Package.json content');
  const expressPkg = JSON.parse(fs2.readFileSync('/node_modules/express/package.json'));
  assertEqual(expressPkg.name, 'express', 'Express name');
  assertEqual(expressPkg.version, '4.18.2', 'Express version');
  assert(expressPkg.dependencies !== undefined, 'Has deps field');

  console.log('\n📋 Test: Filesystem state');
  const allFiles = fs2.getAllFiles();
  assert(allFiles.some(f => f.includes('node_modules/express')), 'Has express');
  assert(allFiles.some(f => f.includes('node_modules/debug')), 'Has debug');
  assert(allFiles.some(f => f.includes('node_modules/ms')), 'Has ms');
}

// ============================================================================
// Results
// ============================================================================

console.log('\n═══════════════════════════════════════');
console.log(`  Test Results: ${passed} passed, ${failed} failed`);
console.log('═══════════════════════════════════════\n');

if (errors.length > 0) {
  console.log('Failed tests:');
  errors.forEach(err => console.log(`  - ${err}`));
}

console.log(failed === 0 ? '✅ All tests passed!' : '❌ Some tests failed.');
process.exit(failed > 0 ? 1 : 0);
