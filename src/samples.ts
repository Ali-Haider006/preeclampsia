import { emptyVisit } from './engine/guidelines'
import type { VisitInput } from './engine/guidelines'

export interface Sample {
  form: VisitInput
  secs: number
  aspirin: boolean
  outcome: Outcome
}
export type Outcome = 'pending' | 'none' | 'term' | 'preterm'

// Invented patients. The FMF risk values are illustrative, not calculator output.
export const SAMPLES: Sample[] = [
  { form: { ...emptyVisit, pid: 'Demo-001', prevga: '39', intyears: '2', age: '26', weight: '58', height: '160', gaw: '12', gad: '3', s1: '108', d1: '68', s2: '110', d2: '70', fmf: '950' }, secs: 85, aspirin: false, outcome: 'none' },
  { form: { ...emptyVisit, pid: 'Demo-002', age: '34', weight: '76', height: '157', gaw: '12', gad: '0', nulli: true, famhx: true, s1: '124', d1: '82', s2: '126', d2: '80' }, secs: 100, aspirin: false, outcome: 'pending' },
  { form: { ...emptyVisit, pid: 'Demo-003', age: '39', weight: '92', height: '155', gaw: '13', gad: '1', prevhtn: true, prevga: '35', chtn: true, s1: '138', d1: '88', s2: '136', d2: '90', utpi: '2.1', fmf: '18' }, secs: 110, aspirin: true, outcome: 'pending' },
]
