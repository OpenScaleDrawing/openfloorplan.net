// Drawing is a job of its own: a slow preview never changes the converter's
// state or sends an event, a Convert pressed during a slow preview cancels it
// first and is not timed by it, and a viewer render Cancel sends no event.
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
  const fw = new FileWorker(() => { const w = new FakeWorker((m) => (m.type === 'render' || m.type === 'preview' ? null : { ok: m.type })); workers.push(w); return w; }, async () => new ArrayBuffer(1), {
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

test('converter: a preview that passes its timer leaves the file read, and sends nothing', async () => {
  const { fw, timers, fire } = setup();
  const { s, events } = run(converterStep, { name: 'empty' }, [{ type: 'file', name: 'k.json' }, { type: 'detected', from: 'simpledraw' }]);
  const preview = fw.run('preview');
  await new Promise((r) => setTimeout(r, 0));
  fire(timers.at(-1));
  expect((await preview).status).toBe('timeout');
  // The preview has no action of its own: the converter is still ready to convert.
  expect(s).toEqual({ name: 'read', file: 'k.json', from: 'simpledraw' });
  expect(events).toEqual([]);
  const next = run(converterStep, s, [{ type: 'pick', to: 'ofp' }, { type: 'convert', steps: 1 }]);
  expect(next.s.name).toBe('converting');
  expect((await fw.run('convert')).status).toBe('done');
});

test('converter: Convert during a slow preview cancels the preview first, and is timed on its own', async () => {
  const { fw, timers, workers } = setup();
  await fw.run('detect');
  const render = fw.run('preview');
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
