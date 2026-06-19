/**
 * Configuration options for the WASI polyfill.
 */
export interface WasiConfig {
  /** Command-line arguments passed to the WASM program */
  args?: string[];

  /** Environment variables available to the WASM program */
  env?: Record<string, string>;

  /** Callback for stdout output (default: console.log) */
  stdout?: (chunk: Uint8Array) => void;

  /** Callback for stderr output (default: console.error) */
  stderr?: (chunk: Uint8Array) => void;

  /** Filesystem backend to use */
  fsBackend?: 'memory' | 'indexeddb';

  /** IndexedDB store name (only used with indexeddb backend) */
  storeName?: string;
}

/**
 * Result of running a WASM program.
 */
export interface WasmRunResult {
  /** Exit code from the program */
  exitCode: number;

  /** Captured stdout output as string */
  stdout: string;

  /** Captured stderr output as string */
  stderr: string;
}

/**
 * Represents a loaded CommonJS module.
 */
export interface Module {
  /** Unique identifier for the module (usually the resolved filename) */
  id: string;

  /** The fully resolved filename */
  filename: string;

  /** The directory containing the module */
  dirname: string;

  /** The exported values from the module */
  exports: any;

  /** Whether the module has been loaded */
  loaded: boolean;

  /** Child modules required by this module */
  children: Module[];

  /** Paths searched when resolving node_modules */
  paths: string[];
}

/**
 * Represents a package.json file.
 */
export interface PackageJson {
  /** Package name */
  name?: string;

  /** Main entry point */
  main?: string;

  /** ES module entry point */
  module?: string;

  /** Conditional exports */
  exports?: Record<string, any>;

  /** Package version */
  version?: string;

  /** Package dependencies */
  dependencies?: Record<string, string>;

  /** Package peer dependencies */
  peerDependencies?: Record<string, string>;
}

/**
 * Configuration for the ModuleLoader.
 */
export interface ModuleLoaderConfig {
  /** Built-in modules to provide (e.g., { fs: require('fs') }) */
  builtins?: Record<string, any>;

  /** Global variables to inject into module scope */
  globals?: Record<string, any>;

  /** Base directory for resolving relative paths */
  basePath?: string;

  /** The filesystem to use for reading modules */
  fs?: typeof import('fs');

  /** Whether to enable debug logging */
  debug?: boolean;
}

/**
 * Type for the require function.
 */
export interface RequireFunction {
  (id: string): any;
  resolve(id: string): string;
  cache: Record<string, Module>;
  extensions: Record<string, Function>;
}

/**
 * Type for the module wrapper function.
 */
export type ModuleWrapper = (
  exports: any,
  require: RequireFunction,
  module: Module,
  __filename: string,
  __dirname: string
) => void;
