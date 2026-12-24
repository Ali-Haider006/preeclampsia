// Built-in competing-risks engine: NOT IMPLEMENTED YET.
//
// Plan: implement the published model (Wright 2015; Tan 2018 Appendix S1; Wright, Wright & Nicolaides 2020)
// from the papers, then require agreement with the FMF online calculator on every case in
// golden/answer-key.json before this is switched on. Until then the app asks for the FMF result by hand.

export const FMF_ENGINE_STATUS: 'pending' | 'validated' = 'pending'

/** Returns N in "1 in N" for preterm preeclampsia, or null while the engine is not validated. */
export function builtInFmfRisk(): number | null {
  return null
}
