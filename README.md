# Preeclampsia booking screen

Research prototype of a two-minute preeclampsia risk screen for the first antenatal visit. **Not for clinical use. Fictional data only.**

## What it does

- Applies the NICE NG133 risk-factor checklist.
- Shows an experimental risk of preterm preeclampsia from the published competing-risks model (maternal factors, plus MoM values when entered).
- Applies the Pakistan SOGP 2022 cut-off (1 in 100) to an FMF risk entered by hand, or to the estimate when it includes a MAP MoM.
- Checks the screening and aspirin timing windows.
- Keeps a follow-up list for the current session.

## What it does not do yet

- The built-in risk is experimental. `src/engine/fmf.ts` implements the published competing-risks model (prior from maternal factors, update from MoM values) and agrees with an independent implementation on 36 fictional cases (`golden/reference-independent.json`). `src/engine/estimate.ts` maps the form to it. It has not been verified against the FMF calculator and is labelled so on screen.
- The estimate is compared with the SOGP cut-off only when it includes a MAP MoM; maternal factors alone do not complete the SOGP pathway.
- It does not convert raw blood pressure, Doppler or PlGF readings to MoM values. Those equations (Tan 2018, Appendix S1) are not implemented.
- Signed-in testers can save fictional test cases and send feedback (Supabase, email-link sign-in). Without sign-in, nothing is stored.

## Run

```
npm install
npm test
npm run dev
```

## Rules

- No real patient data in this project or its database until ethics approval is in place.
- Every change to `src/engine` needs passing tests.
