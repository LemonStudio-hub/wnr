/**
 * Module wrapping and execution for CommonJS modules.
 *
 * Handles:
 * - Wrapping source code in module wrapper function
 * - Executing wrapped modules with proper context
 * - Creating require functions for modules
 * - Managing module objects
 */
import type { Module, RequireFunction, ModuleWrapper } from './types';

/**
 * The module wrapper template used by Node.js.
 *
 * This wraps module source code in a function that provides:
 * - exports: The module's exports object
 * - require: The require function for loading other modules
 * - module: The module object itself
 * - __filename: The absolute path to the module file
 * - __dirname: The absolute path to the directory containing the module
 */
const MODULE_WRAPPER = [
  '(function(exports, require, module, __filename, __dirname) { ',
  '\n});',
];

/**
 * Create a new Module object.
 */
export function createModule(filename: string, id?: string): Module {
  return {
    id: id || filename,
    filename,
    dirname: filename === '[eval]' ? process.cwd?.() || '/' : filename.slice(0, filename.lastIndexOf('/')),
    exports: {},
    loaded: false,
    children: [],
    paths: [],
  };
}

/**
 * Wrap module source code in the module wrapper function.
 *
 * @param source - The module source code
 * @returns The wrapped source code ready for evaluation
 */
export function wrapModule(source: string): string {
  return MODULE_WRAPPER[0] + source + MODULE_WRAPPER[1];
}

/**
 * Compile a wrapped module source into an executable function.
 *
 * @param filename - The module filename (for stack traces)
 * @param wrappedSource - The wrapped source code
 * @returns The compiled module wrapper function
 * @throws If there's a syntax error in the source
 */
export function compileModule(filename: string, wrappedSource: string): ModuleWrapper {
  try {
    // Use eval to compile the module (this is how Node.js does it)
    // We need to use eval here to execute code in the current scope
    const compiled = eval(wrappedSource);
    return compiled as ModuleWrapper;
  } catch (error: any) {
    if (error instanceof SyntaxError) {
      throw new Error(`SyntaxError in ${filename}: ${error.message}`);
    }
    throw error;
  }
}

/**
 * Execute a compiled module with proper context.
 *
 * @param compiled - The compiled module wrapper function
 * @param module - The module object
 * @param require - The require function for this module
 * @returns The module's exports
 * @throws If there's a runtime error during execution
 */
export function executeModule(
  compiled: ModuleWrapper,
  module: Module,
  require: RequireFunction
): any {
  try {
    // Execute the module wrapper function
    compiled.call(
      module.exports,   // this
      module.exports,   // exports
      require,          // require
      module,           // module
      module.filename,  // __filename
      module.dirname    // __dirname
    );

    // Mark as loaded
    module.loaded = true;

    return module.exports;
  } catch (error: any) {
    // Add filename to error if not present
    if (error.message && !error.message.includes(module.filename)) {
      error.message = `${error.message} (at ${module.filename})`;
    }
    throw error;
  }
}

/**
 * Create a require function for a specific module.
 *
 * @param parentModule - The parent module
 * @param loadModule - Function to load a module by filename
 * @param resolveModule - Function to resolve a module request to a filename
 * @returns A require function bound to the parent module
 */
export function createRequire(
  parentModule: Module,
  loadModule: (filename: string) => any,
  resolveModule: (request: string, parent: string) => string
): RequireFunction {
  const require = function require(request: string): any {
    // Resolve the module request to a filename
    const filename = resolveModule(request, parentModule.filename);

    // Load and return the module
    return loadModule(filename);
  };

  // Add require.resolve
  require.resolve = function resolve(request: string): string {
    return resolveModule(request, parentModule.filename);
  };

  // Add require.cache (will be set by ModuleLoader)
  require.cache = {};

  // Add require.extensions (stub for compatibility)
  require.extensions = {
    '.js': () => {},
    '.json': () => {},
    '.node': () => {},
  };

  return require;
}

/**
 * Compile and execute a module from source.
 *
 * @param filename - The module filename
 * @param source - The module source code
 * @param loadModule - Function to load a module by filename
 * @param resolveModule - Function to resolve a module request to a filename
 * @returns The module's exports
 */
export function compileAndExecute(
  filename: string,
  source: string,
  loadModule: (filename: string) => any,
  resolveModule: (request: string, parent: string) => string
): { module: Module; exports: any } {
  // Create module object
  const module = createModule(filename);

  // Create require function for this module
  const require = createRequire(module, loadModule, resolveModule);

  // Wrap and compile the source
  const wrapped = wrapModule(source);
  const compiled = compileModule(filename, wrapped);

  // Execute the module
  const exports = executeModule(compiled, module, require);

  return { module, exports };
}

/**
 * Handle JSON files (they don't need wrapping).
 */
export function compileJson(filename: string, source: string): any {
  try {
    return JSON.parse(source);
  } catch (error: any) {
    throw new Error(`JSON parse error in ${filename}: ${error.message}`);
  }
}

/**
 * Check if a file is a JSON file.
 */
export function isJsonFile(filename: string): boolean {
  return filename.endsWith('.json');
}

/**
 * Check if a file is a JavaScript file.
 */
export function isJsFile(filename: string): boolean {
  return filename.endsWith('.js') || filename.endsWith('.mjs') || filename.endsWith('.cjs');
}

/**
 * Format a module error with stack trace.
 */
export function formatModuleError(error: Error, filename: string): string {
  const lines = error.stack?.split('\n') || [];

  // Add filename to first line if not present
  if (lines.length > 0 && !lines[0].includes(filename)) {
    lines[0] = `${lines[0]} (at ${filename})`;
  }

  return lines.join('\n');
}
