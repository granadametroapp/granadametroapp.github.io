import assert from "node:assert/strict";
import { test } from "vitest";

import { createMetroLiveConnection } from "../../src/lib/metroLiveConnection.js";

const CONNECTING = 0;
const OPEN = 1;
const CLOSED = 3;

class FakeSocket {
  constructor(url) {
    this.url = url;
    this.readyState = CONNECTING;
    this.closed = false;
    this.onopen = null;
    this.onmessage = null;
    this.onerror = null;
    this.onclose = null;
  }

  close() {
    this.closed = true;
    this.readyState = CLOSED;
  }

  // Simulated events. They call whatever handler is attached *now*, like a real socket.
  open() {
    this.readyState = OPEN;
    this.onopen?.();
  }

  serverClose() {
    this.readyState = CLOSED;
    this.onclose?.();
  }

  message(payload) {
    const data = typeof payload === "string" ? payload : JSON.stringify(payload);
    this.onmessage?.({ data });
  }
}

function createFakeClock() {
  let nextId = 1;
  const timeouts = new Map();
  const intervals = new Map();
  return {
    timeouts,
    intervals,
    setTimeout(fn, ms) {
      const id = nextId++;
      timeouts.set(id, { fn, ms });
      return id;
    },
    clearTimeout(id) {
      timeouts.delete(id);
    },
    setInterval(fn, ms) {
      const id = nextId++;
      intervals.set(id, { fn, ms });
      return id;
    },
    clearInterval(id) {
      intervals.delete(id);
    },
    /** Fire every pending timeout once (in creation order). */
    runTimeouts() {
      const pending = [...timeouts.entries()];
      for (const [id, { fn }] of pending) {
        timeouts.delete(id);
        fn();
      }
    },
    timeoutDelays() {
      return [...timeouts.values()].map((t) => t.ms);
    },
  };
}

function setup(overrides = {}) {
  const clock = createFakeClock();
  const sockets = [];
  const polls = [];
  const arrivals = [];
  let staleCount = 0;

  const connection = createMetroLiveConnection({
    wsUrl: "wss://example.test/ws/metro",
    pollUrl: "https://example.test/metro/llegadas",
    createSocket: (url) => {
      const socket = new FakeSocket(url);
      sockets.push(socket);
      return socket;
    },
    fetchJson: (url) => {
      polls.push(url);
      return new Promise(() => {}); // never settles; polling results are not under test here
    },
    setTimeout: clock.setTimeout,
    clearTimeout: clock.clearTimeout,
    setInterval: clock.setInterval,
    clearInterval: clock.clearInterval,
    onArrivals: (data) => arrivals.push(data),
    onStale: () => {
      staleCount += 1;
    },
    ...overrides,
  });

  return {
    connection,
    clock,
    sockets,
    polls,
    arrivals,
    staleCount: () => staleCount,
    live: () => sockets.filter((s) => !s.closed && s.readyState !== CLOSED),
  };
}

test("foreground while the socket is still connecting does not open a second socket", () => {
  const t = setup();
  t.connection.start();
  assert.equal(t.sockets[0].readyState, CONNECTING);

  t.connection.onForeground();

  assert.equal(t.sockets.length, 1);
});

test("foreground while open does nothing", () => {
  const t = setup();
  t.connection.start();
  t.sockets[0].open();

  t.connection.onForeground();

  assert.equal(t.sockets.length, 1);
  assert.equal(t.sockets[0].closed, false);
});

test("foreground after a close opens exactly one socket and cancels the pending reconnect", () => {
  const t = setup();
  t.connection.start();
  t.sockets[0].open();
  t.sockets[0].serverClose();
  assert.equal(t.clock.timeouts.size, 1);

  t.connection.onForeground();

  assert.equal(t.sockets.length, 2);
  assert.equal(t.clock.timeouts.size, 0);
  assert.equal(t.live().length, 1);
});

test("a late close from a superseded socket starts no polling and schedules no reconnect", () => {
  const t = setup();
  t.connection.start();
  const first = t.sockets[0];
  first.readyState = CLOSED; // OS killed it; close event not delivered yet
  t.connection.onForeground();
  const second = t.sockets[1];
  second.open();
  assert.equal(t.clock.intervals.size, 0);

  first.serverClose();

  assert.equal(t.clock.intervals.size, 0);
  assert.equal(t.clock.timeouts.size, 0);
  assert.equal(t.sockets.length, 2);
});

test("messages and open events from a superseded socket are ignored", () => {
  const t = setup();
  t.connection.start();
  const first = t.sockets[0];
  first.readyState = CLOSED;
  t.connection.onForeground();
  const second = t.sockets[1];
  second.serverClose(); // second fails -> polling + backoff 1s
  t.clock.runTimeouts(); // third socket, backoff now 2s on next failure
  const third = t.sockets[2];
  third.serverClose();
  assert.deepEqual(t.clock.timeoutDelays(), [2000]);

  // The detached first socket must not reset backoff or deliver data.
  first.open();
  first.message({ type: "snapshot", fetched_at: "x", arrivals: [{ id: 1 }] });

  assert.deepEqual(t.arrivals, []);
  assert.deepEqual(t.clock.timeoutDelays(), [2000]);
  assert.equal(t.clock.intervals.size, 1, "polling still running");
});

