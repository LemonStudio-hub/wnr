/**
 * Module Loader - Emulates Node.js's require() function.
 *
 * This is the main entry point for loading CommonJS modules from the virtual filesystem.
 * It handles module resolution, caching, compilation, and execution.
 */
import {
  join,
  resolve,
  dirname,
  isAbsolute,
  isRelative,
} from './path-utils';
import { ModuleResolver } from './resolver';
import {
  createModule,
  createRequire,
  wrapModule,
  compileModule,
  executeModule,
  compileJson,
  isJsonFile,
} from './compiler';
import { createBuiltins, isBuiltinModule } from './builtins';
import type { Module, RequireFunction, ModuleLoaderConfig } from './types';

/**
 * Main Module Loader class.
 *
 * Provides a require() function that loads CommonJS modules from the virtual filesystem.
 */
export class ModuleLoader {
  /** Module cache (keyed by resolved filename) */
  private cache: Map<string, Module> = new Map();

  /** Module resolver */
  private resolver: ModuleResolver;

  /** Built-in modules */
  private builtins: Map<string, any>;

  /** Global variables to inject */
  private globals: Record<string, any>;

  /** The filesystem to use */
  private fs: typeof import('fs');

  /** Base directory for resolving paths */
  private basePath: string;

  /** Whether to enable debug logging */
  private debug: boolean;

  /** Circular dependency tracking */
  private loading: Set<string> = new Set();

  constructor(config: ModuleLoaderConfig = {}) {
    const {
      builtins = {},
      globals = {},
      basePath = '/',
      fs,
      debug = false,
    } = config;

    if (!fs) {
      throw new Error('ModuleLoader requires a filesystem instance');
    }

    this.fs = fs;
    this.basePath = basePath;
    this.debug = debug;

    // Initialize built-in modules
    this.builtins = new Map(Object.entries(createBuiltins()));
    for (const [name, mod] of Object.entries(builtins)) {
      this.builtins.set(name, mod);
    }

    // Set up globals
    this.globals = {
      console,
      setTimeout,
      clearTimeout,
      setInterval,
      clearInterval,
      ...globals,
    };

    // Initialize resolver
    this.resolver = new ModuleResolver(fs, basePath);
  }

  /**
   * Load a module by request (like Node.js require()).
   *
   * @param request - The module request (e.g., './foo', 'lodash', '/bar')
   * @returns The module's exports
   * @throws If the module cannot be found or has errors
   */
  require(request: string): any {
    // Handle built-in modules
    const builtinName = request.replace(/^node:/, '');
    if (this.builtins.has(builtinName)) {
      return this.builtins.get(builtinName);
    }

    // Resolve the module filename
    const filename = this.resolver.resolve(request, null);

    // Load and return the module
    return this.loadModule(filename);
  }

  /**
   * Load a module by filename.
   *
   * @param filename - The resolved filename to load
   * @returns The module's exports
   * @throws If the module cannot be loaded or has errors
   */
  loadModule(filename: string): any {
    // Check cache first
    if (this.cache.has(filename)) {
      const cached = this.cache.get(filename)!;
      return cached.exports;
    }

    // Check for circular dependencies
    if (this.loading.has(filename)) {
      // Return partial exports for circular dependencies
      return this.getPartialExports(filename);
    }

    // Mark as loading
    this.loading.add(filename);

    try {
      // Read the file
      const source = this.fs.readFileSync(filename, 'utf-8');

      // Compile and execute the module
      const module = this.createModuleFromSource(filename, source);

      // Cache the module
      this.cache.set(filename, module);

      // Mark as loaded
      module.loaded = true;

      // Remove from loading set
      this.loading.delete(filename);

      return module.exports;
    } catch (error) {
      // Remove from loading set on error
      this.loading.delete(filename);
      throw error;
    }
  }

  /**
   * Create and execute a module from source code.
   */
  private createModuleFromSource(filename: string, source: string): Module {
    // Create module object
    const module = createModule(filename);

    // Create require function for this module
    const require = this.createModuleRequire(module);

    // Handle JSON files specially
    if (isJsonFile(filename)) {
      module.exports = compileJson(filename, source);
      module.loaded = true;
      return module;
    }

    // Wrap and compile JavaScript
    const wrapped = wrapModule(source);
    const compiled = compileModule(filename, wrapped);

    // Execute the module
    executeModule(compiled, module, require);

    return module;
  }

