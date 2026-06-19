/**
 * Package Installer
 *
 * Installs npm packages to the virtual filesystem.
 * Handles dependency resolution, tarball download/extraction,
 * and package.json generation.
 */

import { NpmRegistry } from './registry';
import { DependencyResolver } from './resolver';
import { extractTarball } from './tar';
import type { InstallOptions, InstallResult, InstallError, InstalledPackage, ResolvedPackage } from './types';

// ============================================================================
// PackageInstaller
// ============================================================================

export class PackageInstaller {
  private fs: any;
  private basePath: string;
  private registry: NpmRegistry;
  private resolver: DependencyResolver;
  private concurrency: number;
  private installed: InstalledPackage[];
  private errors: InstallError[];
  private startTime: number;

  constructor(options?: {
    fs?: any;
    basePath?: string;
    registry?: NpmRegistry;
    resolver?: DependencyResolver;
    concurrency?: number;
  }) {
    this.fs = options?.fs;
    this.basePath = options?.basePath ?? '/';
    this.registry = options?.registry ?? new NpmRegistry();
    this.resolver = options?.resolver ?? new DependencyResolver(this.registry);
    this.concurrency = options?.concurrency ?? 5;
    this.installed = [];
    this.errors = [];
    this.startTime = 0;
  }

  // ============================================================================
  // Public API
  // ============================================================================

  /**
   * Install a package with all its dependencies
   */
  async install(
    name: string,
    options?: InstallOptions
  ): Promise<InstallResult> {
    this.startTime = Date.now();
    this.installed = [];
    this.errors = [];

    const basePath = options?.basePath ?? this.basePath;
    const nodeModulesPath = this.joinPath(basePath, 'node_modules');

    // Ensure node_modules directory exists
    this.ensureDirectory(nodeModulesPath);

    try {
      // Resolve the package and all dependencies
      const resolved = await this.resolver.resolve(name, options?.version ?? 'latest', {
        includeDev: options?.devDependencies ?? false,
        includePeer: options?.peerDependencies ?? false,
        includeOptional: options?.optionalDependencies ?? true,
      });

      // Get all resolved packages
      const allPackages = this.resolver.getResolved();

      // Install all packages
      await this.installPackages(allPackages, nodeModulesPath);

      // Generate root package.json if installing to basePath
      if (basePath === this.basePath) {
        this.updateRootPackageJson(basePath, name, resolved.version);
      }

      return {
        installed: this.installed,
        errors: [...this.errors, ...this.resolver.getErrors().map(e => ({
          package: e.package,
          error: e.error,
        }))],
        duration: Date.now() - this.startTime,
      };
    } catch (error: any) {
      this.errors.push({
        package: name,
        error: error.message,
      });

      return {
        installed: this.installed,
        errors: this.errors,
        duration: Date.now() - this.startTime,
      };
    }
  }

  /**
   * Install from a package.json file
   */
  async installFromPackageJson(
    packageJsonPath: string,
    options?: InstallOptions
  ): Promise<InstallResult> {
    this.startTime = Date.now();
    this.installed = [];
    this.errors = [];

    const basePath = options?.basePath ?? this.dirname(packageJsonPath);
    const nodeModulesPath = this.joinPath(basePath, 'node_modules');

    // Ensure node_modules directory exists
    this.ensureDirectory(nodeModulesPath);

    try {
      // Read package.json
      const packageJsonContent = this.fs.readFileSync(packageJsonPath, 'utf-8');
      const packageJson = JSON.parse(packageJsonContent);

      // Get dependencies
      const dependencies = packageJson.dependencies || {};
      const devDependencies = options?.devDependencies ? (packageJson.devDependencies || {}) : {};

      // Merge dependencies
      const allDeps = { ...dependencies, ...devDependencies };

      // Resolve and install each dependency
      for (const [name, range] of Object.entries(allDeps)) {
        try {
          await this.install(name, {
            ...options,
            version: range as string,
            basePath: nodeModulesPath,
          });
        } catch (error: any) {
          this.errors.push({
            package: name,
            error: error.message,
          });
        }
      }

      return {
        installed: this.installed,
        errors: this.errors,
        duration: Date.now() - this.startTime,
      };
    } catch (error: any) {
      this.errors.push({
        package: 'package.json',
        error: error.message,
      });

      return {
        installed: this.installed,
        errors: this.errors,
        duration: Date.now() - this.startTime,
      };
    }
  }

  /**
   * Install a list of packages
   */
  async installMultiple(
    packages: Array<{ name: string; version?: string }>,
    options?: InstallOptions
  ): Promise<InstallResult> {
    this.startTime = Date.now();
    this.installed = [];
    this.errors = [];

    const basePath = options?.basePath ?? this.basePath;
    const nodeModulesPath = this.joinPath(basePath, 'node_modules');

    // Ensure node_modules directory exists
    this.ensureDirectory(nodeModulesPath);

    // Install each package
    for (const pkg of packages) {
      try {
        await this.install(pkg.name, {
          ...options,
          version: pkg.version ?? 'latest',
          basePath: nodeModulesPath,
        });
      } catch (error: any) {
        this.errors.push({
          package: pkg.name,
          error: error.message,
        });
      }
    }

    return {
      installed: this.installed,
      errors: this.errors,
      duration: Date.now() - this.startTime,
    };
  }

