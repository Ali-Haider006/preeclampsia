# Preeclampsia booking screen

Research prototype of a two-minute preeclampsia risk screen for the first antenatal visit. **Not for clinical use. Fictional data only.**

## What it does

- Applies the NICE NG133 risk-factor checklist.
- Applies the Pakistan SOGP 2022 cut-off (1 in 100) to an FMF risk entered by hand.
- Checks the screening and aspirin timing windows.
- Keeps a follow-up list for the current session.

## What it does not do yet

- It does not calculate the FMF risk. `src/engine/fmf.ts` is a stub. The engine will be written from the published papers and switched on only when it matches the FMF calculator on every case in `golden/answer-key.json`.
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
