/**
 * Module resolution logic for CommonJS require().
 *
 * Implements Node.js module resolution algorithm including:
 * - Relative paths (./foo, ../bar)
 * - Absolute paths (/foo)
 * - Node modules (lodash, @scope/pkg)
 * - File extensions (.js, .json)
 * - Directory modules (index.js, package.json main)
 */
import {
  join,
  resolve,
  dirname,
  basename,
  extname,
  isAbsolute,
  isRelative,
  isModuleSpecifier,
  normalize,
} from './path-utils';
import type { PackageJson } from './types';

/** File extensions to try in order */
const EXTENSIONS = ['.js', '.json', '.node'];

/** Default main file for directories */
const DEFAULT_MAIN = 'index.js';

/**
 * Module resolver class.
 */
export class ModuleResolver {
  private fs: typeof import('fs');
  private basePath: string;
  private packageJsonCache: Map<string, PackageJson | null> = new Map();

  constructor(fs: typeof import('fs'), basePath: string = '/') {
    this.fs = fs;
    this.basePath = basePath;
  }

  /**
   * Resolve a module request to a filename.
   *
   * @param request - The module request (e.g., './foo', 'lodash', '/bar')
   * @param parent - The parent module's filename (or null for root)
   * @returns The resolved filename
   * @throws If the module cannot be found
   */
  resolve(request: string, parent: string | null): string {
    // Handle built-in modules
    if (this.isBuiltin(request)) {
      return request;
    }

    // Resolve the starting directory
    const fromDir = parent ? dirname(parent) : this.basePath;

    // Handle absolute paths
    if (isAbsolute(request)) {
      return this.resolveFileOrDirectory(request);
    }

    // Handle relative paths
    if (isRelative(request)) {
      const resolvedPath = resolve(fromDir, request);
      return this.resolveFileOrDirectory(resolvedPath);
    }

    // Handle node_modules
    return this.resolveNodeModule(request, fromDir);
  }

  /**
   * Check if a module name is a built-in.
   */
  private isBuiltin(name: string): boolean {
    const builtins = ['path', 'fs', 'os', 'util', 'events', 'http', 'https', 'url', 'querystring', 'assert', 'buffer', 'stream', 'crypto', 'zlib', 'net', 'tls', 'dns', 'child_process', 'cluster', 'dgram', 'domain', 'module', 'perf_hooks', 'process', 'punycode', 'readline', 'repl', 'string_decoder', 'sys', 'timers', 'tty', 'v8', 'vm', 'worker_threads'];
    return builtins.includes(name.replace(/^node:/, ''));
  }

  /**
   * Resolve a file or directory path.
   */
  private resolveFileOrDirectory(path: string): string {
    // Try as exact file
    if (this.isFile(path)) {
      return path;
    }

    // Try with extensions
    for (const ext of EXTENSIONS) {
      const filePath = path + ext;
      if (this.isFile(filePath)) {
        return filePath;
      }
    }

    // Try as directory
    if (this.isDirectory(path)) {
      return this.resolveDirectory(path);
    }

    throw new Error(`Cannot find module '${path}'`);
  }

  /**
   * Resolve a directory to its main module.
   */
  private resolveDirectory(dirPath: string): string {
    // Try package.json main field
    const pkg = this.readPackageJson(dirPath);
    if (pkg && pkg.main) {
      const mainPath = join(dirPath, pkg.main);
      try {
        return this.resolveFileOrDirectory(mainPath);
      } catch {
        // Fall through to index.js
      }
    }

    // Try index.js
    const indexPath = join(dirPath, DEFAULT_MAIN);
    if (this.isFile(indexPath)) {
      return indexPath;
    }

    // Try with extensions
    for (const ext of EXTENSIONS) {
      const indexPath = join(dirPath, 'index' + ext);
      if (this.isFile(indexPath)) {
        return indexPath;
      }
    }

    throw new Error(`Cannot find module in directory '${dirPath}'`);
  }

  /**
   * Resolve a node module by searching node_modules directories.
   */
  private resolveNodeModule(name: string, fromDir: string): string {
    // Parse scoped package name
    const { scope, packageName } = this.parsePackageName(name);

    // Search node_modules directories
    let currentDir = fromDir;
    while (currentDir !== '/' && currentDir !== '') {
      const nodeModulesDir = join(currentDir, 'node_modules');

      if (this.isDirectory(nodeModulesDir)) {
        const modulePath = scope
          ? join(nodeModulesDir, scope, packageName)
          : join(nodeModulesDir, packageName);

        try {
          return this.resolveFileOrDirectory(modulePath);
        } catch {
          // Continue searching
        }
      }

      // Move up one directory
      const parentDir = dirname(currentDir);
      if (parentDir === currentDir) {
        break;
      }
      currentDir = parentDir;
    }

    throw new Error(`Cannot find module '${name}'`);
  }

  /**
   * Parse a package name handling scoped packages.
   */
  private parsePackageName(name: string): { scope: string | null; packageName: string } {
    if (name.startsWith('@')) {
      const slashIndex = name.indexOf('/');
      if (slashIndex !== -1) {
        return {
          scope: name.slice(0, slashIndex),
          packageName: name.slice(slashIndex + 1),
        };
      }
    }
    return { scope: null, packageName: name };
  }

  /**
   * Read and parse a package.json file.
   */
  readPackageJson(dirPath: string): PackageJson | null {
    // Check cache
    if (this.packageJsonCache.has(dirPath)) {
      return this.packageJsonCache.get(dirPath) || null;
    }

    const pkgPath = join(dirPath, 'package.json');

    try {
      if (this.isFile(pkgPath)) {
        const content = this.fs.readFileSync(pkgPath, 'utf-8');
        const pkg = JSON.parse(content) as PackageJson;
        this.packageJsonCache.set(dirPath, pkg);
        return pkg;
      }
    } catch (error) {
      console.warn(`Warning: Failed to read ${pkgPath}:`, error);
    }

    this.packageJsonCache.set(dirPath, null);
    return null;
  }

  /**
   * Check if a path is a file.
   */
  private isFile(path: string): boolean {
    try {
      const stat = this.fs.statSync(path);
      return stat.isFile();
    } catch {
      return false;
    }
  }

  /**
   * Check if a path is a directory.
   */
  private isDirectory(path: string): boolean {
    try {
      const stat = this.fs.statSync(path);
      return stat.isDirectory();
    } catch {
      return false;
    }
  }

  /**
   * Clear the package.json cache.
   */
  clearCache(): void {
    this.packageJsonCache.clear();
  }

  /**
   * Get the list of paths to search for node_modules.
   */
  getNodeModulesPaths(fromDir: string): string[] {
    const paths: string[] = [];
    let currentDir = fromDir;

    while (currentDir !== '/' && currentDir !== '') {
      const nodeModulesDir = join(currentDir, 'node_modules');
      paths.push(nodeModulesDir);

      const parentDir = dirname(currentDir);
      if (parentDir === currentDir) {
        break;
      }
      currentDir = parentDir;
    }

    return paths;
  }
}

/**
 * Create a module resolver instance.
 */
export function createResolver(fs: typeof import('fs'), basePath?: string): ModuleResolver {
  return new ModuleResolver(fs, basePath);
}
