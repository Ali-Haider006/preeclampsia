// Competing-risks model for preeclampsia, written from the published papers.
//
//   Prior (maternal factors):  Wright D et al. Am J Obstet Gynecol 2015;213:62.e1-10, fitted regression table.
//   Marker likelihood:         Wright D, Wright A, Nicolaides KH. Am J Obstet Gynecol 2020;223:12-23,
//                              with MoM values as defined in Tan MY et al. Ultrasound Obstet Gynecol 2018;52:186-95.
//
// STATUS: agrees with an independent implementation (golden/reference-independent.json).
// NOT checked against the FMF online calculator. The interface shows its output only as an
// experimental estimate (see estimate.ts); do not present it as a clinical result.

export const FMF_ENGINE_STATUS: 'pending' | 'validated' = 'pending'

export type Race = 'white' | 'black' | 'southAsian' | 'eastAsian' | 'mixed'
export type Parity = 'nulliparous' | 'parousNoPE' | 'parousPE'

export interface MaternalFactors {
  ageYears: number
  heightCm: number
  weightKg: number
  race: Race
  chronicHypertension: boolean
  /** Systemic lupus erythematosus or antiphospholipid syndrome. */
  sleOrAps: boolean
  ivf: boolean
  /** Mother of the patient had preeclampsia. */
  familyHistory: boolean
  /** Type 1 or type 2 diabetes. */
  diabetes: boolean
  parity: Parity
  /** Gestation at the last delivery, weeks. Parous women only. */
  prevGestationWeeks?: number
  /** Years from the last delivery to this conception. Parous women with no previous preeclampsia only. */
  intervalYears?: number
}

/** Multiples of the median. Leave a marker out if it was not measured. */
export interface MarkerMoMs {
  map?: number
  utaPi?: number
  plgf?: number
}

export const PRIOR_SD = 6.8833
const LOWER_WEEK = 24

const clamp = (x: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, x))

/** Mean gestational age (weeks) at delivery with preeclampsia, from maternal factors. */
export function priorMean(f: MaternalFactors): number {
  const age = clamp(f.ageYears, 12, 55)
  const height = clamp(f.heightCm, 127, 198)
  const weight = clamp(f.weightKg, 34, 190)
  let mu = 54.3637
  if (age >= 35) mu -= 0.206886 * (age - 35)
  mu += 0.11711 * (height - 164)
  if (f.race === 'black') mu -= 2.6786
  if (f.race === 'southAsian') mu -= 1.129
  if (f.chronicHypertension) mu -= 7.2897
  if (f.sleOrAps) mu -= 3.0519
  if (f.ivf) mu -= 1.6327
  if (f.parity === 'parousPE') {
    const prev = clamp(f.prevGestationWeeks ?? 40, 24, 42)
    mu += -8.1667 + 0.0271988 * Math.pow(prev - 24, 2)
  }
  if (f.parity === 'parousNoPE') {
    const prev = clamp(f.prevGestationWeeks ?? 40, 24, 42)
    const interval = clamp(f.intervalYears ?? 3, 0.25, 15)
    mu += -4.335 - 4.15137651 / interval + 9.21473572 / Math.sqrt(interval) + 0.01549673 * Math.pow(prev - 24, 2)
  }
  if (!f.chronicHypertension) {
    mu -= 0.0694096 * (weight - 69)
    if (f.familyHistory) mu -= 1.7154
    if (f.diabetes) mu -= 3.3899
  }
  return mu
}

// Complementary error function (Numerical Recipes erfc, fractional error below 1.2e-7).
function erfc(x: number): number {
  const z = Math.abs(x)
  const t = 1 / (1 + 0.5 * z)
  const r = t * Math.exp(-z * z - 1.26551223 + t * (1.00002368 + t * (0.37409196 + t * (0.09678418 + t * (-0.18628806 + t * (0.27886807 + t * (-1.13520398 + t * (1.48851587 + t * (-0.82215223 + t * 0.17087277)))))))))
  return x >= 0 ? r : 2 - r
}
const normalCdf = (z: number) => 0.5 * erfc(-z / Math.SQRT2)