  // ============================================================================
  // Private Methods
  // ============================================================================

  /**
   * Install all resolved packages
   */
  private async installPackages(
    packages: Map<string, ResolvedPackage>,
    nodeModulesPath: string
  ): Promise<void> {
    // Convert to array for parallel processing
    const packageList = Array.from(packages.values());

    // Install in batches to limit concurrency
    for (let i = 0; i < packageList.length; i += this.concurrency) {
      const batch = packageList.slice(i, i + this.concurrency);
      const promises = batch.map(pkg => this.installPackage(pkg, nodeModulesPath));
      await Promise.all(promises);
    }
  }

  /**
   * Install a single package
   */
  private async installPackage(
    pkg: ResolvedPackage,
    nodeModulesPath: string
  ): Promise<void> {
    const packagePath = this.joinPath(nodeModulesPath, pkg.name);

    // Check if already installed
    if (this.isPackageInstalled(packagePath, pkg.version)) {
      this.installed.push({
        name: pkg.name,
        version: pkg.version,
        path: packagePath,
      });
      return;
    }

    try {
      // Download tarball
      const tarballData = await this.registry.downloadTarball(pkg.name, pkg.version);

      // Extract to virtual filesystem
      extractTarball(tarballData, packagePath, this.fs);

      // Ensure package.json exists with correct metadata
      this.ensurePackageJson(packagePath, pkg);

      // Record installation
      this.installed.push({
        name: pkg.name,
        version: pkg.version,
        path: packagePath,
      });
    } catch (error: any) {
      this.errors.push({
        package: pkg.name,
        version: pkg.version,
        error: error.message,
      });
    }
  }

  /**
   * Check if a package is already installed with the correct version
   */
  private isPackageInstalled(packagePath: string, version: string): boolean {
    try {
      const packageJsonPath = this.joinPath(packagePath, 'package.json');
      const content = this.fs.readFileSync(packageJsonPath, 'utf-8');
      const packageJson = JSON.parse(content);
      return packageJson.version === version;
    } catch (e) {
      return false;
    }
  }

  /**
   * Ensure package.json exists with correct metadata
   */
  private ensurePackageJson(packagePath: string, pkg: ResolvedPackage): void {
    const packageJsonPath = this.joinPath(packagePath, 'package.json');

    try {
      // Check if package.json already exists
      const existing = this.fs.readFileSync(packageJsonPath, 'utf-8');
      const existingJson = JSON.parse(existing);

      // Update if missing fields
      if (!existingJson.name) existingJson.name = pkg.name;
      if (!existingJson.version) existingJson.version = pkg.version;
      if (!existingJson.main && pkg.main) existingJson.main = pkg.main;

      this.fs.writeFileSync(packageJsonPath, JSON.stringify(existingJson, null, 2));
    } catch (e) {
      // Create new package.json
      const packageJson = {
        name: pkg.name,
        version: pkg.version,
        description: pkg.description,
        main: pkg.main || 'index.js',
        module: pkg.module,
        browser: pkg.browser,
        dependencies: pkg.dependencies,
      };

      this.fs.writeFileSync(packageJsonPath, JSON.stringify(packageJson, null, 2));
    }
  }

  /**
   * Update root package.json with installed dependency
   */
  private updateRootPackageJson(
    basePath: string,
    name: string,
    version: string
  ): void {
    const packageJsonPath = this.joinPath(basePath, 'package.json');

    try {
      let packageJson: any = {};

      try {
        const content = this.fs.readFileSync(packageJsonPath, 'utf-8');
        packageJson = JSON.parse(content);
      } catch (e) {
        // Create new package.json
        packageJson = {
          name: 'vtp-project',
          version: '1.0.0',
          private: true,
        };
      }

      // Ensure dependencies section exists
      if (!packageJson.dependencies) {
        packageJson.dependencies = {};
      }

      // Update dependency version
      packageJson.dependencies[name] = `^${version}`;

      this.fs.writeFileSync(packageJsonPath, JSON.stringify(packageJson, null, 2));
    } catch (e) {
      // Ignore errors updating root package.json
    }
  }

  /**
   * Ensure a directory exists
   */
  private ensureDirectory(path: string): void {
    try {
      this.fs.mkdirSync(path, { recursive: true });
    } catch (e) {
      // Directory might already exist
    }
  }

  /**
   * Join path segments
   */
  private joinPath(...segments: string[]): string {
    return segments
      .map((s, i) => {
        if (i === 0) return s.replace(/\/+$/, '');
        return s.replace(/^\/+|\/+$/g, '');
      })
      .filter(s => s)
      .join('/');
  }

  /**
   * Get directory name from path
   */
  private dirname(path: string): string {
    const parts = path.split('/');
    parts.pop();
    return parts.join('/') || '/';
  }
}

// ============================================================================
// Module Exports
// ============================================================================

export function createInstaller(options?: {
  fs?: any;
  basePath?: string;
  registry?: NpmRegistry;
  resolver?: DependencyResolver;
  concurrency?: number;
}): PackageInstaller {
  return new PackageInstaller(options);
}

export function createInstallerModule(): any {
  return {
    PackageInstaller,
    createInstaller,
  };
}
