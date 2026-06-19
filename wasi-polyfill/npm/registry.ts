/**
 * npm Registry API Client
 *
 * Fetches package metadata and tarballs from the npm registry.
 * Uses the browser's fetch() API for all network requests.
 */

import type { PackageMetadata, VersionMetadata, RegistryOptions } from './types';

// ============================================================================
// Constants
// ============================================================================

const DEFAULT_BASE_URL = 'https://registry.npmjs.org';
const DEFAULT_TIMEOUT = 30000;

// ============================================================================
// NpmRegistry
// ============================================================================

export class NpmRegistry {
  private baseUrl: string;
  private timeout: number;
  private headers: Record<string, string>;
  private cache: Map<string, PackageMetadata>;

  constructor(options?: RegistryOptions) {
    this.baseUrl = options?.baseUrl ?? DEFAULT_BASE_URL;
    this.timeout = options?.timeout ?? DEFAULT_TIMEOUT;
    this.headers = {
      'Accept': 'application/json',
      ...options?.headers,
    };
    this.cache = new Map();
  }

  // ============================================================================
  // Public API
  // ============================================================================

  /**
   * Get full package metadata (all versions)
   */
  async getPackage(name: string): Promise<PackageMetadata> {
    // Check cache
    if (this.cache.has(name)) {
      return this.cache.get(name)!;
    }

    const url = `${this.baseUrl}/${this.encodePackageName(name)}`;
    const response = await this.fetch(url);

    if (!response.ok) {
      if (response.status === 404) {
        throw new Error(`Package not found: ${name}`);
      }
      throw new Error(`Failed to fetch package ${name}: ${response.status} ${response.statusText}`);
    }

    const metadata = await response.json() as PackageMetadata;

    // Cache the result
    this.cache.set(name, metadata);

    return metadata;
  }

  /**
   * Get metadata for a specific version
   */
  async getVersion(name: string, version: string): Promise<VersionMetadata> {
    const metadata = await this.getPackage(name);

    // Check if version is a dist-tag (latest, next, beta, etc.)
    const resolvedVersion = metadata['dist-tags'][version] || version;

    const versionMetadata = metadata.versions[resolvedVersion];
    if (!versionMetadata) {
      throw new Error(`Version ${version} not found for package ${name}`);
    }

    return versionMetadata;
  }

  /**
   * Get the tarball URL for a specific version
   */
  getTarballUrl(name: string, version: string): string {
    // npm registry tarball URL pattern
    // Scoped packages: https://registry.npmjs.org/@scope/name/-/name-version.tgz
    // Regular packages: https://registry.npmjs.org/name/-/name-version.tgz

    const scopedName = name.startsWith('@') ? name.split('/')[1] : name;
    return `${this.baseUrl}/${this.encodePackageName(name)}/-/${scopedName}-${version}.tgz`;
  }

  /**
   * Download a tarball as ArrayBuffer
   */
  async downloadTarball(name: string, version: string): Promise<ArrayBuffer> {
    const url = this.getTarballUrl(name, version);

    const response = await this.fetch(url);

    if (!response.ok) {
      throw new Error(`Failed to download tarball for ${name}@${version}: ${response.status} ${response.statusText}`);
    }

    return await response.arrayBuffer();
  }

  /**
   * Get all available versions for a package
   */
  async getVersions(name: string): Promise<string[]> {
    const metadata = await this.getPackage(name);
    return Object.keys(metadata.versions);
  }

  /**
   * Get the latest version of a package
   */
  async getLatestVersion(name: string): Promise<string> {
    const metadata = await this.getPackage(name);
    const latest = metadata['dist-tags']['latest'];
    if (!latest) {
      throw new Error(`No latest version found for package ${name}`);
    }
    return latest;
  }

  /**
   * Check if a package exists
   */
  async exists(name: string): Promise<boolean> {
    try {
      await this.getPackage(name);
      return true;
    } catch (error: any) {
      if (error.message.includes('Package not found')) {
        return false;
      }
      throw error;
    }
  }

  /**
   * Clear the package cache
   */
  clearCache(): void {
    this.cache.clear();
  }

  /**
   * Remove a specific package from cache
   */
  invalidateCache(name: string): void {
    this.cache.delete(name);
  }

  // ============================================================================
  // Private Methods
  // ============================================================================

  /**
   * Fetch with timeout and error handling
   */
  private async fetch(url: string): Promise<Response> {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), this.timeout);

    try {
      const response = await fetch(url, {
        headers: this.headers,
        signal: controller.signal,
      });

      return response;
    } catch (error: any) {
      if (error.name === 'AbortError') {
        throw new Error(`Request timeout for ${url}`);
      }
      throw error;
    } finally {
      clearTimeout(timeoutId);
    }
  }

  /**
   * Encode package name for URL (handle scoped packages)
   */
  private encodePackageName(name: string): string {
    // Scoped packages: @scope/name -> @scope%2Fname
    return name.replace('/', '%2F');
  }
}

// ============================================================================
// Module Exports
// ============================================================================

export function createRegistry(options?: RegistryOptions): NpmRegistry {
  return new NpmRegistry(options);
}

export function createNpmRegistryModule(): any {
  return {
    NpmRegistry,
    createRegistry,
    DEFAULT_BASE_URL,
  };
}
