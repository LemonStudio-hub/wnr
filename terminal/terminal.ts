/**
 * xterm.js terminal integration
 */

import { Terminal } from '@xterm/xterm';
import { FitAddon } from '@xterm/addon-fit';
import { WebLinksAddon } from '@xterm/addon-web-links';
import { Shell } from './shell';
import type { ShellOptions } from './types';

// ============================================================================
// Terminal Theme
// ============================================================================

const THEME = {
  background: '#0a0a1a',
  foreground: '#e6e6e6',
  cursor: '#00ff88',
  cursorAccent: '#0a0a1a',
  selectionBackground: '#00ff8833',
  selectionForeground: '#e6e6e6',
  black: '#0a0a1a',
  red: '#ff5555',
  green: '#00ff88',
  yellow: '#f1fa8c',
  blue: '#6272a4',
  magenta: '#ff79c6',
  cyan: '#8be9fd',
  white: '#e6e6e6',
  brightBlack: '#6272a4',
  brightRed: '#ff6e6e',
  brightGreen: '#69ff94',
  brightYellow: '#ffffa5',
  brightBlue: '#d6acff',
  brightMagenta: '#ff92df',
  brightCyan: '#a4ffff',
  brightWhite: '#ffffff',
};

// ============================================================================
// TerminalApp
// ============================================================================

export class TerminalApp {
  terminal: Terminal;
  shell: Shell;
  fitAddon: FitAddon;
  container: HTMLElement;
  private inputBuffer: string = '';
  private cursorPosition: number = 0;
  private isProcessing: boolean = false;
  private promptLength: number = 0;

  constructor(container: HTMLElement, options: ShellOptions) {
    this.container = container;

    // Create terminal
    this.terminal = new Terminal({
      theme: THEME,
      fontFamily: '"JetBrains Mono", "Fira Code", "Cascadia Code", Menlo, Monaco, "Courier New", monospace',
      fontSize: 14,
      lineHeight: 1.2,
      cursorBlink: true,
      cursorStyle: 'block',
      scrollback: 10000,
      tabStopWidth: 4,
      allowTransparency: true,
    });

    // Add addons
    this.fitAddon = new FitAddon();
    this.terminal.loadAddon(this.fitAddon);
    this.terminal.loadAddon(new WebLinksAddon());

    // Create shell
    this.shell = new Shell({
      ...options,
      cols: this.terminal.cols,
      rows: this.terminal.rows,
    });
  }

  // ============================================================================
  // Initialization
  // ============================================================================

  init(): void {
    // Open terminal in container
    this.terminal.open(this.container);

    // Fit to container
    this.fit();

    // Set up event handlers
    this.setupEventHandlers();

    // Show welcome message
    this.showWelcome();

    // Show prompt
    this.showPrompt();
  }

  private showWelcome(): void {
    this.write('\x1b[1;32m');
    this.write('╔═══════════════════════════════════════════════════════════════╗\n');
    this.write('║                    VTP Browser Terminal                      ║\n');
    this.write('║                   Linux-style Shell v1.0                     ║\n');
    this.write('╚═══════════════════════════════════════════════════════════════╝\n');
    this.write('\x1b[0m');
    this.write('\n');
    this.write('Type \x1b[1;33mhelp\x1b[0m for available commands, \x1b[1;33mexit\x1b[0m to close.\n');
    this.write('\n');
  }

  // ============================================================================
  // Event Handlers
  // ============================================================================

  private setupEventHandlers(): void {
    // Handle user input
    this.terminal.onData((data: string) => {
      this.handleInput(data);
    });

    // Handle resize
    this.terminal.onResize(({ cols, rows }) => {
      this.shell.ctx.cols = cols;
      this.shell.ctx.rows = rows;
    });
  }

