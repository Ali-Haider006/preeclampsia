import { describe, expect, it } from 'vitest'
import reference from '../../golden/reference-independent.json'
import { estimate, oneInText } from './estimate'
import { assess, emptyVisit } from './guidelines'
import type { VisitInput } from './guidelines'

const visit = (p: Partial<VisitInput>): VisitInput => ({ ...emptyVisit, ...p })
// The reference base case: 30 years, 160 cm, 60 kg, first pregnancy, no history.
const base = (p: Partial<VisitInput> = {}) => visit({ age: '30', height: '160', weight: '60', nulli: true, race: 'white', ...p })
const ref = (name: string) => {
  const c = reference.prior.find((x) => x.name === name)
  if (!c) throw new Error(`no reference case called ${name}`)
  return c
}
const near = (actual: number | null, expected: number) => {
  expect(actual).not.toBeNull()
  expect(Math.abs((actual as number) - expected)).toBeLessThanOrEqual(Math.max(0.6, expected * 0.005))
}

describe('estimate from the visit form', () => {
  it('reproduces the reference base case', () => {
    const e = estimate(base())
    near(e.n37, ref('base').n37)
    near(e.n34, ref('base').n34)
    near(e.n32, ref('base').n32)
    expect(e.used).toEqual(['maternal factors'])
    expect(e.includesMap).toBe(false)
  })
  it('defaults to South Asian origin', () => {
    expect(emptyVisit.race).toBe('southAsian')
    near(estimate(base({ race: 'southAsian' })).n37, ref('south asian').n37)
    near(estimate(base({ race: 'nonsense' })).n37, ref('south asian').n37)
  })
  it('maps the history chips to the model', () => {
    near(estimate(base({ chtn: true })).n37, ref('chronic hypertension').n37)
    near(estimate(base({ race: 'black' })).n37, ref('black').n37)
    near(estimate(base({ age: '42' })).n37, ref('age 42').n37)
  })
  it('counts a sister with preeclampsia for NICE but not for the model', () => {
    expect(estimate(base({ famsis: true })).n37).toBeCloseTo(estimate(base()).n37 as number, 9)
    expect(estimate(base({ famhx: true })).n37 as number).toBeLessThan(estimate(base()).n37 as number)
    expect(assess(base({ famsis: true })).moderate).toContain('Family history of preeclampsia')
  })
  it('counts other previous high blood pressure for NICE but not as previous preeclampsia', () => {
    const f = base({ nulli: false, prevgh: true, prevga: '39', intyears: '2' })
    expect(estimate(f).factors?.parity).toBe('parousNoPE')
    expect(assess(f).high).toHaveLength(1)
  })
  it('asks for the last delivery before estimating in a parous woman', () => {
    expect(estimate(base({ nulli: false })).needs).toEqual(['gestation at last delivery (24 to 42 weeks)', 'years from last delivery to this conception'])
    expect(estimate(base({ nulli: false, prevhtn: true })).needs).toEqual(['gestation at last delivery (24 to 42 weeks)'])
    expect(estimate(base({ nulli: false, prevga: '20', intyears: '2' })).needs).toHaveLength(1)
    const e = estimate(base({ nulli: false, prevga: '40', intyears: '3' }))
    expect(e.n37 as number).toBeGreaterThan(estimate(base()).n37 as number)
    expect(e.factors).toMatchObject({ parity: 'parousNoPE', prevGestationWeeks: 40, intervalYears: 3 })
  })
  it('raises the risk after previous preeclampsia, more so the earlier the delivery', () => {
    const early = estimate(base({ nulli: false, prevhtn: true, prevga: '30' })).n37 as number
    const term = estimate(base({ nulli: false, prevhtn: true, prevga: '40' })).n37 as number
    expect(early).toBeLessThan(term)
    expect(early).toBeLessThan(estimate(base()).n37 as number)
  })
  it('gives no estimate for a multiple pregnancy', () => {
    const e = estimate(base({ multi: true }))
    expect(e.n37).toBeNull()
    expect(e.blocked).toMatch(/singleton/)
  })
  it('lists what is missing on an empty form', () => {
    expect(estimate(visit({ nulli: true })).needs).toEqual(['age', 'weight', 'height'])
  })
  it('includes MoM values and matches the reference marker cases', () => {
    const b = reference.markerBase
    for (const c of reference.markers) {
      const m = c.moms as { map?: number; utaPi?: number; plgf?: number }
      const e = estimate(visit({
        age: String(b.ageYears), height: String(b.heightCm), weight: String(b.weightKg), race: b.race, nulli: b.parity === 'nulliparous',
        mapmom: m.map === undefined ? '' : String(m.map), utpimom: m.utaPi === undefined ? '' : String(m.utaPi), plgfmom: m.plgf === undefined ? '' : String(m.plgf),
      }))
      expect(Math.abs((e.n37 as number) - c.n37)).toBeLessThanOrEqual(Math.max(c.n37 < 10 ? 0.06 : 0.6, c.n37 * 0.03))
      expect(e.includesMap).toBe(m.map !== undefined)
    }
  })
  it('leaves out a raw reading typed into a MoM box', () => {
    const e = estimate(base({ mapmom: '95' }))
    expect(e.includesMap).toBe(false)
    expect(e.notes.join(' ')).toMatch(/left out/)
    expect(e.n37).toBeCloseTo(estimate(base()).n37 as number, 9)
  })
  it('notes values outside the model range', () => {
    expect(estimate(base({ weight: '210' })).notes.join(' ')).toMatch(/Weight/)
  })
})

describe('SOGP cut-off and the estimate', () => {
  it('does not complete the SOGP pathway on maternal factors alone', () => {
    const r = assess(base({ chtn: true }))
    expect(r.est.n37 as number).toBeLessThan(100)
    expect([r.sogp, r.riskSource]).toEqual(['wait', null])
  })
  it('completes it when a MAP MoM is included', () => {
    const high = assess(base({ race: 'southAsian', mapmom: '1.15' }))
    expect([high.sogp, high.riskSource, high.overall]).toEqual(['up', 'model', 'up'])
    const low = assess(base({ mapmom: '0.9' }))
    expect([low.sogp, low.riskSource]).toEqual(['none', 'model'])
  })
  it('lets a hand-typed FMF risk take precedence', () => {
    const r = assess(base({ race: 'southAsian', mapmom: '1.15', fmf: '400' }))
    expect([r.sogp, r.riskSource, r.risk]).toEqual(['none', 'typed', 400])
  })
  it('derives the NICE interval factor from the years entered', () => {
    expect(assess(base({ nulli: false, prevga: '40', intyears: '11' })).moderate).toContain('Pregnancy interval of 10 years or more')
  })
})

describe('oneInText', () => {
  it('rounds for reading', () => {
    expect(oneInText(183.4)).toBe('1 in 183')
    expect(oneInText(7.26)).toBe('1 in 7.3')
    expect(oneInText(null)).toBe('')
  })
})
