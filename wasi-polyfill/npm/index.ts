/**
 * Browser-side Package Manager
 *
 * Provides npm registry integration, tarball extraction,
 * dependency resolution, and package installation for the
 * virtual filesystem.
 */

// ============================================================================
// Module Imports
// ============================================================================

import { NpmRegistry } from './registry';
import { DependencyResolver } from './resolver';
import { PackageInstaller } from './installer';
import { extractTarball, extractTarballToList, decompressGzip, parseTar } from './tar';
import type {
  PackageMetadata,
  VersionMetadata,
  ResolvedPackage,
  InstallResult,
  InstallOptions,
  InstalledPackage,
  InstallError,
  TarEntry,
  RegistryOptions,
} from './types';

// ============================================================================
// Re-exports
// ============================================================================

export { NpmRegistry } from './registry';
export { DependencyResolver } from './resolver';
export { PackageInstaller } from './installer';
export { extractTarball, extractTarballToList, decompressGzip, parseTar } from './tar';
export type {
  PackageMetadata,
  VersionMetadata,
  ResolvedPackage,
  InstallResult,
  InstallOptions,
  InstalledPackage,
  InstallError,
  TarEntry,
  RegistryOptions,
} from './types';

// ============================================================================
// Convenience Functions
// ============================================================================

/**
 * Install a package to the virtual filesystem
 *
 * @param name - Package name (e.g., 'lodash', '@scope/package')
 * @param options - Installation options
 * @returns Installation result with installed packages and errors
 */
export async function npmInstall(
  name: string,
  options?: InstallOptions & {
    fs?: any;
    registry?: NpmRegistry;
  }
): Promise<InstallResult> {
  const registry = options?.registry ?? new NpmRegistry();
  const installer = new PackageInstaller({
    fs: options?.fs,
    basePath: options?.basePath,
    registry,
  });

  return installer.install(name, options);
}

/**
 * Install all dependencies from a package.json
 *
 * @param packageJsonPath - Path to package.json in virtual filesystem
 * @param options - Installation options
 * @returns Installation result
 */
export async function npmInstallFromPackageJson(
  packageJsonPath: string,
  options?: InstallOptions & {
    fs?: any;
    registry?: NpmRegistry;
  }
): Promise<InstallResult> {
  const registry = options?.registry ?? new NpmRegistry();
  const installer = new PackageInstaller({
    fs: options?.fs,
    basePath: options?.basePath,
    registry,
  });

  return installer.installFromPackageJson(packageJsonPath, options);
}

/**
 * Install multiple packages at once
 *
 * @param packages - Array of package names or {name, version} objects
 * @param options - Installation options
 * @returns Installation result
 */
export async function npmInstallMultiple(
  packages: Array<string | { name: string; version?: string }>,
  options?: InstallOptions & {
    fs?: any;
    registry?: NpmRegistry;
  }
): Promise<InstallResult> {
  const registry = options?.registry ?? new NpmRegistry();
  const installer = new PackageInstaller({
    fs: options?.fs,
    basePath: options?.basePath,
    registry,
  });

  const normalizedPackages = packages.map(p =>
    typeof p === 'string' ? { name: p } : p
  );

  return installer.installMultiple(normalizedPackages, options);
}

/**
 * Search for packages in the registry
 *
 * @param query - Search query
 * @param options - Search options
 * @returns Search results
 */
export async function npmSearch(
  query: string,
  options?: {
    registry?: NpmRegistry;
    size?: number;
    from?: number;
  }
): Promise<any> {
  const registry = options?.registry ?? new NpmRegistry();
  const baseUrl = (registry as any).baseUrl || 'https://registry.npmjs.org';

  const params = new URLSearchParams({
    text: query,
    size: String(options?.size ?? 20),
    from: String(options?.from ?? 0),
  });

  const response = await fetch(`${baseUrl}/-/v1/search?${params}`);

  if (!response.ok) {
    throw new Error(`Search failed: ${response.status} ${response.statusText}`);
  }

  return response.json();
}

/**
 * Get package information
 *
 * @param name - Package name
 * @param options - Options
 * @returns Package metadata
 */
export async function npmInfo(
  name: string,
  options?: {
    registry?: NpmRegistry;
  }
): Promise<PackageMetadata> {
  const registry = options?.registry ?? new NpmRegistry();
  return registry.getPackage(name);
}

/**
 * Get available versions for a package
 *
 * @param name - Package name
 * @param options - Options
 * @returns Array of version strings
 */
export async function npmVersions(
  name: string,
  options?: {
    registry?: NpmRegistry;
  }
): Promise<string[]> {
  const registry = options?.registry ?? new NpmRegistry();
  return registry.getVersions(name);
}

// ============================================================================
// Module Factory
// ============================================================================

export function createNpmModule(): any {
  return {
    // Classes
    NpmRegistry,
    DependencyResolver,
    PackageInstaller,

    // Tar utilities
    extractTarball,
    extractTarballToList,
    decompressGzip,
    parseTar,

    // Convenience functions
    install: npmInstall,
    installFromPackageJson: npmInstallFromPackageJson,
    installMultiple: npmInstallMultiple,
    search: npmSearch,
    info: npmInfo,
    versions: npmVersions,

    // Factory functions
    createRegistry: () => new NpmRegistry(),
    createInstaller: (options?: any) => new PackageInstaller(options),
  };
}