  private handleInput(data: string): void {
    if (this.isProcessing) return;

    const code = data.charCodeAt(0);

    // Handle special keys
    switch (code) {
      case 13: // Enter
        this.handleEnter();
        break;
      case 127: // Backspace
      case 8: // Backspace (alternative)
        this.handleBackspace();
        break;
      case 9: // Tab
        this.handleTab();
        break;
      case 27: // Escape sequence
        this.handleEscapeSequence(data);
        break;
      case 3: // Ctrl+C
        this.handleCtrlC();
        break;
      case 4: // Ctrl+D
        this.handleCtrlD();
        break;
      case 12: // Ctrl+L
        this.handleCtrlL();
        break;
      case 1: // Ctrl+A
        this.handleCtrlA();
        break;
      case 5: // Ctrl+E
        this.handleCtrlE();
        break;
      case 11: // Ctrl+K
        this.handleCtrlK();
        break;
      case 21: // Ctrl+U
        this.handleCtrlU();
        break;
      case 23: // Ctrl+W
        this.handleCtrlW();
        break;
      default:
        // Handle printable characters
        if (code >= 32) {
          this.handlePrintable(data);
        }
        break;
    }
  }

  private handleEnter(): void {
    this.write('\r\n');

    if (this.inputBuffer.trim()) {
      this.executeCommand(this.inputBuffer);
    } else {
      this.showPrompt();
    }

    this.inputBuffer = '';
    this.cursorPosition = 0;
  }

  private handleBackspace(): void {
    if (this.cursorPosition > 0) {
      // Remove character before cursor
      this.inputBuffer =
        this.inputBuffer.slice(0, this.cursorPosition - 1) +
        this.inputBuffer.slice(this.cursorPosition);
      this.cursorPosition--;

      // Redraw line
      this.redrawLine();
    }
  }

  private handleTab(): void {
    const { completions, commonPrefix } = this.shell.complete(this.inputBuffer);

    if (completions.length === 0) {
      // No completions
      return;
    }

    if (completions.length === 1) {
      // Single completion - insert it
      const completion = completions[0];
      const lastSpace = this.inputBuffer.lastIndexOf(' ');
      const prefix = lastSpace >= 0 ? this.inputBuffer.slice(0, lastSpace + 1) : '';
      const newInput = prefix + completion;

      this.inputBuffer = newInput;
      this.cursorPosition = this.inputBuffer.length;
      this.redrawLine();
    } else {
      // Multiple completions - show them
      this.write('\r\n');
      this.write(completions.join('  '));
      this.write('\r\n');
      this.showPrompt();
      this.write(this.inputBuffer);

      // Insert common prefix
      if (commonPrefix) {
        const lastSpace = this.inputBuffer.lastIndexOf(' ');
        const prefix = lastSpace >= 0 ? this.inputBuffer.slice(0, lastSpace + 1) : '';
        const currentWord = lastSpace >= 0 ? this.inputBuffer.slice(lastSpace + 1) : this.inputBuffer;

        if (commonPrefix.length > currentWord.length) {
          this.inputBuffer = prefix + commonPrefix;
          this.cursorPosition = this.inputBuffer.length;
          this.redrawLine();
        }
      }
    }
  }

  private handleEscapeSequence(data: string): void {
    if (data.length === 1) return;

    // Parse escape sequence
    switch (data.slice(1)) {
      case '[A': // Up arrow
        this.handleUpArrow();
        break;
      case '[B': // Down arrow
        this.handleDownArrow();
        break;
      case '[C': // Right arrow
        this.handleRightArrow();
        break;
      case '[D': // Left arrow
        this.handleLeftArrow();
        break;
      case '[H': // Home
        this.handleCtrlA();
        break;
      case '[F': // End
        this.handleCtrlE();
        break;
      case '[3~': // Delete
        this.handleDelete();
        break;
    }
  }

  private handleUpArrow(): void {
    const prev = this.shell.historyUp();
    if (prev !== null) {
      this.inputBuffer = prev;
      this.cursorPosition = this.inputBuffer.length;
      this.redrawLine();
    }
  }

  private handleDownArrow(): void {
    const next = this.shell.historyDown();
    if (next !== null) {
      this.inputBuffer = next;
      this.cursorPosition = this.inputBuffer.length;
      this.redrawLine();
    } else {
      this.inputBuffer = '';
      this.cursorPosition = 0;
      this.redrawLine();
    }
  }

  private handleRightArrow(): void {
    if (this.cursorPosition < this.inputBuffer.length) {
      this.cursorPosition++;
      this.terminal.write('\x1b[C');
    }
  }

  private handleLeftArrow(): void {
    if (this.cursorPosition > 0) {
      this.cursorPosition--;
      this.terminal.write('\x1b[D');
    }
  }

  private handleDelete(): void {
    if (this.cursorPosition < this.inputBuffer.length) {
      this.inputBuffer =
        this.inputBuffer.slice(0, this.cursorPosition) +
        this.inputBuffer.slice(this.cursorPosition + 1);
      this.redrawLine();
    }
  }

