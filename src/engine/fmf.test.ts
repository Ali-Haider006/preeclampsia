import { describe, expect, it } from 'vitest'
import reference from '../../golden/reference-independent.json'
import { oneIn, priorRiskBefore, risks } from './fmf'
import type { MaternalFactors, MarkerMoMs } from './fmf'

// Reference values are printed as "1 in N" with N rounded, so allow rounding plus a small margin.
const close = (actual: number, expected: number, pct: number) => {
  const tolerance = Math.max(expected < 10 ? 0.06 : 0.6, (expected * pct) / 100)
  expect(Math.abs(actual - expected), `got 1 in ${actual.toFixed(1)}, reference 1 in ${expected}`).toBeLessThanOrEqual(tolerance)
}

describe('prior from maternal factors', () => {
  for (const c of reference.prior) {
    it(c.name, () => {
      const f = { ...reference.base, ...c.set } as MaternalFactors
      const r = risks(f)
      close(oneIn(r.before37), c.n37, 0.5)
      close(oneIn(r.before34), c.n34, 0.5)
      close(oneIn(r.before32), c.n32, 0.5)
      expect(r.before37).toBeCloseTo(priorRiskBefore(f, 37), 6)
    })
  }
})

describe('risk updated by markers', () => {
  for (const c of reference.markers) {
    it(JSON.stringify(c.moms), () => {
      const r = risks(reference.markerBase as MaternalFactors, c.moms as MarkerMoMs)
      close(oneIn(r.before37), c.n37, 3)
      close(oneIn(r.before34), c.n34, 3)
      close(oneIn(r.before32), c.n32, 3)
    })
  }
})
