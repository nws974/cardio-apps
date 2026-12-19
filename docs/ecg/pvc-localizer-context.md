# Active Context — PVC / VT Localizer

**Archetype:** Interactive clinical tool, single-file setup

**Last updated:** 2026-12-05

## Purpose & scope

Build an app that uses 12-lead ECG morphology to suggest the likely anatomical origin or exit region of a premature ventricular complex (PVC) or monomorphic ventricular tachycardia (VT). For each candidate region, explain which ECG features support it and which leave the localization uncertain.

## Status

Active, defining the first prototype. The development stack and localization rules are open.

Proposed first prototype for clinician-led learning and case review:

- Start with suspected idiopathic outflow-tract PVCs and monomorphic VT. Compare RVOT and LVOT regions and show an indeterminate result when the available features cannot distinguish them. Consider fascicular and other patterns after the first version has been tested. Treat suspected scar-related VT as a separate future scope with an explicit distinction between exit region and circuit location.
- Enter ECG features manually. Start with QRS polarity and morphology in the relevant leads, precordial transition, and sinus-beat transition where the chosen algorithm requires it. Allow missing or ambiguous observations and identify any feature that would help resolve the result.
- Show a short list of candidate regions, the supporting and conflicting features, and a source link for each rule applied. Defer ECG image upload until the manual workflow is proven useful.

## Decisions

- 2026-12-05 — Set up a dedicated project for anatomical localization of PVCs and VT from the ECG.

## Open questions

- Which published localization rule best fits the first use case? Compare its required ECG inputs, study population, and EP reference standard before turning it into app logic.
- What should count as a correct result when mapping identifies adjacent sites or an exit region only? Define the anatomical labels and scoring before validation.
- Which example ECGs can be used? Start with published or de-identified examples with a reported EP mapping or ablation result. Include misleading, incomplete, and out-of-scope examples.

## Next action

Select one published RVOT/LVOT algorithm and turn it into a worked example with the required inputs, candidate regions, explanation, and conditions for an indeterminate result.
