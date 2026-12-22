// Drawing is a job of its own: a slow render never undoes a conversion or a
// verdict, a Convert pressed during a slow render cancels it first and is not
// timed by it, and a viewer render Cancel sends no event.
import { expect, test } from 'bun:test';
import { FileWorker } from '../../src/app/job.ts';
import { converterStep } from '../../src/app/ui/converter.ts';
import { viewerStep } from '../../src/app/ui/viewer.ts';

class FakeWorker {
  constructor (answer) { this.answer = answer; this.l = { message: new Set(), error: new Set(), messageerror: new Set() }; this.terminated = false; }
  postMessage (m) { if (m.type !== 'load') { const a = this.answer(m); if (a) queueMicrotask(() => { for (const f of this.l.message) f({ data: { jobId: m.jobId, status: 'done', ...a } }); }); } }
  terminate () { this.terminated = true; }
  addEventListener (t, f) { this.l[t].add(f); }
  removeEventListener (t, f) { this.l[t].delete(f); }
}

function setup () {
  const timers = [];
  const workers = [];
  const fw = new FileWorker(() => { const w = new FakeWorker((m) => (m.type === 'render' ? null : { ok: m.type })); workers.push(w); return w; }, async () => new ArrayBuffer(1), {
    setTimeout: (fn, ms) => { const t = { fn, ms, cleared: false }; timers.push(t); return t; },
    clearTimeout: (t) => { t.cleared = true; },
  }, 30_000);
  const fire = (t) => { t.cleared = true; t.fn(); };
  return { fw, timers, workers, fire };
}

const run = (step, s, actions) => {
  const events = [];
  for (const a of actions) { const t = step(s, a); s = t.state; if (t.event) events.push(t.event); }
  return { s, events };
};

test('converter: a render that passes its timer keeps done, the download and the single converted event', async () => {
  const { fw, timers, fire } = setup();
  let { s, events } = run(converterStep, { name: 'empty' }, [{ type: 'file', name: 'k.json' }, { type: 'detected', from: 'simpledraw' }, { type: 'pick', to: 'ofp' }, { type: 'convert', steps: 1 }]);
  expect((await fw.run('convert')).status).toBe('done');
  ({ s, events } = run(converterStep, s, [{ type: 'converted', output: 'k.ofp.json' }]));
  const render = fw.run('render');
  await new Promise((r) => setTimeout(r, 0));
  fire(timers.at(-1));
  expect((await render).status).toBe('timeout');
  const after = run(converterStep, s, [{ type: 'render', result: 'too-complex' }]);
  expect(after.s).toMatchObject({ name: 'done', output: 'k.ofp.json', drawing: { state: 'too-complex' } });
  expect([...events, ...after.events]).toEqual(['converted']);
});

test('converter: Convert during a slow render cancels the render first, and is timed on its own', async () => {
  const { fw, timers, workers } = setup();
  await fw.run('convert');
  const render = fw.run('render');
  await new Promise((r) => setTimeout(r, 0));
  const renderTimer = timers.at(-1);
  const again = fw.run('convert');
  expect((await render).status).toBe('cancelled');
  expect(renderTimer.cleared).toBe(true);
  expect(workers[0].terminated).toBe(true);
  expect((await again).status).toBe('done');
  // The new job ran on a fresh worker under a timer of its own.
  expect(workers).toHaveLength(2);
  expect(timers.at(-1)).not.toBe(renderTimer);
});

test('viewer: a render timeout keeps the verdict and sends rejected once; a render Cancel sends nothing', () => {
  const start = [{ type: 'file', name: 'a.ofp.json' }, { type: 'check' }, { type: 'verdict', verdict: { valid: true, problems: 0 } }];
  const timeout = run(viewerStep, { name: 'empty' }, [...start, { type: 'render', result: 'timeout' }, { type: 'render', result: 'drawn' }]);
  expect(timeout.s).toMatchObject({ name: 'verdict-only', verdict: { valid: true } });
  expect(timeout.events).toEqual(['rejected']);
  const cancel = run(viewerStep, { name: 'empty' }, [...start, { type: 'render', result: 'cancelled' }]);
  expect(cancel.s.name).toBe('verdict-only');
  expect(cancel.events).toEqual([]);
});
