# OpenMusabaqa MDR — Minimum Data Requirements

This document records the minimum validation and anti-abuse requirements for user-submitted data. The shared source of truth is `src/lib/validation.ts`; server enforcement is centralised in `src/lib/http.ts` and the API routes, and client forms mirror the same rules.

## Field limits

| Field | Rule | Max length |
| --- | --- | --- |
| Username | Required on login; optional/auto-generated on org signup and judge creation. 3–32 characters after trimming and lowercasing; only `a–z`, `0–9`, `.`, `_`, `-`. | 32 |
| Password | Required; minimum 6 characters. Used on signup, login, password reset, admin reset, and judge creation/reset. | 128 |
| Email | Required where applicable; trimmed and lowercased; strict format + real-domain rules below. | 200 |
| Organization name | Required; at least 2 characters. | 120 |
| Display name / person name | Required for judges/participants; at least 2 characters for judges. | 120 |
| Country | Required before phone entry; selected from the ISO country list in `src/lib/countries.ts` (stored as the English country name). | 80 |
| Phone | Optional; if provided, must match the selected country's strict international format below. | 24 |
| City | Required on public registration; optional on admin/judge forms. | 80 |
| Address | Optional. | 200 |
| Participant identifier | Optional. | 80 |
| Surah / level name | Optional. | 80 |
| Reset / verification token | Required where applicable. | 200 |
| Live stage code | Required; 6 characters from the generated alphabet. | 6 |

Client inputs enforce these limits with HTML `maxLength`/`minLength`; the server rejects values over the limit with HTTP `400` even if the client is bypassed.

## Email requirements ("real email")

- Normalised to trimmed lowercase before storage and lookup.
- Must match a strict address regex:
  - local part 1–64 characters, no leading/trailing/consecutive dots;
  - domain labels 1–63 characters, no leading/trailing hyphens, at least one dot;
  - alphabetic TLD of 2–24 characters (or valid punycode).
- Temporary and disposable domains are rejected (e.g. `mailinator.com`, `yopmail.com`, `guerrillamail.*`, `10minutemail.com`, `temp-mail.*` and subdomains).
- Reserved test/placeholder domains and TLDs are rejected: `example.com`, `example.net`, `example.org`, `example.edu`, and `.example`, `.internal`, `.invalid`, `.local`, `.localhost`, `.test`.
- Organizations must additionally confirm ownership through the emailed verification link before their users can sign in.

## Phone requirements (country-driven)

- The country field must appear before the phone field and is mandatory for phone entry. The phone input is disabled until a country is selected.
- Changing the country clears the phone value so a number can never be saved under the wrong country.
- Formatting and validation use `libphonenumber-js` metadata keyed by the selected country's ISO code (resolved from the country name via `countryCodeFor`):
  - The number must be a valid number for the selected country (`parsed.country === selected ISO code`).
  - The saved value must equal the canonical international format exactly (`formatInternational()`), including spaces and the international dial prefix.
  - Example (Burundi): `+257 69 35 23 15`.
  - As the user types, the input is formatted live using `AsYouType` for the selected country (national trunk prefixes such as a leading `0` are handled).
  - The input caps national digits at the country's metadata maximum length, ignores extra digits, and clears pasted numbers whose calling code does not match the selected country.
  - Extensions are rejected; the stored value must be a plain phone number in canonical international format.
- Phone remains optional on registration/participant forms, but any non-empty phone must include a valid country; server APIs reject a phone without a country.
- Territories without phone-number metadata (`AQ`, `BV`, `GS`, `HM`, `PN`, `TF`, `UM`) cannot store a phone number; the field is disabled for those selections.
- Phone values are validated after `country` is parsed on the server and stored in the canonical international format.

## Form-by-form requirements

| Form / endpoint | Required fields |
| --- | --- |
| Organization signup (`/signup` → `POST /api/auth/register-organization`) | Organization name, valid real email, country, password (6–128, confirmed client-side). Organization phone optional but country-formatted; username optional (auto-generated if omitted). |
| Login (`/login` → `POST /api/auth/login`) | Username and password within limits; server normalises username. |
| Public participant registration (`/register/[slug]` → `POST /api/public/competitions/[slug]/register`) | Name, birthday (`DD/MM/YYYY`), country, city, at least one valid desired group. Phone optional but country-formatted; photo optional per its own limits. |
| Admin/judge participant create/edit | Name, country (UI), status/group as applicable; phone optional but country-formatted. |
| Judge creation (`POST /api/admin/judges`) | Display name; country required in the form when a phone is supplied; email optional (real-email rules); username/password optional (auto-generated when omitted). |
| Superadmin organization creation | Organization name, real email, country, admin display name, admin password. Phone optional but country-formatted. |
| Password reset / resend verification | Valid real email / reset token; password 6–128 on reset. |

## Rate limits and anti-abuse

All limiters are in-memory, per running server instance (documented limitation; use a shared store for multi-instance enforcement).

| Surface | Key | Limit |
| --- | --- | --- |
| Organization/admin login | IP + username | 5 failed attempts per 15 minutes |
| Organization/admin login | IP (all usernames) | 20 failed attempts per 15 minutes |
| Password reset request | IP | 5 requests per 15 minutes |
| Verification email resend | IP | 5 requests per 15 minutes |
| Live stage code entry | IP + competition slug | 5 attempts per 10 minutes |
| Live stage code entry | IP (all slugs) | 15 attempts per 10 minutes |
| Newsletter subscribe/unsubscribe | IP | 8 requests per 10 minutes |

- Successful login clears the IP+username counter (not the shared IP counter).
- Live stage counts wrong codes, invalid code formats, and unavailable-stage attempts; a successful unlock clears only that IP+slug counter.
- Login error responses remain generic (`Invalid username or password`) to avoid account enumeration.

## Change policy

1. Update `src/lib/validation.ts` first for any new limit, email rule, or phone rule.
2. Mirror it in the client component / shared input and enforce it in `src/lib/http.ts` or the route.
3. Update `tests/validation.test.mjs` (and related tests) and this MDR.
4. Server rules are authoritative; client-side `maxLength` and formatting are UX helpers only.
