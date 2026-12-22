// Lists cross from the worker to the page capped: the real count, and the
// first entries only. Everything is counted before capping, in the worker; the
// page never counts.

export const LIST_CAP = 200

export interface Capped<T> {
  count: number
  first: T[]
}

export const cap = <T>(list: readonly T[], n = LIST_CAP): Capped<T> =>
  ({ count: list.length, first: list.slice(0, n) })

/** How many a capped list leaves out. */
export const hidden = (c: Capped<unknown>): number => c.count - c.first.length
