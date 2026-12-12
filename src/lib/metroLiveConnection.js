// Ported from MetroGranadaApp/utils/metroLiveConnection.js. Keep fixes in sync with the app.
// Side effects (socket factory, fetch, timers) are injected so it can be unit-tested.
//
// Invariants:
// - At most one socket is "current". Handlers of any other socket are detached and the
//   socket is closed before a new one is created, so a superseded socket can never start
//   polling, schedule a reconnect, reset backoff, or deliver data.
// - At most one reconnect timer is pending.
// - Polling runs only while there is no open socket.

const WS_CONNECTING = 0;
const WS_OPEN = 1;

const DEFAULT_POLL_INTERVAL_MS = 15000;
const DEFAULT_MAX_BACKOFF_MS = 30000;
const BASE_BACKOFF_MS = 1000;

export function createMetroLiveConnection({
  wsUrl,
  pollUrl,
  createSocket,
  fetchJson,
  setTimeout,
  clearTimeout,
  setInterval,
  clearInterval,
  onArrivals,
  onStale,
  pollIntervalMs = DEFAULT_POLL_INTERVAL_MS,
  maxBackoffMs = DEFAULT_MAX_BACKOFF_MS,
}) {
  let current = null;
  let reconnectTimer = null;
  let pollTimer = null;
  let retryCount = 0;
  let stopped = false;

  function detachAndClose(socket) {
    if (!socket) return;
    socket.onopen = null;
    socket.onmessage = null;
    socket.onerror = null;
    socket.onclose = null;
    try {
      socket.close();
    } catch {
      // Already closed or never opened; nothing else to release.
    }
  }

  function clearReconnect() {
    if (reconnectTimer !== null) {
      clearTimeout(reconnectTimer);
      reconnectTimer = null;
    }
  }

  function stopPolling() {
    if (pollTimer !== null) {
      clearInterval(pollTimer);
      pollTimer = null;
    }
  }

  function pollOnce() {
    const timerAtStart = pollTimer;
    let request;
    try {
      request = Promise.resolve(fetchJson(pollUrl));
    } catch (err) {
      request = Promise.reject(err);
    }
    request
      .then((arrivals) => {
        // Drop late results once polling was stopped (socket opened, background, stop()).
        if (stopped || pollTimer === null || pollTimer !== timerAtStart) return;
        onArrivals(arrivals);
      })
      .catch(() => {
        // Keep the last data on screen rather than flashing an error.
      });
  }

  function startPolling() {
    if (stopped || pollTimer !== null) return;
    pollTimer = setInterval(pollOnce, pollIntervalMs);
    pollOnce();
  }

  function scheduleReconnect() {
    if (stopped) return;
    clearReconnect();
    const delay = Math.min(BASE_BACKOFF_MS * 2 ** retryCount, maxBackoffMs);
    retryCount += 1;
    reconnectTimer = setTimeout(() => {
      reconnectTimer = null;
      connect();
    }, delay);
  }

  function handleFrame(data) {
    let msg;
    try {
      msg = JSON.parse(data);
    } catch {
      return; // Ignore malformed frames.
    }
    if (msg && msg.type === "snapshot" && Array.isArray(msg.arrivals)) {
      onArrivals(msg.arrivals);
    } else if (msg && msg.type === "stale") {
      onStale();
    }
  }

  function connect() {
    if (stopped) return;
    clearReconnect();
    detachAndClose(current);
    current = null;

    let socket;
    try {
      socket = createSocket(wsUrl);
    } catch {
      startPolling();
      scheduleReconnect();
      return;
    }
    current = socket;

    socket.onopen = () => {
      if (socket !== current) return;
      retryCount = 0;
      stopPolling();
    };
    socket.onmessage = (event) => {
      if (socket !== current) return;
      handleFrame(event.data);
    };
    socket.onerror = () => {
      // onclose follows and handles fallback + reconnect.
    };
    socket.onclose = () => {
      if (socket !== current) return;
      current = null;
      startPolling();
      scheduleReconnect();
    };
  }

  function isAlive(socket) {
    return (
      socket !== null &&
      (socket.readyState === WS_OPEN || socket.readyState === WS_CONNECTING)
    );
  }

  function shutdown() {
    clearReconnect();
    stopPolling();
    detachAndClose(current);
    current = null;
  }

  return {
    start() {
      if (stopped) return;
      connect();
    },
    /** App returned to the foreground: reconnect now unless a socket is open or opening. */
    onForeground() {
      if (stopped || isAlive(current)) return;
      retryCount = 0;
      connect();
    },
    /** App went to the background: drop the socket and all timers until foreground. */
    onBackground() {
      if (stopped) return;
      retryCount = 0;
      shutdown();
    },
    stop() {
      stopped = true;
      shutdown();
    },
  };
}

