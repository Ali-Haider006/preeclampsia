// Guideline rules for the booking screen.
// Sources: NICE NG133 (risk-factor checklist) and SOGP Hypertensive Disorders in Pregnancy Guidelines 2022 (1 in 100 cut-off).

export interface VisitInput {
  pid: string
  age: string
  weight: string
  height: string
  gaw: string
  gad: string
  s1: string
  d1: string
  s2: string
  d2: string
  utpi: string
  /** N in "1 in N" for preterm preeclampsia, entered from the FMF calculator until the built-in engine is validated. */
  fmf: string
  nulli: boolean
  prevhtn: boolean
  interval: boolean
  famhx: boolean
  multi: boolean
  chtn: boolean
  ckd: boolean
  autoimm: boolean
  diab: boolean
}

export type Level = 'up' | 'review' | 'none'
export type SogpState = 'up' | 'none' | 'wait'

export interface Assessment {
  bmi: number | null
  map: number | null
  high: string[]
  moderate: string[]
  nice: 'up' | 'none'
  sogp: SogpState
  fmf: number | null
  /** Gestation in days. */
  ga: number | null
  overall: Level
  missing: string[]
}

export const SOGP_CUTOFF = 100

export const emptyVisit: VisitInput = {
  pid: '', age: '', weight: '', height: '', gaw: '', gad: '', s1: '', d1: '', s2: '', d2: '', utpi: '', fmf: '',
  nulli: false, prevhtn: false, interval: false, famhx: false, multi: false, chtn: false, ckd: false, autoimm: false, diab: false,
}

const num = (v: string): number | null => {
  const n = parseFloat(v)
  return Number.isFinite(n) ? n : null
}

export function meanArterialPressure(readings: Array<[string, string]>): number | null {
  const maps: number[] = []
  for (const [sys, dia] of readings) {
    const s = num(sys)
    const d = num(dia)
    if (s !== null && d !== null && s > d && d > 0) maps.push(d + (s - d) / 3)
  }
  return maps.length ? maps.reduce((a, b) => a + b, 0) / maps.length : null
}

export function assess(f: VisitInput): Assessment {
  const age = num(f.age)
  const w = num(f.weight)
  const h = num(f.height)
  const gaw = num(f.gaw)
  const gad = num(f.gad) ?? 0
  const fmf = num(f.fmf)
  const bmi = w && h ? w / Math.pow(h / 100, 2) : null
  const map = meanArterialPressure([[f.s1, f.d1], [f.s2, f.d2]])
  const parous = !f.nulli

  const high: string[] = []
  const moderate: string[] = []
  if (parous && f.prevhtn) high.push('High blood pressure or preeclampsia in a previous pregnancy')
  if (f.ckd) high.push('Chronic kidney disease')
  if (f.autoimm) high.push('Autoimmune disease (lupus or antiphospholipid syndrome)')
  if (f.diab) high.push('Type 1 or type 2 diabetes')
  if (f.chtn) high.push('Chronic hypertension')
  if (f.nulli) moderate.push('First pregnancy')
  if (age !== null && age >= 40) moderate.push('Age 40 or over')
  if (parous && f.interval) moderate.push('Pregnancy interval of 10 years or more')
  if (bmi !== null && bmi >= 35) moderate.push('BMI of 35 or more')
  if (f.famhx) moderate.push('Family history of preeclampsia')
  if (f.multi) moderate.push('Multiple pregnancy')

  const nice = high.length >= 1 || moderate.length >= 2 ? 'up' : 'none'
  const sogp: SogpState = fmf === null ? 'wait' : fmf <= SOGP_CUTOFF ? 'up' : 'none'
  const ga = gaw === null ? null : gaw * 7 + gad

  let overall: Level
  if (sogp === 'up' || (nice === 'up' && sogp === 'wait')) overall = 'up'
  else if (nice === 'up' && sogp === 'none') overall = 'review'
  else overall = 'none'

  const missing: string[] = []
  if (age === null) missing.push('age')
  if (bmi === null) missing.push('weight and height')
  if (map === null) missing.push('blood pressure')

  return { bmi, map, high, moderate, nice, sogp, fmf, ga, overall, missing }
}

export function timingAdvice(ga: number | null): string {
  if (ga === null) return 'Enter gestation to check the screening and aspirin windows.'
  if (ga < 77) return 'Before the 11 to 14 week screening window in the SOGP guideline. Rebook for the dating scan.'
  if (ga < 98) return 'Inside the 11 to 14 week screening window. Aspirin, if offered, should start before 16 weeks (SOGP).'
  if (ga < 112) return 'Past the screening window, but still before 16 weeks, when SOGP says aspirin should have started.'
  return 'Past 16 weeks. SOGP advises starting aspirin before 16 weeks; NICE advises it from 12 weeks. Late starts are a clinical judgement.'
}

export const gestationText = (ga: number | null): string => (ga === null ? '' : `${Math.floor(ga / 7)} weeks ${ga % 7} days`)
