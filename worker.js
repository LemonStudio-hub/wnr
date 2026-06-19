// src/lib/worker/index.ts
var Session;
async function loadWasm() {
  const response = await fetch("/wasm/vtp_core.js");
  const wasmCode = await response.text();
  const blob = new Blob([wasmCode], { type: "application/javascript" });
  const blobUrl = URL.createObjectURL(blob);
  const wasmModule = await import(
    /* @vite-ignore */
    blobUrl
  );
  URL.revokeObjectURL(blobUrl);
  await wasmModule.default();
  Session = wasmModule.Session;
}
var session = null;
var isRunning = false;
var isPaused = false;
var startTime = 0;
var lastReportTime = 0;
var stepCount = 0;
var speed = 0;
var heartbeatInterval = null;
var lastHeartbeatTime = 0;
var heartbeatIntervalMs = 1e4;
self.onmessage = async (event) => {
  const { type, ...params } = event.data;
  switch (type) {
    case "start":
      await handleStart(params);
      break;
    case "pause":
      handlePause();
      break;
    case "resume":
      handleResume();
      break;
    case "stop":
      handleStop();
      break;
    case "setHeartbeatMode":
      handleSetHeartbeatMode(params);
      break;
    default:
      sendError("UNKNOWN_COMMAND", `Unknown command: ${type}`, false);
  }
};
async function handleStart(params) {
  try {
    const { seed, total, k, tau, checkpointInterval } = params;
    if (!seed || !total || !k || !tau || !checkpointInterval) {
      sendError("INVALID_PARAMS", "Missing required parameters", false);
      return;
    }
    if (!Session) {
      await loadWasm();
    }
    if (session) {
      session.free();
    }
    session = new Session(seed, total, k, tau, checkpointInterval);
    isRunning = true;
    isPaused = false;
    startTime = Date.now();
    lastReportTime = startTime;
    stepCount = 0;
    self.postMessage({
      type: "started",
      publicKey: session.public_key()
    });
    startHeartbeat();
    runMainLoop();
  } catch (error) {
    sendError("INIT_FAILED", `Failed to initialize session: ${error}`, true);
  }
}
function handlePause() {
  if (session && isRunning) {
    session.pause();
    isPaused = true;
    stopHeartbeat();
  }
}
function handleResume() {
  if (session && isRunning && isPaused) {
    session.resume();
    isPaused = false;
    startHeartbeat();
    runMainLoop();
  }
}
function handleStop() {
  isRunning = false;
  isPaused = false;
  stopHeartbeat();
  if (session) {
    session.free();
    session = null;
  }
  self.postMessage({ type: "stopped" });
}
async function runMainLoop() {
  const BATCH_SIZE = 1e3;
  const TIME_SLICE_MS = 50;
  const REPORT_INTERVAL_MS = 1e3;
  while (isRunning && !isPaused) {
    const loopStart = performance.now();
    try {
      if (!session) break;
      const result = session.run_batch(BATCH_SIZE);
      stepCount = session.state().step;
      const now = Date.now();
      const elapsed = (now - lastReportTime) / 1e3;
      if (elapsed >= REPORT_INTERVAL_MS / 1e3) {
        speed = (stepCount - (stepCount - BATCH_SIZE)) / elapsed;
        const progressMsg = {
          type: "progress",
          step: stepCount,
          speed,
          memoryUsage: getMemoryUsage()
        };
        self.postMessage(progressMsg);
        lastReportTime = now;
      }
      if (result === "Winner") {
        const checkpointData = session.get_checkpoint_data();
        const winnerMsg = {
          type: "winner",
          step: stepCount,
          proof: new Uint8Array(checkpointData)
        };
        self.postMessage(winnerMsg);
      }
      if (result === "Finished") {
        isRunning = false;
        self.postMessage({ type: "finished", step: stepCount });
        break;
      }
      if (result === "Error") {
        sendError("VDF_ERROR", "VDF computation error occurred", true);
      }
      const elapsed_ms = performance.now() - loopStart;
      if (elapsed_ms < TIME_SLICE_MS) {
        await sleep(TIME_SLICE_MS - elapsed_ms);
      }
    } catch (error) {
      sendError("COMPUTATION_ERROR", `Error during computation: ${error}`, true);
      await sleep(1e3);
    }
  }
}
function sendError(code, message, recoverable) {
  const errorMsg = {
    type: "error",
    code,
    message,
    recoverable
  };
  self.postMessage(errorMsg);
}
function getMemoryUsage() {
  const perf = performance;
  if (perf.memory && typeof perf.memory.usedJSHeapSize === "number") {
    return perf.memory.usedJSHeapSize;
  }
  return 0;
}
function startHeartbeat() {
  stopHeartbeat();
  lastHeartbeatTime = Date.now();
  heartbeatInterval = setInterval(() => {
    const now = Date.now();
    const drift = now - lastHeartbeatTime - heartbeatIntervalMs;
    const heartbeatMsg = {
      type: "heartbeat",
      timestamp: now,
      status: isPaused ? "paused" : "running",
      drift,
      interval: heartbeatIntervalMs
    };
    self.postMessage(heartbeatMsg);
    lastHeartbeatTime = now;
  }, heartbeatIntervalMs);
}
function stopHeartbeat() {
  if (heartbeatInterval) {
    clearInterval(heartbeatInterval);
    heartbeatInterval = null;
  }
}
function handleSetHeartbeatMode(params) {
  const newInterval = params.visible ? 1e4 : 3e4;
  if (newInterval !== heartbeatIntervalMs) {
    heartbeatIntervalMs = newInterval;
    if (isRunning && !isPaused) {
      startHeartbeat();
    }
  }
}
function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}
//# sourceMappingURL=worker.js.map
