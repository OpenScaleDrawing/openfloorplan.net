// The per-file worker model, with a fake worker and fake timers.
import { describe, expect, test } from 'bun:test';
import { FileWorker } from '../../src/app/job.ts';

class FakeWorker {
  constructor () { this.posted = []; this.listeners = { message: new Set(), error: new Set(), messageerror: new Set() }; this.terminated = false; }
  postMessage (m, transfer) { this.posted.push({ m, transfer }); }
  terminate () { this.terminated = true; }
  addEventListener (t, f) { this.listeners[t].add(f); }
  removeEventListener (t, f) { this.listeners[t].delete(f); }
  emit (t, data) { for (const f of [...this.listeners[t]]) f({ data }); }
  get jobs () { return this.posted.map((p) => p.m).filter((m) => m.type !== 'load'); }
}

function setup ({ read = async () => new ArrayBuffer(4) } = {}) {
  const workers = [];
  const timers = [];
  const fakeTimers = {
    setTimeout: (fn, ms) => { const t = { fn, ms, cleared: false }; timers.push(t); return t; },
    clearTimeout: (t) => { t.cleared = true; },
  };
  let reads = 0;
  const fw = new FileWorker(() => { const w = new FakeWorker(); workers.push(w); return w; }, () => { reads++; return read(); }, fakeTimers, 30_000);
  const fire = () => { for (const t of timers.filter((x) => !x.cleared)) { t.cleared = true; t.fn(); } };
  return { fw, workers, timers, fire, reads: () => reads };
}

const tick = () => new Promise((r) => setTimeout(r, 0));

describe('jobs on the file\'s worker', () => {
  test('the first job reads the file into a new worker, transferring its bytes', async () => {
    const { fw, workers } = setup();
    const p = fw.run('detect');
    await tick();
    expect(workers).toHaveLength(1);
    const load = workers[0].posted[0];
    expect(load.m.type).toBe('load');
    expect(load.transfer).toEqual([load.m.bytes]);
    const { jobId } = workers[0].jobs[0];
    workers[0].emit('message', { jobId, status: 'done', format: 'ofp' });
    expect(await p).toEqual({ status: 'done', reply: { jobId, status: 'done', format: 'ofp' } });
    expect(fw.alive).toBe(true);
  });

  test('timeout terminates the worker; the next job reads the file into a fresh one', async () => {
    const { fw, workers, fire, timers, reads } = setup();
    const p = fw.run('convert');
    await tick();
    expect(timers[0].ms).toBe(30_000);
    fire();
    expect(await p).toEqual({ status: 'timeout' });
    expect(workers[0].terminated).toBe(true);
    expect(fw.alive).toBe(false);
    const q = fw.run('convert');
    await tick();
    expect(workers).toHaveLength(2);
    expect(reads()).toBe(2);
    workers[1].emit('message', { jobId: workers[1].jobs[0].jobId, status: 'refused' });
    expect((await q).status).toBe('refused');
  });

  test('cancel terminates the worker and settles cancelled', async () => {
    const { fw, workers } = setup();
    const p = fw.run('convert');
    await tick();
    fw.cancel();
    expect(await p).toEqual({ status: 'cancelled' });
    expect(workers[0].terminated).toBe(true);
  });

  test('a worker error, or a message that cannot be read, is a crash', async () => {
    for (const type of ['error', 'messageerror']) {
      const { fw, workers } = setup();
      const p = fw.run('view');
      await tick();
      workers[0].emit(type);
      expect(await p).toEqual({ status: 'crashed' });
      expect(workers[0].terminated).toBe(true);
    }
  });

  test('a stale answer after cancel is dropped', async () => {
    const { fw, workers } = setup();
    const p = fw.run('convert');
    await tick();
    const { jobId } = workers[0].jobs[0];
    fw.cancel();
    workers[0].emit('message', { jobId, status: 'done' });
    expect(await p).toEqual({ status: 'cancelled' });
  });

  test('a stale answer after a new job is dropped; the new job is timed on its own', async () => {
    const { fw, workers, timers } = setup();
    const p1 = fw.run('render');
    await tick();
    const id1 = workers[0].jobs[0].jobId;
    const p2 = fw.run('convert');
    expect(await p1).toEqual({ status: 'cancelled' });
    await tick();
    // The running job was cancelled, so its worker went and a fresh one runs the new job.
    expect(workers[0].terminated).toBe(true);
    expect(workers).toHaveLength(2);
    expect(timers[0].cleared).toBe(true);
    workers[0].emit('message', { jobId: id1, status: 'done' });
    workers[1].emit('message', { jobId: id1, status: 'done' });
    const id2 = workers[1].jobs[0].jobId;
    expect(id2).not.toBe(id1);
    workers[1].emit('message', { jobId: id2, status: 'done', n: 2 });
    expect((await p2).reply.n).toBe(2);
  });

  test('two sequential jobs on one live worker: the first settling does not end it; its late message is dropped', async () => {
    const { fw, workers } = setup();
    const p1 = fw.run('detect');
    await tick();
    const id1 = workers[0].jobs[0].jobId;
    workers[0].emit('message', { jobId: id1, status: 'done' });
    await p1;
    expect(workers[0].terminated).toBe(false);
    const p2 = fw.run('convert');
    await tick();
    expect(workers).toHaveLength(1);
    const id2 = workers[0].jobs[1].jobId;
    workers[0].emit('message', { jobId: id1, status: 'failed' });
    workers[0].emit('message', { jobId: id2, status: 'done', second: true });
    expect((await p2).reply.second).toBe(true);
  });

  test('a file that can no longer be read gives unreadable', async () => {
    const { fw, workers } = setup({ read: async () => { throw new DOMException('changed', 'NotReadableError'); } });
    expect(await fw.run('detect')).toEqual({ status: 'unreadable' });
    expect(workers).toHaveLength(0);
    expect(fw.busy).toBe(false);
  });

  test('cancel while the file is being read', async () => {
    let release;
    const { fw, workers } = setup({ read: () => new Promise((r) => { release = r; }) });
    const p = fw.run('detect');
    fw.cancel();
    release(new ArrayBuffer(1));
    expect(await p).toEqual({ status: 'cancelled' });
    expect(workers).toHaveLength(0);
  });
});