  /**
   * Create a require function for a specific module.
   */
  private createModuleRequire(module: Module): RequireFunction {
    const require = ((request: string): any => {
      // Handle built-in modules
      const builtinName = request.replace(/^node:/, '');
      if (this.builtins.has(builtinName)) {
        return this.builtins.get(builtinName);
      }

      // Resolve relative to this module
      const filename = this.resolver.resolve(request, module.filename);

      // Load the module
      const exports = this.loadModule(filename);

      // Track child module
      const childModule = this.cache.get(filename);
      if (childModule && !module.children.includes(childModule)) {
        module.children.push(childModule);
      }

      return exports;
    }) as any;

    // Add require.resolve
    (require as any).resolve = (request: string): string => {
      return this.resolver.resolve(request, module.filename);
    };

    // Add require.cache
    (require as any).cache = Object.fromEntries(this.cache);

    // Add require.extensions (stub)
    (require as any).extensions = {
      '.js': () => {},
      '.json': () => {},
      '.node': () => {},
    };

    return require as RequireFunction;
  }

  /**
   * Get partial exports for circular dependencies.
   *
   * When a circular dependency is detected, we return the exports object
   * as it exists at that point in time (which may be partially populated).
   */
  private getPartialExports(filename: string): any {
    // If we have a cached module, return its exports
    if (this.cache.has(filename)) {
      return this.cache.get(filename)!.exports;
    }

    // Create a temporary module with empty exports
    // This will be populated as the module continues to load
    const tempModule = createModule(filename);
    this.cache.set(filename, tempModule);
    return tempModule.exports;
  }

  /**
   * Clear the module cache.
   */
  clearCache(): void {
    this.cache.clear();
    this.resolver.clearCache();
  }

  /**
   * Remove a specific module from cache.
   */
  uncache(filename: string): void {
    this.cache.delete(filename);
  }

  /**
   * Check if a module is cached.
   */
  isCached(filename: string): boolean {
    return this.cache.has(filename);
  }

  /**
   * Get a cached module.
   */
  getCachedModule(filename: string): Module | undefined {
    return this.cache.get(filename);
  }

  /**
   * Register a built-in module.
   */
  registerBuiltin(name: string, exports: any): void {
    this.builtins.set(name, exports);
  }

  /**
   * Get the list of registered built-in module names.
   */
  getBuiltinNames(): string[] {
    return Array.from(this.builtins.keys());
  }

  /**
   * Check if a module name is a built-in.
   */
  isBuiltin(name: string): boolean {
    return this.builtins.has(name.replace(/^node:/, ''));
  }

  /**
   * Get the module resolver.
   */
  getResolver(): ModuleResolver {
    return this.resolver;
  }

  /**
   * Get all cached module filenames.
   */
  getCachedFilenames(): string[] {
    return Array.from(this.cache.keys());
  }

  /**
   * Get cache statistics.
   */
  getCacheStats(): { size: number; modules: string[] } {
    return {
      size: this.cache.size,
      modules: this.getCachedFilenames(),
    };
  }
}

/**
 * Create a ModuleLoader instance.
 */
export function createModuleLoader(config: ModuleLoaderConfig): ModuleLoader {
  return new ModuleLoader(config);
}

/**
 * Create a require function that loads modules from the virtual filesystem.
 *
 * This is a convenience function for creating a standalone require function.
 */
export function createRequireFunction(
  fs: typeof import('fs'),
  basePath?: string,
  builtins?: Record<string, any>
): RequireFunction {
  const loader = new ModuleLoader({
    fs,
    basePath,
    builtins,
  });

  // Create a root module
  const rootModule = createModule('[root]');

  // Return require bound to the root module
  return loader.require.bind(loader);
}

/**
 * Load and execute a module from source code.
 *
 * This is a convenience function for loading a single module.
 */
export function loadModuleFromSource(
  filename: string,
  source: string,
  fs: typeof import('fs'),
  basePath?: string
): any {
  const loader = new ModuleLoader({
    fs,
    basePath,
  });

  return loader.loadModule(filename);
}
