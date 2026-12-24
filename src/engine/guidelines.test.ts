import { describe, expect, it } from 'vitest'
import { assess, emptyVisit, timingAdvice } from './guidelines'
import type { VisitInput } from './guidelines'

const visit = (p: Partial<VisitInput>): VisitInput => ({ ...emptyVisit, ...p })

describe('assess', () => {
  it('finds no increased risk with no factors and a low FMF risk', () => {
    const r = assess(visit({ age: '26', weight: '58', height: '160', gaw: '12', gad: '3', s1: '108', d1: '68', s2: '110', d2: '70', fmf: '950' }))
    expect(r.overall).toBe('none')
    expect(r.bmi).toBeCloseTo(22.66, 1)
    expect(r.map).toBeCloseTo(82.33, 1)
    expect(r.ga).toBe(87)
  })
  it('flags two moderate factors and waits for the FMF risk', () => {
    const r = assess(visit({ age: '34', weight: '76', height: '157', gaw: '12', nulli: true, famhx: true, s1: '124', d1: '82', s2: '126', d2: '80' }))
    expect([r.overall, r.nice, r.sogp]).toEqual(['up', 'up', 'wait'])
    expect(r.moderate).toHaveLength(2)
  })
  it('flags high-risk history with an FMF risk above the cut-off', () => {
    const r = assess(visit({ age: '39', weight: '92', height: '155', gaw: '13', gad: '1', prevhtn: true, chtn: true, s1: '138', d1: '88', s2: '136', d2: '90', fmf: '18' }))
    expect([r.overall, r.nice, r.sogp]).toEqual(['up', 'up', 'up'])
    expect(r.high).toHaveLength(2)
    expect(r.moderate).toEqual(['BMI of 35 or more'])
  })
  it('asks for review when the checklist and the FMF risk disagree', () => {
    const r = assess(visit({ age: '41', weight: '60', height: '160', gaw: '12', nulli: true, s1: '110', d1: '70', fmf: '400' }))
    expect(r.overall).toBe('review')
  })
  it('ignores previous-pregnancy factors in a first pregnancy', () => {
    const r = assess(visit({ age: '25', weight: '60', height: '160', gaw: '17', nulli: true, prevhtn: true, interval: true, s1: '110', d1: '70' }))
    expect(r.high).toHaveLength(0)
    expect(r.moderate).toEqual(['First pregnancy'])
    expect(r.overall).toBe('none')
  })
  it('treats exactly 1 in 100 as high risk', () => {
    expect(assess(visit({ fmf: '100' })).sogp).toBe('up')
    expect(assess(visit({ fmf: '101' })).sogp).toBe('none')
  })
  it('reports what is missing on an empty form', () => {
    expect(assess(emptyVisit).missing).toEqual(['age', 'weight and height', 'blood pressure'])
  })
  it('rejects a blood pressure reading where diastolic is not below systolic', () => {
    expect(assess(visit({ s1: '80', d1: '120' })).map).toBeNull()
  })
})

describe('timingAdvice', () => {
  it('covers each window', () => {
    expect(timingAdvice(70)).toMatch(/Before/)
    expect(timingAdvice(84)).toMatch(/Inside/)
    expect(timingAdvice(105)).toMatch(/still before 16 weeks/)
    expect(timingAdvice(119)).toMatch(/Past 16 weeks/)
  })
})
