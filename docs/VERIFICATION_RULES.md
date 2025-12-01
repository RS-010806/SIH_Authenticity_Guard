## Verification Rules & Signals

This document mirrors the ineligibility criteria shared by the ministry and clarifies how `backend/main.py` enforces them.

### 1. Institute and Qualification blocks
- Reject applicants from IITs, IIMs, IIITs, IISERs, NLUs, and NID. The rule matches either the acronym or full name in a case-insensitive manner.
- Reject professional degrees: CA, CMA, CS, MBBS, BOS, MBA, or any string containing those acronyms/phrases.

### 2. Employment and training status
- `employment_status` must be `unemployed`. Any other state sets `employment_clear=false`.
- If `currently_in_central_or_state_scheme` or `has_completed_nats_or_naps` is `true`, the candidate fails `scheme_clear`.
- Free-text `skills_or_training` is treated as a soft flag so reviewers know to inspect ongoing programs.

### 3. Scheme registry
- `scheme_names` are normalized to lower-case and intersected with `RESTRICTED_SCHEMES` covering NATS, NAPS, PMKVY, Startup India Seed, Atal Incubation, Tourism Skill Council, etc.

### 4. Income
- Income must be **strictly below** INR 800,000. Anything higher reports a blocking violation.

### 5. Document intelligence
- Aadhaar: must be 12 digits and appear in `document_registry.aadhar`. Watchlist, fraud counts, or blacklist entries become high-risk warnings.
- Passport: validates the `A1234567` pattern, expiry, and blacklist status.
- Education certificate: enforces the `EDU-STATE-YYYY-###` format and shared registry metadata.
- Income certificate: enforces the `INC-STATE-YYYY-###` pattern, fetches the assessed income, issuing authority, status (valid/flagged/watchlist), and feeds the number into an analytical reconciliation.
- Optional docs (income/address/other) are decoded to ensure the payload is not tampered with; extremely small payloads raise warnings.

### 6. Income reconciliation
- Declared household income must align (±₹50k tolerance) with the authoritative `assessed_income` from the certificate registry.
- Certificates that are flagged/watchlisted or whose assessed income exceeds INR 0.8M instantly fail eligibility.
- Missing or unregistered income certificates emit blocking flags because financial background cannot be confirmed.

### 7. Reference profiles
- Aadhaar is used to locate a curated profile snapshot. If found, mismatches in income, employment, criminal records, or blacklist flags trigger reference warnings.
- Missing Aadhaar entries also create a manual-review warning, helping operators identify untracked candidates.

### 8. Risk score
- Risk score is deterministic: `0.15 * rule_flags + 0.1 * doc_flags + 0.05 * reference_flags`, capped at 1.0. Any flag makes the applicant temporarily ineligible until cleared manually.

### 9. Response contract & exports
`VerificationResponse` returns:
- `eligible` boolean
- `risk_score`
- `flags` (policy blockers)
- `warnings` (document or reference anomalies)
- `document_results` with per-document notes
- `reference_matches` from registry snapshots
- `checks_summary` to drive dashboards
- `analysis_metrics` (declared vs certified income, document count, employment status, etc.)
- `submitted_profile` echo for the decision console

`POST /export-analytics` reruns the entire verification server-side (so exports cannot be tampered with) and streams a CSV that includes every section above, making it suitable for uploading into the central MIS or emailing to ministry reviewers.