  private handleCtrlC(): void {
    this.write('^C\r\n');
    this.inputBuffer = '';
    this.cursorPosition = 0;
    this.showPrompt();
  }

  private handleCtrlD(): void {
    if (this.inputBuffer.length === 0) {
      // EOF - could exit shell
      this.write('\r\n');
    }
  }

  private handleCtrlL(): void {
    // Clear screen
    this.terminal.clear();
    this.showPrompt();
    this.write(this.inputBuffer);
  }

  private handleCtrlA(): void {
    // Move to beginning of line
    while (this.cursorPosition > 0) {
      this.cursorPosition--;
      this.terminal.write('\x1b[D');
    }
  }

  private handleCtrlE(): void {
    // Move to end of line
    while (this.cursorPosition < this.inputBuffer.length) {
      this.cursorPosition++;
      this.terminal.write('\x1b[C');
    }
  }

  private handleCtrlK(): void {
    // Delete to end of line
    this.inputBuffer = this.inputBuffer.slice(0, this.cursorPosition);
    this.redrawLine();
  }

  private handleCtrlU(): void {
    // Delete to beginning of line
    this.inputBuffer = this.inputBuffer.slice(this.cursorPosition);
    this.cursorPosition = 0;
    this.redrawLine();
  }

  private handleCtrlW(): void {
    // Delete word before cursor
    const before = this.inputBuffer.slice(0, this.cursorPosition);
    const after = this.inputBuffer.slice(this.cursorPosition);

    // Find last word boundary
    const match = before.match(/\S+\s*$/);
    if (match) {
      const newBefore = before.slice(0, before.length - match[0].length);
      this.inputBuffer = newBefore + after;
      this.cursorPosition = newBefore.length;
      this.redrawLine();
    }
  }

  private handlePrintable(char: string): void {
    // Insert character at cursor position
    this.inputBuffer =
      this.inputBuffer.slice(0, this.cursorPosition) +
      char +
      this.inputBuffer.slice(this.cursorPosition);
    this.cursorPosition++;

    // Redraw line
    this.redrawLine();
  }

  // ============================================================================
  // Display
  // ============================================================================

  private redrawLine(): void {
    // Move to beginning of line (after prompt)
    this.terminal.write('\r\x1b[K');
    this.showPrompt();

    // Write the entire input buffer
    const beforeCursor = this.inputBuffer.slice(0, this.cursorPosition);
    const afterCursor = this.inputBuffer.slice(this.cursorPosition);

    this.terminal.write(beforeCursor);
    if (afterCursor) {
      this.terminal.write(afterCursor);
      // Move cursor back to correct position
      this.terminal.write(`\x1b[${afterCursor.length}D`);
    }
  }

  showPrompt(): void {
    const prompt = this.shell.getPrompt();
    this.promptLength = prompt.replace(/\x1b\[[0-9;]*m/g, '').length;
    this.terminal.write(prompt);
  }

  write(data: string): void {
    this.terminal.write(data);
  }

  writeln(data: string): void {
    this.terminal.write(data + '\r\n');
  }

  // ============================================================================
  // Command Execution
  // ============================================================================

  private async executeCommand(input: string): Promise<void> {
    this.isProcessing = true;

    try {
      const result = await this.shell.execute(input);

      if (result.stdout) {
        this.write(result.stdout);
      }

      if (result.stderr) {
        // Write stderr in red
        this.write('\x1b[1;31m' + result.stderr + '\x1b[0m');
      }
    } catch (error: any) {
      this.write(`\x1b[1;31mError: ${error.message}\x1b[0m\r\n`);
    }

    this.isProcessing = false;
    this.showPrompt();
  }

  // ============================================================================
  // Lifecycle
  // ============================================================================

  fit(): void {
    try {
      this.fitAddon.fit();
    } catch (e) {
      // Ignore fit errors
    }
  }

  dispose(): void {
    this.terminal.dispose();
  }

  focus(): void {
    this.terminal.focus();
  }

  clear(): void {
    this.terminal.clear();
  }
}

// ============================================================================
// Factory
// ============================================================================

export function createTerminal(container: HTMLElement, options: ShellOptions): TerminalApp {
  return new TerminalApp(container, options);
}
