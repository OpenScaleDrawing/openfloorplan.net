// Each event is a whole object from fixed lists. The page reaches every state
// whether the counter is missing, present, or throws; each file sends at most
// one event; Cancel sends none.
import { describe, expect, test } from 'bun:test';
import { EventGate, converterEvent, sendEvent, viewerEvent } from '../../src/app/events.ts';
import { converterStep } from '../../src/app/ui/converter.ts';
import { viewerStep } from '../../src/app/ui/viewer.ts';

const link = { repo: 'ofp-converters', errorKind: 'converter-bug' };

// Runs actions through a reducer, sending each transition's event through the
// gate after the state is applied, as the page glue does.
function drive (step, initial, actions, counter, toEvent) {
  const gate = new EventGate((e) => sendEvent(e, () => counter));
  const file = {};
  let s = initial;
  const states = [s.name];
  for (const a of actions) {
    const t = step(s, a);
    s = t.state;
    states.push(s.name);
    if (t.event) gate.once(file, toEvent(s, t.event));
  }
  return { state: s, states };
}

const converterToEvent = (s, outcome) => converterEvent(s.from, s.to, outcome);
const viewerToEvent = (_s, outcome) => viewerEvent(outcome);

const toConverting = [
  { type: 'init', supported: true }, { type: 'file', name: 'k.json' }, { type: 'detected', from: 'simpledraw' },
  { type: 'pick', to: 'sweethome3d' }, { type: 'convert', steps: 2 },
];
const converterCases = {
  done: [[...toConverting, { type: 'step', n: 2 }, { type: 'converted', output: 'k.sh3d' }], { path: 'convert-simpledraw-sweethome3d-converted', title: 'convert-simpledraw-sweethome3d-converted', event: true }],
  refused: [[...toConverting, { type: 'convert-failed', outcome: 'refused', reason: 'r', link }], { path: 'convert-simpledraw-sweethome3d-refused', title: 'convert-simpledraw-sweethome3d-refused', event: true }],
  failed: [[...toConverting, { type: 'convert-failed', outcome: 'failed', reason: 'r', link }], { path: 'convert-simpledraw-sweethome3d-failed', title: 'convert-simpledraw-sweethome3d-failed', event: true }],
  'too-slow': [[...toConverting, { type: 'timeout', link }], { path: 'convert-simpledraw-sweethome3d-failed', title: 'convert-simpledraw-sweethome3d-failed', event: true }],
  read: [[...toConverting, { type: 'cancel' }], null],
  'refused-read': [[{ type: 'file', name: 'x' }, { type: 'refuse-read', reason: 'r', link }], null],
  unsupported: [[{ type: 'init', supported: false }], null],
};

const toChecking = [{ type: 'init', supported: true }, { type: 'file', name: 'a.ofp.json' }, { type: 'check' }];
const verdict = (valid, problems = valid ? 0 : 2) => ({ type: 'verdict', verdict: { valid, problems } });
const ev = (o) => ({ path: `view-${o}`, title: `view-${o}`, event: true });
const viewerCases = {
  'shown-valid': [[...toChecking, verdict(true), { type: 'render', result: 'drawn' }], ev('drawn')],
  'shown-invalid': [[...toChecking, verdict(false), { type: 'render', result: 'faults' }], ev('drawn-with-problems')],
  'too-large-to-show': [[...toChecking, verdict(false), { type: 'render', result: 'too-large' }], ev('drawn-with-problems')],
  'invalid-no-drawing': [[...toChecking, verdict(false), { type: 'render', result: 'rejected' }], ev('rejected')],
  'render-failed': [[...toChecking, verdict(true), { type: 'render', result: 'throw' }], ev('rejected')],
  'verdict-only (timeout)': [[...toChecking, verdict(true), { type: 'render', result: 'timeout' }], ev('rejected')],
  'verdict-only (cancel)': [[...toChecking, verdict(true), { type: 'render', result: 'cancelled' }], null],
  'too-slow': [[...toChecking, { type: 'check-timeout' }], ev('rejected')],
  'other-format': [[{ type: 'file', name: 'k.json' }, { type: 'other-format', format: 'SimpleDraw' }], ev('rejected')],
  refused: [[{ type: 'file', name: 'k.json' }, { type: 'refuse', reason: 'r' }], ev('rejected')],
  'empty (cancel)': [[...toChecking, { type: 'cancel' }], null],
};

const counters = {
  present: () => { const calls = []; return { calls, counter: { count: (e) => calls.push(e) } }; },
  missing: () => ({ calls: [], counter: undefined }),
  throwing: () => ({ calls: [], counter: { count: () => { throw new Error('blocked'); } } }),
  'no count function': () => ({ calls: [], counter: {} }),
};

describe('converter events', () => {
  for (const [name, [actions, expected]] of Object.entries(converterCases)) {
    for (const [kind, make] of Object.entries(counters)) {
      test(`${name}, counter ${kind}`, () => {
        const { calls, counter } = make();
        const { state } = drive(converterStep, { name: 'empty' }, actions, counter, converterToEvent);
        expect(state.name).toBe(name);
        expect(calls).toEqual(kind === 'present' && expected ? [expected] : []);
      });
    }
  }
});

describe('viewer events', () => {
  for (const [name, [actions, expected]] of Object.entries(viewerCases)) {
    for (const [kind, make] of Object.entries(counters)) {
      test(`${name}, counter ${kind}`, () => {
        const { calls, counter } = make();
        const { state } = drive(viewerStep, { name: 'empty' }, actions, counter, viewerToEvent);
        expect(state.name).toBe(name.split(' ')[0]);
        expect(calls).toEqual(kind === 'present' && expected ? [expected] : []);
      });
    }
  }

  test('at most one event per file, including after Download SVG is cancelled, times out or cannot re-read', () => {
    const { calls, counter } = counters.present();
    const { state } = drive(viewerStep, { name: 'empty' }, [
      ...toChecking, verdict(true), { type: 'render', result: 'drawn' },
      { type: 'download-start' }, { type: 'download-failed', why: 'cancelled' },
      { type: 'download-start' }, { type: 'download-failed', why: 'timeout' },
      { type: 'download-start' }, { type: 'download-failed', why: 'unreadable' },
      // A second render result for the same file is ignored.
      { type: 'render', result: 'drawn' },
    ], counter, viewerToEvent);
    expect(state).toMatchObject({ name: 'shown-valid', download: 'reread-failed' });
    expect(calls).toEqual([ev('drawn')]);
  });

  test('the gate sends one event per file even if a reducer offered two', () => {
    const sent = [];
    const gate = new EventGate((e) => sent.push(e));
    const file = {};
    expect(gate.once(file, viewerEvent('drawn'))).toBe(true);
    expect(gate.once(file, viewerEvent('rejected'))).toBe(false);
    expect(gate.once({}, viewerEvent('rejected'))).toBe(true);
    expect(sent).toHaveLength(2);
  });
});

test('events come only from fixed lists', () => {
  expect(() => converterEvent('ofp', 'x', 'converted')).toThrow();
  expect(() => converterEvent('ofp', 'opencalque', 'drawn')).toThrow();
  expect(() => viewerEvent('converted')).toThrow();
});
