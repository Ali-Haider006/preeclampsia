// Turns the visit form into inputs for the published competing-risks model (fmf.ts) and returns its risk.
// The output is an experimental estimate: it has not been verified against the FMF calculator.

import { oneIn, risks } from './fmf'
import type { MaternalFactors, MarkerMoMs, Parity, Race } from './fmf'
import type { VisitInput } from './guidelines'

export const ESTIMATE_LABEL = 'Experimental estimate from the published model; not verified against the FMF calculator'

export const RACES: Array<[Race, string]> = [
  ['southAsian', 'South Asian'],
  ['white', 'White'],
  ['black', 'Black (African or Caribbean)'],
  ['eastAsian', 'East Asian'],
  ['mixed', 'Mixed'],
]

export interface Estimate {
  /** N in "1 in N" for delivery with preeclampsia before 37, 34 and 32 weeks. Null when it cannot be calculated. */
  n37: number | null
  n34: number | null
  n32: number | null
  /** What went into the figure, in plain words. */
  used: string[]
  /** True when a valid MAP MoM was included, the least SOGP asks for. */
  includesMap: boolean
  /** Entries still needed before a risk can be shown. */
  needs: string[]
  /** Set when the model does not apply to this woman. */
  blocked: string | null
  notes: string[]
  factors: MaternalFactors | null
}

const num = (v: string | undefined): number | null => {
  const n = parseFloat(v ?? '')
  return Number.isFinite(n) ? n : null
}

// A MoM far from 1 is almost always a raw reading typed into the wrong box.
const MOM_MIN = 0.3
const MOM_MAX = 3
const MOM_FIELDS: Array<[keyof MarkerMoMs, 'mapmom' | 'utpimom' | 'plgfmom', string]> = [
  ['map', 'mapmom', 'MAP MoM'],
  ['utaPi', 'utpimom', 'uterine artery PI MoM'],
  ['plgf', 'plgfmom', 'PlGF MoM'],
]

const isRace = (v: unknown): v is Race => RACES.some(([k]) => k === v)

export function estimate(f: VisitInput): Estimate {
  const out: Estimate = { n37: null, n34: null, n32: null, used: [], includesMap: false, needs: [], blocked: null, notes: [], factors: null }
  if (f.multi) {
    out.blocked = 'The published model is for singleton pregnancies. No estimate is shown for twins or more.'
    return out
  }

  const age = num(f.age)
  const weight = num(f.weight)
  const height = num(f.height)
  if (age === null || age <= 0) out.needs.push('age')
  if (weight === null || weight <= 0) out.needs.push('weight')
  if (height === null || height <= 0) out.needs.push('height')

  const parity: Parity = f.nulli ? 'nulliparous' : f.prevhtn ? 'parousPE' : 'parousNoPE'
  const prevGa = num(f.prevga)
  const interval = num(f.intyears)
  if (parity !== 'nulliparous' && (prevGa === null || prevGa < 24 || prevGa > 42)) out.needs.push('gestation at last delivery (24 to 42 weeks)')
  if (parity === 'parousNoPE' && (interval === null || interval <= 0)) out.needs.push('years from last delivery to this conception')
  if (out.needs.length) return out

  const factors: MaternalFactors = {
    ageYears: age as number,
    heightCm: height as number,
    weightKg: weight as number,
    race: isRace(f.race) ? f.race : 'southAsian',
    chronicHypertension: f.chtn,
    sleOrAps: f.autoimm,
    ivf: f.ivf,
    familyHistory: f.famhx,
    diabetes: f.diab,
    parity,
    ...(parity !== 'nulliparous' ? { prevGestationWeeks: prevGa as number } : {}),
    ...(parity === 'parousNoPE' ? { intervalYears: interval as number } : {}),
  }

  if ((age as number) < 12 || (age as number) > 55) out.notes.push('Age is outside 12 to 55 years and is treated as the nearest limit.')
  if ((weight as number) < 34 || (weight as number) > 190) out.notes.push('Weight is outside 34 to 190 kg and is treated as the nearest limit.')
  if ((height as number) < 127 || (height as number) > 198) out.notes.push('Height is outside 127 to 198 cm and is treated as the nearest limit.')
  if (parity === 'parousNoPE' && ((interval as number) < 0.25 || (interval as number) > 15)) out.notes.push('Interval is outside 0.25 to 15 years and is treated as the nearest limit.')

  const moms: MarkerMoMs = {}
  out.used.push('maternal factors')
  for (const [key, field, label] of MOM_FIELDS) {
    const v = num(f[field])
    if (v === null) continue
    if (v < MOM_MIN || v > MOM_MAX) {
      out.notes.push(`The ${label} of ${v} was left out: a MoM is a ratio close to 1, not a raw reading.`)
      continue
    }
    moms[key] = v
    out.used.push(label)
  }
  out.includesMap = moms.map !== undefined

  const r = risks(factors, moms)
  out.n37 = oneIn(r.before37)
  out.n34 = oneIn(r.before34)
  out.n32 = oneIn(r.before32)
  out.factors = factors
  return out
}

/** "1 in N" with N rounded the way a clinician would read it. */
export const oneInText = (n: number | null): string => {
  if (n === null || !Number.isFinite(n)) return ''
  if (n < 10) return `1 in ${n.toFixed(1).replace(/\.0$/, '')}`
  return `1 in ${Math.round(n)}`
}
