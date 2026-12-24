# Preeclampsia booking screen

Research prototype of a two-minute preeclampsia risk screen for the first antenatal visit. **Not for clinical use. Fictional data only.**

## What it does

- Applies the NICE NG133 risk-factor checklist.
- Applies the Pakistan SOGP 2022 cut-off (1 in 100) to an FMF risk entered by hand.
- Checks the screening and aspirin timing windows.
- Keeps a follow-up list for the current session.

## What it does not do yet

- It does not calculate the FMF risk. `src/engine/fmf.ts` is a stub. The engine will be written from the published papers and switched on only when it matches the FMF calculator on every case in `golden/answer-key.json`.
- It does not store anything. `supabase/migrations/0001_init.sql` holds the schema for saved fictional test cases; it is not wired to the interface yet.

## Run

```
npm install
npm test
npm run dev
```

## Rules

- No real patient data in this project or its database until ethics approval is in place.
- Every change to `src/engine` needs passing tests.
