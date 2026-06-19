/**
 * Type definitions for the browser-side package manager
 */

// ============================================================================
// npm Registry Types
// ============================================================================

export interface PackageMetadata {
  _id: string;
  _rev: string;
  name: string;
  description: string;
  'dist-tags': Record<string, string>;
  versions: Record<string, VersionMetadata>;
  time: Record<string, string>;
  maintainers: Array<{ name: string; email: string }>;
  readme: string;
  repository?: {
    type: string;
    url: string;
  };
  homepage?: string;
  bugs?: {
    url: string;
  };
  license?: string;
}

export interface VersionMetadata {
  name: string;
  version: string;
  description: string;
  main?: string;
  module?: string;
  browser?: string | Record<string, string>;
  types?: string;
  typings?: string;
  scripts?: Record<string, string>;
  dependencies?: Record<string, string>;
  devDependencies?: Record<string, string>;
  peerDependencies?: Record<string, string>;
  optionalDependencies?: Record<string, string>;
  engines?: Record<string, string>;
  os?: string[];
  cpu?: string[];
  dist: {
    tarball: string;
    shasum: string;
    integrity?: string;
    fileCount?: number;
    unpackedSize?: number;
  };
  _id: string;
  _nodeVersion: string;
  _npmVersion: string;
  _shasum: string;
  _from?: string;
}

// ============================================================================
// Resolved Package Types
// ============================================================================

export interface ResolvedPackage {
  name: string;
  version: string;
  description?: string;
  dependencies: Record<string, string>;
  dist: {
    tarball: string;
    shasum: string;
    integrity?: string;
  };
  main?: string;
  module?: string;
  browser?: string | Record<string, string>;
}

// ============================================================================
// Install Types
// ============================================================================

export interface InstallOptions {
  version?: string;
  devDependencies?: boolean;
  peerDependencies?: boolean;
  optionalDependencies?: boolean;
  concurrency?: number;
  basePath?: string;
}

export interface InstallResult {
  installed: InstalledPackage[];
  errors: InstallError[];
  duration: number;
}

export interface InstalledPackage {
  name: string;
  version: string;
  path: string;
}

export interface InstallError {
  package: string;
  version?: string;
  error: string;
}

// ============================================================================
// Tar Types
// ============================================================================

export interface TarEntry {
  name: string;
  type: 'file' | 'directory' | 'symlink' | 'hardlink';
  data?: Uint8Array;
  linkname?: string;
  mode: number;
  size: number;
  mtime: Date;
  uname?: string;
  gname?: string;
  uid?: number;
  gid?: number;
}

// ============================================================================
// Registry Client Types
// ============================================================================

export interface RegistryOptions {
  baseUrl?: string;
  timeout?: number;
  headers?: Record<string, string>;
}
