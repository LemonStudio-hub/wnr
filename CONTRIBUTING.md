# Contributing to wnr-core

Thank you for your interest in contributing to wnr-core! This document provides guidelines and instructions for contributing.

## Table of Contents

- [Code of Conduct](#code-of-conduct)
- [Getting Started](#getting-started)
- [How to Contribute](#how-to-contribute)
- [Development Setup](#development-setup)
- [Coding Standards](#coding-standards)
- [Commit Messages](#commit-messages)
- [Pull Request Process](#pull-request-process)
- [Reporting Issues](#reporting-issues)

## Code of Conduct

Please be respectful and constructive in all interactions. We are committed to providing a welcoming and inclusive experience for everyone.

## Getting Started

1. **Fork** the repository on GitHub
2. **Clone** your fork locally:
   ```bash
   git clone https://github.com/<your-username>/wnr-core.git
   cd wnr-core
   ```
3. **Create a branch** for your changes:
   ```bash
   git checkout -b feature/your-feature-name
   ```
4. **Make your changes** and test them
5. **Push** to your fork and submit a Pull Request

## How to Contribute

### Reporting Bugs

- Use the GitHub Issues tracker
- Include a clear, descriptive title
- Describe the steps to reproduce the bug
- Include browser version, OS, and any relevant environment details
- Include error messages, console output, or screenshots if applicable

### Suggesting Features

- Open a GitHub Issue with the `enhancement` label
- Clearly describe the feature and its use case
- Explain why this feature would be useful to the project

### Submitting Code

- Bug fixes
- New features
- Documentation improvements
- Test coverage improvements
- Performance optimizations

## Development Setup

### Prerequisites

- Node.js 18 or later
- npm or yarn
- Rust toolchain (for WASI demos):
  ```bash
  curl --proto '=https' --tlsv1.2 -sSf https://sh.rustup.rs | sh
  rustup target add wasm32-wasip1
  ```

### Running Tests

```bash
# Core module polyfill tests
node test-core-modules.mjs

# Net/HTTP module tests
node test-net-http-modules.mjs

# npm package manager tests
node test-npm-package-manager.mjs
```

### Building the WASI Demo

```bash
# Compile the Rust WASI hello-world program
node build-wasi-demo.js

# Run it in Node.js
node run-wasi-demo.mjs
```

## Coding Standards

### TypeScript

- Use **TypeScript** for all new source code
- Enable strict mode in TypeScript configuration
- Use explicit type annotations for function parameters and return types
- Prefer `interface` over `type` for object shapes
- Use `const` assertions and literal types where appropriate

### Naming Conventions

- **Files**: `kebab-case.ts` (e.g., `module-loader.ts`, `service-worker-bridge.ts`)
- **Classes**: `PascalCase` (e.g., `ModuleLoader`, `EventEmitter`)
- **Functions**: `camelCase` (e.g., `createWasi`, `loadModule`)
- **Constants**: `UPPER_SNAKE_CASE` for true constants, `camelCase` for everything else
- **Interfaces**: `PascalCase` without `I` prefix (e.g., `WasiConfig`, not `IWasiConfig`)
- **Type parameters**: Single uppercase letter (`T`, `K`, `V`) or `PascalCase` for descriptive names

### Code Style

- Use 2 spaces for indentation
- Use single quotes for strings
- Use semicolons at the end of statements
- Use trailing commas in multi-line arrays and objects
- Maximum line length: 100 characters
- Use JSDoc comments for all public APIs

### Documentation

- Every exported function, class, and interface must have a JSDoc comment
- Include `@param` and `@returns` tags for functions
- Include `@example` blocks for complex APIs
- Keep comments up-to-date with code changes

### Example

```typescript
/**
 * Create a WASI instance configured for browser execution.
 *
 * @param config - Configuration options for the WASI instance
 * @returns A configured WASI instance ready to run WASM programs
 *
 * @example
 * ```typescript
 * const wasi = await createWasi({
 *   args: ['program', '--verbose'],
 *   env: { DEBUG: 'true' },
 *   fsBackend: 'memory',
 * });
 * ```
 */
export async function createWasi(config: WasiConfig = {}): Promise<WASI> {
  // Implementation
}
```

## Commit Messages

We follow the [Conventional Commits](https://www.conventionalcommits.org/) specification:

### Format

```
<type>(<scope>): <description>

[optional body]

[optional footer]
```

### Types

| Type | Description |
|------|-------------|
| `feat` | New feature |
| `fix` | Bug fix |
| `docs` | Documentation changes |
| `style` | Code style changes (formatting, semicolons, etc.) |
| `refactor` | Code refactoring without functionality changes |
| `test` | Adding or updating tests |
| `chore` | Build process, tooling, or dependency changes |
| `perf` | Performance improvements |

### Examples

```
feat(builtins): add crypto.createCipheriv support
fix(resolver): handle scoped packages in node_modules
docs(readme): update architecture diagram
test(npm): add dependency resolution edge case tests
refactor(module-loader): simplify circular dependency handling
```

## Pull Request Process

### Before Submitting

1. **Test your changes**: Run all existing tests and add new ones if needed
2. **Update documentation**: Ensure JSDoc comments and docs/ files are current
3. **Check code style**: Ensure your code follows the coding standards
4. **Rebase on main**: Keep your branch up-to-date with the main branch

### PR Description

Include the following in your PR description:

- **What** does this PR do?
- **Why** is this change needed?
- **How** does this change work?
- **Testing**: How was this tested?
- **Screenshots**: If applicable, include before/after screenshots

### Review Process

1. A maintainer will review your PR within 7 days
2. Address any requested changes
3. Once approved, a maintainer will merge your PR
4. Your contribution will be included in the next release

### PR Size

- Keep PRs focused and small when possible
- Large PRs should be broken into smaller, reviewable chunks
- Each PR should address a single concern

## Adding New Built-in Modules

To add a new Node.js built-in module polyfill:

1. Create a new file in `wasi-polyfill/builtins/` (e.g., `my-module.ts`)
2. Implement the module factory function:
   ```typescript
   export function createMyModule(): any {
     return {
       // Module implementation
     };
   }
   ```
3. Export it from `wasi-polyfill/builtins/index.ts`
4. Add it to the `createBuiltins()` function
5. Add tests in the appropriate test file
6. Update `docs/built-in-modules.md` with compatibility information

## Adding New Shell Commands

To add a new terminal command:

1. Choose the appropriate category in `terminal/commands/`:
   - `core.ts` — Shell builtins (cd, pwd, echo)
   - `filesystem.ts` — File operations (ls, cat, mkdir)
   - `text.ts` — Text processing (grep, head, tail)
   - `system.ts` — System info (uname, date, env)
   - `network.ts` — Network operations (curl, wget)
   - `package.ts` — Package management (npm)
2. Implement the command following the `CommandDefinition` interface
3. Export it from the category's barrel export
4. Add it to the `commands` array in the category file
5. Add tests and update documentation

## Questions?

If you have questions about contributing, feel free to:

- Open a GitHub Issue with the `question` label
- Start a discussion in the repository

Thank you for contributing to wnr-core! 🎉
