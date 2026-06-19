/**
 * Terminal component
 *
 * xterm.js-based terminal emulator with Linux-style shell
 */

<script lang="ts">
  import { onMount, onDestroy } from 'svelte';
  import '@xterm/xterm/css/xterm.css';

  export let height: string = '100%';

  let container: HTMLElement;
  let terminalApp: TerminalApp | null = null;
  let fs: any = null;

  onMount(async () => {
    // Dynamically import BrowserFS to avoid SSR issues
    const { initFilesystem } = await import('$lib/wasi-polyfill/filesystem');
    fs = await initFilesystem('memory');

    // Create terminal
    const { createTerminal } = await import('$lib/terminal');
    terminalApp = createTerminal(container, {
      fs,
      cwd: '/',
      user: 'user',
      hostname: 'vtp-browser',
    });

    // Initialize terminal
    terminalApp.init();

    // Handle window resize
    const handleResize = () => {
      terminalApp?.fit();
    };
    window.addEventListener('resize', handleResize);

    return () => {
      window.removeEventListener('resize', handleResize);
    };
  });

  onDestroy(() => {
    terminalApp?.dispose();
    terminalApp = null;
  });
</script>

<div
  class="terminal-wrapper"
  style="height: {height};"
>
  <div class="terminal-container" bind:this={container}></div>
</div>

<style>
  .terminal-wrapper {
    width: 100%;
    overflow: hidden;
    border-radius: 8px;
    border: 1px solid rgba(0, 255, 136, 0.2);
    background: #0a0a1a;
  }

  .terminal-container {
    width: 100%;
    height: 100%;
    padding: 8px;
  }

  /* xterm.js overrides */
  :global(.xterm) {
    padding: 0;
  }

  :global(.xterm-viewport) {
    overflow-y: auto !important;
  }

  :global(.xterm-viewport::-webkit-scrollbar) {
    width: 8px;
  }

  :global(.xterm-viewport::-webkit-scrollbar-track) {
    background: #0a0a1a;
  }

  :global(.xterm-viewport::-webkit-scrollbar-thumb) {
    background: rgba(0, 255, 136, 0.3);
    border-radius: 4px;
  }

  :global(.xterm-viewport::-webkit-scrollbar-thumb:hover) {
    background: rgba(0, 255, 136, 0.5);
  }
</style>