// Mean of log10 MoM in pregnancies with preeclampsia, by gestational age at delivery g (weeks): b0 + b1*g until it reaches 0.
const MARKERS = {
  map: { b0: 0.088997, b1: -0.0016711, limit: 0.1224076 },
  utaPi: { b0: 0.5861, b1: -0.014233, limit: 0.4216152 },
  plgf: { b0: -0.92352, b1: 0.021584, limit: 0.5655099 },
} as const
type MarkerKey = keyof typeof MARKERS
const ORDER: MarkerKey[] = ['map', 'utaPi', 'plgf']
// Covariance of log10 MoM, in the order MAP, UtA-PI, PlGF.
const COVARIANCE = [
  [0.00141396, -0.0002726, -0.0001907],
  [-0.0002726, 0.01630906, -0.0034539],
  [-0.0001907, -0.0034539, 0.03147225],
]

function invert(m: number[][]): number[][] {
  const n = m.length
  const a = m.map((row, i) => [...row, ...row.map((_, j) => (i === j ? 1 : 0))])
  for (let c = 0; c < n; c++) {
    let p = c
    for (let r = c + 1; r < n; r++) if (Math.abs(a[r][c]) > Math.abs(a[p][c])) p = r
    ;[a[c], a[p]] = [a[p], a[c]]
    const d = a[c][c]
    for (let j = 0; j < 2 * n; j++) a[c][j] /= d
    for (let r = 0; r < n; r++) {
      if (r === c) continue
      const k = a[r][c]
      for (let j = 0; j < 2 * n; j++) a[r][j] -= k * a[c][j]
    }
  }
  return a.map((row) => row.slice(n))
}

export interface Risks {
  /** Probability of delivery with preeclampsia before 37 weeks. */
  before37: number
  before34: number
  before32: number
  mean: number
}

/**
 * Risk of delivery with preeclampsia before a given gestation. With no markers this is the prior;
 * with markers the prior is updated by the likelihood of the observed MoM values.
 */
export function risks(f: MaternalFactors, moms: MarkerMoMs = {}): Risks {
  const mu = priorMean(f)
  const used = ORDER.filter((k) => typeof moms[k] === 'number' && (moms[k] as number) > 0)
  const obs = used.map((k) => clamp(Math.log10(moms[k] as number), -MARKERS[k].limit, MARKERS[k].limit))
  const inv = used.length ? invert(used.map((a) => used.map((b) => COVARIANCE[ORDER.indexOf(a)][ORDER.indexOf(b)]))) : []

  const weight = (g: number): number => {
    const z = (g - mu) / PRIOR_SD
    let w = Math.exp(-0.5 * z * z)
    if (used.length) {
      const d = used.map((k, i) => {
        const m = MARKERS[k]
        const cross = -m.b0 / m.b1
        return obs[i] - (g < cross ? m.b0 + m.b1 * g : 0)
      })
      let q = 0
      for (let i = 0; i < d.length; i++) for (let j = 0; j < d.length; j++) q += d[i] * inv[i][j] * d[j]
      w *= Math.exp(-0.5 * q)
    }
    return w
  }
  // Simpson's rule on a 0.01-week grid.
  const integrate = (a: number, b: number): number => {
    const n = Math.max(2, Math.ceil((b - a) / 0.01 / 2) * 2)
    const h = (b - a) / n
    let s = weight(a) + weight(b)
    for (let i = 1; i < n; i++) s += weight(a + i * h) * (i % 2 ? 4 : 2)
    return (s * h) / 3
  }
  const upper = Math.max(mu + 12 * PRIOR_SD, 120)
  const total = integrate(LOWER_WEEK, upper)
  const before = (g: number) => integrate(LOWER_WEEK, g) / total
  return { before37: before(37), before34: before(34), before32: before(32), mean: mu }
}

/** Closed-form prior risk, used to cross-check the numerical integration. */
export function priorRiskBefore(f: MaternalFactors, week: number): number {
  const mu = priorMean(f)
  const low = normalCdf((LOWER_WEEK - mu) / PRIOR_SD)
  return (normalCdf((week - mu) / PRIOR_SD) - low) / (1 - low)
}

export const oneIn = (p: number): number => 1 / p
