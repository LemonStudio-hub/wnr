/**
 * Virtual Server Service Worker Module
 *
 * Handles fetch interception for in-browser HTTP servers.
 * This module is imported by the main service worker (sw.js)
 * and registers a route for requests destined for virtual servers.
 */

const VIRTUAL_SERVER_PREFIX = '/__vtp_server__';

/**
 * Register the virtual server route with Workbox
 * @param {Object} workbox - The workbox routing module
 */
export function registerVirtualServerRoute(workbox) {
  // Use Workbox's registerRoute for the virtual server prefix
  workbox.routing.registerRoute(
    ({ url }) => url.pathname.startsWith(VIRTUAL_SERVER_PREFIX),
    async ({ event }) => handleVirtualServerRequest(event.request)
  );
}

/**
 * Register a standalone fetch handler (without Workbox)
 * Call this if not using Workbox
 */
export function registerStandaloneHandler() {
  self.addEventListener('fetch', (event) => {
    const url = new URL(event.request.url);
    if (url.pathname.startsWith(VIRTUAL_SERVER_PREFIX)) {
      event.respondWith(handleVirtualServerRequest(event.request));
    }
  });
}

/**
 * Handle a virtual server request by forwarding it to the main thread
 * @param {Request} request - The original fetch request
 * @returns {Promise<Response>} - The response from the virtual server
 */
async function handleVirtualServerRequest(request) {
  // Get the first available client (main thread)
  const clients = await self.clients.matchAll({
    type: 'window',
    includeUncontrolled: true,
  });

  if (clients.length === 0) {
    return new Response(
      JSON.stringify({ error: 'No active client available' }),
      {
        status: 503,
        headers: { 'Content-Type': 'application/json' },
      }
    );
  }

  const client = clients[0];

  // Read the request body if present
  let body = undefined;
  if (request.method !== 'GET' && request.method !== 'HEAD') {
    try {
      body = await request.text();
    } catch (e) {
      // Body might not be available
    }
  }

  // Create a MessageChannel for the response
  const channel = new MessageChannel();

  // Create a promise that resolves when the response comes back
  const responsePromise = new Promise((resolve, reject) => {
    const timeoutId = setTimeout(() => {
      reject(new Error('Request timeout'));
    }, 30000);

    channel.port1.onmessage = (event) => {
      clearTimeout(timeoutId);

      const { status, headers, body: responseBody } = event.data;

      resolve(
        new Response(responseBody || '', {
          status: status || 200,
          headers: headers || {},
        })
      );
    };

    channel.port1.onmessageerror = (event) => {
      clearTimeout(timeoutId);
      reject(new Error('Message error'));
    };
  });

  // Send the request to the main thread
  client.postMessage(
    {
      type: 'VTP_SERVER_REQUEST',
      method: request.method,
      url: request.url,
      headers: Object.fromEntries(request.headers.entries()),
      body,
      requestId: generateRequestId(),
    },
    [channel.port2]
  );

  return responsePromise;
}

/**
 * Generate a unique request ID
 */
function generateRequestId() {
  return `req_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
}
