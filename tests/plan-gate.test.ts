import { test } from 'node:test';
import assert from 'node:assert/strict';
import { GATE_TTL_MS, createPlanGate, writePlanStamp } from '../src/lib/plan-server.ts';
import type { ConfirmedPlan } from '../src/lib/plan-server.ts';
import type { PlanTier } from '../src/lib/plan-config.ts';
import { normalizeState } from '../src/lib/defaults.ts';
import type { SettingsStore } from '../src/lib/store/settings-store.ts';
import type { State } from '../src/lib/types.ts';

function clock(start = 1_000_000) {
  let t = start;
  return { now: () => t, advance: (ms: number) => (t += ms) };
}

/** A Wix stand-in: answers `tier`, or throws while `down` is true. Counts the calls. */
function wix(tier: PlanTier, instanceId = 'inst-1') {
  const state = { tier, down: false, calls: 0 };
  const load = async (): Promise<ConfirmedPlan> => {
    state.calls += 1;
    if (state.down) throw new Error('Wix is down');
    return { tier: state.tier, instanceId };
  };
  return { state, load };
}

const noFallback = async () => null;
const quiet = async <T>(fn: () => Promise<T>) => {
  const original = console.error;
  console.error = () => {};
  try {
    return await fn();
  } finally {
    console.error = original;
  }
};

test('gate TTLs are 5 min paid, 1 min Free, 30 s after a failure', () => {
  assert.deepEqual(GATE_TTL_MS, { paid: 300_000, free: 60_000, failure: 30_000 });
});

test('paid answer is kept 5 minutes', async () => {
  const c = clock();
  const gate = createPlanGate(c.now);
  const w = wix('pro');
  const first = await gate.read('s', w.load, noFallback);
  assert.deepEqual(first, { tier: 'pro', instanceId: 'inst-1', stale: false, fresh: true });
  c.advance(GATE_TTL_MS.paid - 1);
  assert.equal((await gate.read('s', w.load, noFallback)).fresh, false);
  assert.equal(w.state.calls, 1);
  c.advance(1);
  assert.equal((await gate.read('s', w.load, noFallback)).fresh, true);
  assert.equal(w.state.calls, 2);
});

test('Free answer is kept 1 minute, so an upgrade shows quickly', async () => {
  const c = clock();
  const gate = createPlanGate(c.now);
  const w = wix('free');
  await gate.read('s', w.load, noFallback);
  c.advance(GATE_TTL_MS.free - 1);
  await gate.read('s', w.load, noFallback);
  assert.equal(w.state.calls, 1);
  w.state.tier = 'pro';
  c.advance(1);
  assert.equal((await gate.read('s', w.load, noFallback)).tier, 'pro');
  assert.equal(w.state.calls, 2);
});

test('failure falls back to the stored tier, stale, kept 30 s', async () => {
  const c = clock();
  const gate = createPlanGate(c.now);
  const w = wix('pro');
  w.state.down = true;
  const first = await quiet(() => gate.read('s', w.load, async () => 'pro'));
  assert.deepEqual({ tier: first.tier, stale: first.stale, instanceId: first.instanceId }, { tier: 'pro', stale: true, instanceId: 's' });
  c.advance(GATE_TTL_MS.failure - 1);
  assert.equal((await gate.read('s', w.load, async () => 'pro')).stale, true);
  assert.equal(w.state.calls, 1);
  w.state.down = false;
  c.advance(1);
  const back = await gate.read('s', w.load, noFallback);
  assert.deepEqual({ tier: back.tier, stale: back.stale }, { tier: 'pro', stale: false });
});

test('failure with no stored plan, or a failing fallback, is Free', async () => {
  const gate = createPlanGate(clock().now);
  const w = wix('pro');
  w.state.down = true;
  assert.equal((await quiet(() => gate.read('a', w.load, noFallback))).tier, 'free');
  const broken = await quiet(() => gate.read('b', w.load, async () => {
    throw new Error('store down');
  }));
  assert.deepEqual({ tier: broken.tier, stale: broken.stale }, { tier: 'free', stale: true });
});

test('force asks Wix again; sites never share an answer', async () => {
  const gate = createPlanGate(clock().now);
  const a = wix('pro', 'inst-a');
  const b = wix('free', 'inst-b');
  await gate.read('a', a.load, noFallback);
  assert.equal((await gate.read('b', b.load, noFallback)).tier, 'free');
  assert.equal((await gate.read('a', a.load, noFallback)).tier, 'pro');
  await gate.read('a', a.load, noFallback, { force: true });
  assert.equal(a.state.calls, 2);
  gate.forget('b');
  await gate.read('b', b.load, noFallback);
  assert.equal(b.state.calls, 2);
});

test('parallel reads for one site share one Wix call', async () => {
  const gate = createPlanGate(clock().now);
  const w = wix('pro');
  const results = await Promise.all([1, 2, 3].map(() => gate.read('s', w.load, noFallback, { force: true })));
  assert.equal(w.state.calls, 1);
  assert.ok(results.every((r) => r.tier === 'pro'));
});

/** In-memory settings store: only `data` and `update` are used by writePlanStamp. */
function fakeSettings(initial: State | null, fail = false) {
  let state = initial;
  let writes = 0;
  const store = {
    async data() {
      return state ?? normalizeState(undefined);
    },
    async update(_kind: string, change: (current: State) => State) {
      if (fail) throw new Error('quota');
      writes += 1;
      state = change(state ?? normalizeState(undefined));
      return { _id: 'state', kind: 'state', data: state, rev: writes, updatedAt: null };
    },
  } as unknown as SettingsStore;
  return { store, get state() { return state; }, get writes() { return writes; } };
}

test('plan stamp is written only when the tier changed, and other state is kept', async () => {
  const at = () => new Date('2026-12-17T10:00:00.000Z');
  const start = { ...normalizeState(undefined), processedEvents: ['evt-1'] };
  const s = fakeSettings(start);
  assert.equal(await writePlanStamp(s.store, 'pro', at), true);
  assert.deepEqual(s.state?.plan, { tier: 'pro', at: '2026-12-17T10:00:00.000Z' });
  assert.deepEqual(s.state?.processedEvents, ['evt-1']);
  assert.equal(await writePlanStamp(s.store, 'pro', at), false);
  assert.equal(s.writes, 1);
  assert.equal(await writePlanStamp(s.store, 'free', at), true);
  assert.equal(s.state?.plan?.tier, 'free');
});

test('a failing stamp write never throws', async () => {
  const s = fakeSettings(null, true);
  assert.equal(await quiet(() => writePlanStamp(s.store, 'pro')), false);
});