test("superseded sockets are closed and detached when a new one is created", () => {
  const t = setup();
  t.connection.start();
  const first = t.sockets[0];
  first.readyState = CLOSED;

  t.connection.onForeground();

  assert.equal(first.closed, true);
  assert.equal(first.onopen, null);
  assert.equal(first.onmessage, null);
  assert.equal(first.onerror, null);
  assert.equal(first.onclose, null);
});

test("only one reconnect timer is ever pending", () => {
  const t = setup();
  t.connection.start();
  t.sockets[0].serverClose();
  t.sockets[0].onclose?.(); // a duplicate close event must not stack timers

  assert.equal(t.clock.timeouts.size, 1);

  t.clock.runTimeouts();
  assert.equal(t.sockets.length, 2);
  assert.equal(t.live().length, 1);
});

test("open stops polling; repeated failures back off 1s, 2s, 4s... capped at 30s", () => {
  const t = setup();
  t.connection.start();
  const delays = [];
  for (let i = 0; i < 7; i += 1) {
    t.sockets.at(-1).serverClose();
    delays.push(...t.clock.timeoutDelays());
    t.clock.runTimeouts();
  }
  assert.deepEqual(delays, [1000, 2000, 4000, 8000, 16000, 30000, 30000]);
  assert.equal(t.clock.intervals.size, 1, "polling while disconnected");
  assert.ok(t.polls.length >= 1, "polled immediately on fallback");

  t.sockets.at(-1).open();
  assert.equal(t.clock.intervals.size, 0, "polling stopped once connected");

  t.sockets.at(-1).serverClose();
  assert.deepEqual(t.clock.timeoutDelays(), [1000], "backoff reset by a successful open");
});

test("background closes the socket, stops polling and timers, and reconnects only on foreground", () => {
  const t = setup();
  t.connection.start();
  t.sockets[0].serverClose(); // now polling + reconnect pending
  t.clock.runTimeouts();
  const current = t.sockets[1];

  t.connection.onBackground();

  assert.equal(current.closed, true);
  assert.equal(t.clock.intervals.size, 0);
  assert.equal(t.clock.timeouts.size, 0);
  current.serverClose(); // late close after background must do nothing
  assert.equal(t.clock.intervals.size, 0);
  assert.equal(t.clock.timeouts.size, 0);
  assert.equal(t.sockets.length, 2);

  t.connection.onForeground();
  assert.equal(t.sockets.length, 3);
  assert.equal(t.live().length, 1);
});

test("stop closes everything and ignores later events", () => {
  const t = setup();
  t.connection.start();
  const socket = t.sockets[0];
  socket.serverClose();
  t.clock.runTimeouts();
  const current = t.sockets[1];

  t.connection.stop();

  assert.equal(current.closed, true);
  assert.equal(t.clock.intervals.size, 0);
  assert.equal(t.clock.timeouts.size, 0);
  current.serverClose();
  t.connection.onForeground();
  assert.equal(t.sockets.length, 2);
  assert.equal(t.clock.timeouts.size, 0);
});

test("a throwing socket constructor falls back to polling and schedules a reconnect", () => {
  const t = setup({
    createSocket: () => {
      throw new Error("bad url");
    },
  });

  t.connection.start();

  assert.equal(t.clock.intervals.size, 1);
  assert.deepEqual(t.clock.timeoutDelays(), [1000]);
});

test("snapshot frames deliver arrivals, stale frames flag staleness, malformed frames are ignored", () => {
  const t = setup();
  t.connection.start();
  const socket = t.sockets[0];
  socket.open();

  socket.message({ type: "snapshot", fetched_at: "x", arrivals: [{ id: 1 }] });
  socket.message({ type: "stale", fetched_at: "x", age_seconds: 400 });
  socket.message("{not json");

  assert.deepEqual(t.arrivals, [[{ id: 1 }]]);
  assert.equal(t.staleCount(), 1);
});

test("poll results are delivered while polling and dropped once the socket has opened", async () => {
  const pending = [];
  const t = setup({
    fetchJson: () =>
      new Promise((resolve) => {
        pending.push(resolve);
      }),
  });
  t.connection.start();
  t.sockets[0].serverClose(); // fallback: first poll starts immediately
  pending.shift()([{ id: "fresh-poll" }]);
  await new Promise((r) => setImmediate(r));
  assert.deepEqual(t.arrivals, [[{ id: "fresh-poll" }]]);

  t.clock.intervals.values().next().value.fn(); // next poll in flight...
  t.clock.runTimeouts();
  t.sockets[1].open(); // ...socket opens, polling stops
  pending.shift()([{ id: "late-poll" }]);
  await new Promise((r) => setImmediate(r));

  assert.deepEqual(t.arrivals, [[{ id: "fresh-poll" }]]);
});
