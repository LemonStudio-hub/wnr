/**
 * Terminal page
 *
 * Full-screen terminal emulator
 */

<script lang="ts">
  import { onMount } from 'svelte';
  import Terminal from '$components/Terminal.svelte';

  let mounted = false;

  onMount(() => {
    mounted = true;
  });
</script>

<svelte:head>
  <title>Terminal - VTP Browser</title>
  <meta name="description" content="Linux-style terminal emulator for VTP Browser" />
</svelte:head>

{#if mounted}
  <div class="terminal-page">
    <div class="terminal-header">
      <div class="terminal-dots">
        <span class="dot red"></span>
        <span class="dot yellow"></span>
        <span class="dot green"></span>
      </div>
      <div class="terminal-title">vtp-browser — bash — 80×24</div>
      <div class="terminal-actions">
        <a href="/" class="back-button">← Back to Dashboard</a>
      </div>
    </div>
    <div class="terminal-body">
      <Terminal height="calc(100vh - 48px)" />
    </div>
  </div>
{/if}

<style>
  .terminal-page {
    width: 100%;
    height: 100vh;
    display: flex;
    flex-direction: column;
    background: #0a0a1a;
  }

  .terminal-header {
    display: flex;
    align-items: center;
    height: 48px;
    padding: 0 16px;
    background: rgba(0, 0, 0, 0.3);
    border-bottom: 1px solid rgba(0, 255, 136, 0.1);
  }

  .terminal-dots {
    display: flex;
    gap: 8px;
  }

  .dot {
    width: 12px;
    height: 12px;
    border-radius: 50%;
  }

  .dot.red {
    background: #ff5f57;
  }

  .dot.yellow {
    background: #febc2e;
  }

  .dot.green {
    background: #28c840;
  }

  .terminal-title {
    flex: 1;
    text-align: center;
    color: #888;
    font-size: 14px;
    font-family: monospace;
  }

  .terminal-actions {
    display: flex;
    align-items: center;
  }

  .back-button {
    color: #00ff88;
    text-decoration: none;
    font-size: 14px;
    padding: 4px 12px;
    border-radius: 4px;
    border: 1px solid rgba(0, 255, 136, 0.3);
    transition: all 0.2s ease;
  }

  .back-button:hover {
    background: rgba(0, 255, 136, 0.1);
    border-color: rgba(0, 255, 136, 0.5);
  }

  .terminal-body {
    flex: 1;
    overflow: hidden;
  }
</style>
