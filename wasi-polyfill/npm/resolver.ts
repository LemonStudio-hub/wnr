/**
 * Dependency Resolver
 *
 * Resolves npm package dependencies using the npm registry.
 * Uses semver for version range matching.
 * Handles deduplication and circular dependencies.
 */

import { satisfies, maxSatisfying, valid, coerce } from 'semver';
import { NpmRegistry } from './registry';
import type { ResolvedPackage, VersionMetadata } from './types';

// ============================================================================
// DependencyResolver
// ============================================================================

export class DependencyResolver {
  registry: NpmRegistry;
  resolved: Map<string, ResolvedPackage>;  // "name@version" -> package
  resolving: Set<string>;  // currently resolving (cycle detection)
  errors: Array<{ package: string; error: string }>;

  constructor(registry: NpmRegistry) {
    this.registry = registry;
    this.resolved = new Map();
    this.resolving = new Set();
    this.errors = [];
  }

  // ============================================================================
  // Public API
  // ============================================================================

  /**
   * Resolve a package and all its dependencies
   */
  async resolve(
    name: string,
    versionRange: string,
    options?: {
      includeDev?: boolean;
      includePeer?: boolean;
      includeOptional?: boolean;
    }
  ): Promise<ResolvedPackage> {
    const key = `${name}@${versionRange}`;

    // Check if already resolved (deduplication)
    const existing = this.findResolved(name, versionRange);
    if (existing) {
      return existing;
    }

    // Check for circular dependencies
    if (this.resolving.has(key)) {
      // Return a placeholder to break the cycle
      return {
        name,
        version: versionRange,
        dependencies: {},
        dist: { tarball: '', shasum: '' },
      };
    }

    this.resolving.add(key);

    try {
      // Get package metadata
      const metadata = await this.registry.getPackage(name);

      // Find the best version matching the range
      const version = await this.resolveVersion(name, versionRange, metadata);
      if (!version) {
        throw new Error(`No version of ${name} satisfies range ${versionRange}`);
      }

      // Get version metadata
      const versionMetadata = metadata.versions[version];
      if (!versionMetadata) {
        throw new Error(`Version ${version} not found for package ${name}`);
      }

      // Create resolved package
      const resolved: ResolvedPackage = {
        name,
        version,
        description: versionMetadata.description,
        dependencies: versionMetadata.dependencies || {},
        dist: {
          tarball: versionMetadata.dist.tarball,
          shasum: versionMetadata.dist.shasum,
          integrity: versionMetadata.dist.integrity,
        },
        main: versionMetadata.main,
        module: versionMetadata.module,
        browser: versionMetadata.browser as any,
      };

      // Store in resolved map
      const resolvedKey = `${name}@${version}`;
      this.resolved.set(resolvedKey, resolved);

      // Resolve dependencies recursively
      const depEntries = Object.entries(resolved.dependencies);
      const resolvedDeps: Record<string, string> = {};

      for (const [depName, depRange] of depEntries) {
        try {
          const dep = await this.resolve(depName, depRange, options);
          resolvedDeps[depName] = dep.version;
        } catch (error: any) {
          this.errors.push({
            package: depName,
            error: error.message,
          });
        }
      }

      // Resolve optional dependencies
      if (options?.includeOptional && versionMetadata.optionalDependencies) {
        for (const [depName, depRange] of Object.entries(versionMetadata.optionalDependencies)) {
          try {
            const dep = await this.resolve(depName, depRange, options);
            resolvedDeps[depName] = dep.version;
          } catch (error: any) {
            // Optional dependencies can fail silently
            this.errors.push({
              package: depName,
              error: `Optional dependency failed: ${error.message}`,
            });
          }
        }
      }

      // Resolve peer dependencies
      if (options?.includePeer && versionMetadata.peerDependencies) {
        for (const [depName, depRange] of Object.entries(versionMetadata.peerDependencies)) {
          try {
            const dep = await this.resolve(depName, depRange, options);
            resolvedDeps[depName] = dep.version;
          } catch (error: any) {
            this.errors.push({
              package: depName,
              error: `Peer dependency failed: ${error.message}`,
            });
          }
        }
      }

      // Update resolved dependencies
      resolved.dependencies = resolvedDeps;

      return resolved;
    } finally {
      this.resolving.delete(key);
    }
  }

  /**
   * Resolve a version from a package metadata
   */
  async resolveVersion(
    name: string,
    range: string,
    metadata?: any
  ): Promise<string | null> {
    if (!metadata) {
      metadata = await this.registry.getPackage(name);
    }

    const versions = Object.keys(metadata.versions);

    // Handle dist-tags
    if (metadata['dist-tags'][range]) {
      return metadata['dist-tags'][range];
    }

    // Handle exact version
    if (valid(range)) {
      return range;
    }

    // Handle coerced version (e.g., "1" -> "1.0.0")
    const coerced = coerce(range);
    if (coerced && valid(coerced.version)) {
      if (versions.includes(coerced.version)) {
        return coerced.version;
      }
    }

    // Use semver maxSatisfying to find the best version
    const bestVersion = maxSatisfying(versions, range);
    return bestVersion;
  }

  /**
   * Check if a version satisfies a range
   */
  satisfies(version: string, range: string): boolean {
    return satisfies(version, range);
  }

  /**
   * Get all resolved packages
   */
  getResolved(): Map<string, ResolvedPackage> {
    return new Map(this.resolved);
  }

  /**
   * Get resolution errors
   */
  getErrors(): Array<{ package: string; error: string }> {
    return [...this.errors];
  }

  /**
   * Check if a package is already resolved
   */
  isResolved(name: string, version?: string): boolean {
    if (version) {
      return this.resolved.has(`${name}@${version}`);
    }
    // Check if any version of the package is resolved
    for (const key of this.resolved.keys()) {
      if (key.startsWith(`${name}@`)) {
        return true;
      }
    }
    return false;
  }

  /**
   * Find a resolved package matching a version range
   * Returns the best match if found, null otherwise
   */
  findResolved(name: string, range: string): ResolvedPackage | null {
    // Find all resolved versions of this package
    const candidates: ResolvedPackage[] = [];
    for (const [key, pkg] of this.resolved) {
      if (key.startsWith(`${name}@`)) {
        candidates.push(pkg);
      }
    }

    // Find the best match
    for (const pkg of candidates) {
      if (this.satisfies(pkg.version, range)) {
        return pkg;
      }
    }

    return null;
  }

  /**
   * Clear the resolver state
   */
  clear(): void {
    this.resolved.clear();
    this.resolving.clear();
    this.errors = [];
  }
}

// ============================================================================
// Module Exports
// ============================================================================

export function createResolver(registry: NpmRegistry): DependencyResolver {
  return new DependencyResolver(registry);
}

export function createResolverModule(): any {
  return {
    DependencyResolver,
    createResolver,
  };
}
