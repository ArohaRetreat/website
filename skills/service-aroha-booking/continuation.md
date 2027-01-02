## Host Studio 0.36.0 candidate · #250

At 375, 768 and 1280px verify the header action for managers, hidden creation controls for viewers, Hrudhi’s composer, the month grid, queue labels, account switching, the staff module picker and the editor rail. Check the scroll position of the header and the Save draft action. Exercise keyboard focus and delayed reads. See [the host guide](../../docs/website-host-guide.md).

Delay a Studio lookup and check Hrudhi’s name, activity, completion, error and New chat. Check dashboard and list placeholders on phones and desktop, keyboard focus, reduced motion and the portrait fallback. The same host stylesheet covers People & access and website editing. Keep the guest booking route independent.

Review the actual controls in bookings, People & access and the editor with synthetic data. Check the guest picker inside New booking, booking tabs, filters, invite-code validation and toolbar wrapping at 320 and 390 px. Confirm palette and typography changes follow the signed-in account across frames. scripts/testing/verify-build.mjs checks the final host stylesheet order and guest exclusion. Keep visual acceptance separate from deployment.

Test **Browse samples** in [pre-production practice mode](../../docs/website-host-guide.md) with node --test tests/sample-studio.test.mjs. Keep the 12 visits in memory, separate from the signed-in desk cache. Reconcile the ledger, guest balances and Agent chart. Verify viewer restrictions, Reset, Exit, zero live calls from sample tasks and production bundle exclusion.

The [remaining Studio pages](../../docs/website-host-guide.md) use website/studio-pages.css and existing retreat media. Check one page heading above the task tabs, manager-only actions, room status text and readable ledger amounts at 320 and 1440 px. Keep Front desk and Agent separate from these compact headers. Use synthetic visits only. Verify the hosted assets separately from local fixture screenshots.

Check the [desk and Agent](../../docs/host-agent.md) with a viewer and manager, concurrent arrivals, a day change in India and a fixed sample clock. Verify that every booking action still uses the existing confirmation panel.

The four queues use server counts and filtered searches. Maintain the [Agent mode contract](../../docs/host-agent.md) and the executable skills under website/host-agent/skills. The conversation orchestrates reads and reviewed actions through Studio. Preserve the separate pre-prod-only identity gate, manager checks, version validation, same-key recovery and server attendance rules. Run node --test tests/host-agent.test.mjs tests/frontdesk.test.mjs and exercise both roles at phone and desktop widths with synthetic data.

The front desk day arc and Agent tree are documented under Living farm scenes in the same contract. Run node --test tests/studio-living.test.mjs. Stage and upload the three studio-*.webp objects before a pre-prod deploy; the preflight rejects missing media.

Exercise guest → loyalty → visits → selection and ID upload → confirmed check-in using isolated fixtures. Verify the activity list, role gates, interrupted plans and that only the matching saved action enables continuation.

Run node --test tests/sample-studio.test.mjs for the synthetic clock, role gates, attendance agreement with the booking domain, reset and UI isolation. Never pass the signed-in booking client into the practice session.

Based on preprod b440308. Check the linked PR and live release metadata for delivery state. Synthetic tests do not establish live account, inbox or telemetry acceptance.

## Shared-room check-in recovery · issue #224

Website 0.34.14 names the turnover block and lets booking managers review assigned rooms and confirm readiness in the check-in panel. The API still enforces room readiness, shared sleeping-place capacity, access, and versions. A confirmed check-in uses the mutation response, and an interrupted request keeps its idempotency key. This Hosting change uses one existing workspace-only read when a host opens room review and the existing readiness write for each room they explicitly confirm. No polling or data migration is required.

## Host checkout confirmation · issue #221

Website 0.34.13 offers direct checkout from the checked-in row or booking details, including legacy options. A single confirmation records actual departure through the existing checkout action. The confirmation can show an outstanding balance, and a successful action is displayed from the mutation response. This is a Hosting release.

## Guest booking navigation and loading · issue #218

Website 0.34.11 adds a shared startup shell, active navigation, screen transitions and progress feedback to the guest portal. Reduced motion and keyboard navigation keep screen changes immediate. Account reads retain the current screen until the destination is ready and discard responses superseded by a newer destination. Website 0.34.12 lets the header wrap at narrow widths, including during font loading. This is a Hosting release.

## Full-range promo discounts · issue #215

The shared promotion cap is 100% for creation and updates. New fully discounted promo bookings keep the published subtotal and discount and use a versioned complimentary invoice with zero due. Release the API and mail workers before website 0.34.10.

## Invitation code validation · issue #212

Host Studio applies the booking API's existing limit for each discount type before submitting a promo. Percentage offers accept 1–50%. Fixed discounts accept whole rupees through ₹1,00,000 and are sent as paise.

## One-booking acceptance · issue #101

Pre-production website 0.34.8 offers a one-booking run in the [booking acceptance lab](../../docs/preprod-booking-e2e-v1.md). It checks a labelled day visit, approval, delivery status, private PDF access and cleanup through existing authenticated APIs. Inbox appearance and real-device checks are recorded separately.

## Guest WhatsApp follow-up · issue #200

The guest portal shows the required follow-up after a successful online request. The WhatsApp link prefills a message containing the booking reference. Pending booking details keep the same action for returning guests. The click reveals the next action in the portal. Host decisions still use the shared booking domain. See the [concierge guide](../../docs/booking-concierge-v1.md#required-whatsapp-follow-up).

## Request review and reminders · issue #197

Pending status follows decisions. The inventory ledger still uses the temporary timestamp in `expiresAt`. Approval after that timestamp rechecks capacity, promotion limits and available credits through the shared domain. See the [booking contract](../../docs/booking-products-contract.md#pending-request-and-hold-policy) and [mail rollout](../../docs/preproduction-email-operations.md#pending-request-reminders).

## Material 3 preprod review — 7 November 2026

Issue111: website0.30/API0.15. Read [interface contract](../../docs/material-studio-v1.md). Shared Material controls/roles and responsive booking/Studio surfaces; visible visit choices; legacy booking options grouped. New email-v5-status includes cancellation Hrudhi; oldv4 renderer retained. Preprod new-mail Reply-To explicitly retreataroha@gmail.com; existing immutable jobs preserved. No domain/API contract/index/data migration. Deploy API+email dispatch/retry and exact-source Hosting only after checks; production held. Source preparation is not deployment or owner acceptance. Fresh private receipts: local/material-release/.

## Prepared manual booking and loyalty — 6 November 2026

Issue114/111: website0.27.0/API0.13.0, external contract1.3.0/121operations. Read [contract](../../docs/api/manual-booking-loyalty-v1.3.md). New customer alias/linking, nightly wallet, search-first host modules and guest redemption share transactional policy. Source prepared; verify CI and actual environment release before claiming deployment. Preprod first, independent selected production promotion; frozen email-v3/PDF-v4, CMS/Natura and unrelated bookings preserved. New credit invoices use pdf-v4-loyalty; manual confirmations email-v4-manual. Never replay historical emails or award bulk historical credits. Matching derived-search migration is CAS guarded and dry-run first. Real guest changes belong only in private delivery receipts.

## Issue101 acceptance update — 5 November 2026

Preprod0.23.6 at9b48639ed2f9ab24b2f1903c8a0cee490178b3b3 passed current-head CI and Hosting verification (PR102). Read the [coverage catalog](../../docs/booking-test-coverage.md) before saying all scenarios passed. Live Safari completed a day-request/approval/three delivered emails/private PDF/cancellation flow; 24 reusable HTTP emulator scenarios passed on exact feature source27341dc. The full live matrix and second-identity/inbox gates remain pending. Production and CMS were preserved; do not resend old private-booking confirmations. The0.23.7 report-processing timing correction is separate from live booking/business trace evidence.

## Current operating baseline — 5 November 2026

Production is website0.24.2/API0.9.1 at83eba94b15ec1741925cb0f1c909ef7c1e61480d. Preprod baseline is website0.23.5/API0.8.5 at7a22e36458e192382e5391a4a32d707b030b4b21. Both environments have Website changes and Bookings under the same access-controlled Host Studio, approved email-v3 and operational PDF-v4. Email uses the actual verified booking recipient and configured host, with TEST subjects/documents in preprod. Shared members and isolated preprod booking/CMS collections remain separate. Main and preprod are permanent protected environment branches; direct cross-environment merges are forbidden.

Issue101 adds observable preprod acceptance tools; read [test contract](../../docs/preprod-booking-e2e-v1.md). Run reports distinguish emulator/unit/API/browser outcomes; no synthetic production booking, custom-token Google impersonation or replay of Mithun confirmations is authorized. Keep incomplete checkout receipt/payment ledger/feedback automation under issue70 visible. Current local evidence: local/test-evidence/. Historical notes below are retained as history and do not override this baseline. Verify live release metadata before relying on these revisions.

## Website0.21.0 / API0.7.0 — issue70, preprod guest concierge (prepared)

Owner approved the dates/party → recommended options → contact/review prototype for preprod integration. Read [guest contract](../../docs/booking-concierge-v1.md). New guest entry booking-concierge-entry.mjs/mjs/css and booking-options.mjs is selected only in a pre-prod build at /book/. Uses existing authenticated API config/availability/quotes/profile/create/detail/cancel/offers/date-change/communications; no fixture service or seed state. Production guest/Studio entries remain unchanged. Email/PDF design snapshots frozen; new mail lifecycle, payment ledger and feedback scheduling are not part of this guest release. Deployment state/evidence must be read from local/release-evidence/aroha-concierge-preprod/handoff.md and provider receipts; this note alone is not proof of deployment.

## Website0.20.0 / API0.7.0 — issue65 (pre-production only, prepared)

Add isolated pre-production collections, tester-only booking API, separate Functions codebase/Hosting site, forced test inbox and separate RUM tag. Request acknowledgement/host review messages and approval confirmations with private versioned invoice PDFs use atomic jobs, idempotency, bounded retries and signed status webhooks. Central versioned runtime metadata controls environment-specific RUM/server destinations. Read [contract](../../docs/preproduction-email-contract.md) and [operations](../../docs/preproduction-email-operations.md).

Source implementation and emulator verification do not establish deployment or real Resend/tenant delivery. Production remains website0.19.0/API0.6.0; CMS8 and Natura0.6.1 remain intact. DNS/key setup awaits the scoped action-time approval. Real billing address/payment instructions remain missing; production mail stays blocked. Current task branch feat/preprod-booking-emails, issue65; evidence local/release-evidence/aroha-preprod-emails. No production records or media were changed. See email continuation for current check/deployment status.

## Website0.19.0 / API0.6.0 — issue63

One access-controlled `/admin/` shell retains Website changes and Bookings frames and unsaved editor drafts. People & access independently grants website access and booking viewer/manager capability; legacy defaults are preserved, owner/peer protections remain, module edits require expectedVersion, and server/storage checks enforce grants. `/admin/bookings/` redirects to `/admin/#bookings`. Internal module routes are not separate access domains.

Guest `/book/#profile` saves versioned name/international phone; verified Google email is server-derived. Final booking form inherits editable contacts and saves a per-reservation snapshot. New bookings require supplied or saved valid contact; existing reservations remain intact. Phone syntax is validated, not OTP verified. Exclusive dates include both first/last dates and reserve continuously first morning through final18:00, including intervening nights. Accommodation requires explicit host agreement. Existing single-day snapshots/prices/credits remain unchanged.

[Booking platform contract](../../docs/booking-platform-v2.md) owns details. New service-booking-observability owns provider aroha.booking schema2, server-enriched contact.phone, real trace correlation and scheduled durable outbox. Phone never enters OTLP attributes/logs/metrics, browser payloads or URLs; names/email/notes/ages excluded. Optional detailed form observations retain monitoring consent; essential server/transaction outcomes do not depend on optional analytics. Deploy rules/index metadata and exact worker query readiness before API+worker, then exact-source Hosting with pinned Natura. No CMS seed replacement, synthetic production bookings, email, payments or narration. Actual delivery evidence belongs to local/release-evidence/aroha-0.19.0; do not infer deployment from prepared source.

## Booking polish0.18.1 — issue61

Guest booking follows the existing pre-paint IST/manual atmosphere across every surface. booking.css uses semantic palette/action/ink tokens and CSS-switched original white/forest logos; no photo filtering. Form fields use balanced columns; radio sizing and calendar typography corrected. booking.mjs owns short interruptible WAAPI entrances, month transitions and symmetric dialog closure. Keyboard/reduced-motion paths immediate, close/reopen cannot close a replacement, pagehide/preference change cancel animations. Do not animate each date or form edit. Host Studio stays a distinct daytime administrative workspace. API0.5.0 and all business/data policies unchanged. Read local/release-evidence/aroha-0.18.1 for actual delivery/browser evidence.

## Mixed booking structure — 3 November 2026

Issue59 / website0.18.0 / API0.5.0 prepared. Owner approved day1200adult/700under10, shared3500person/night, private6000room/night includes2occupants +1500additional under10 (max2adults/2children),35 simultaneous adults with child counts separate,10 overnight adults, flexible morning through18IST and11–11 stays. Latest table includes oneadult+onechild6000. Named fifth operating room Master room (idunmapped); open through scoped config migration, retain all other host edits. Source products.mjs/domain/store/contract and booking.mjs/css; docs/booking-products-contract.md. Defaultdayopening06:00 configurable; no meal service timing invented. Under10s use private rooms until shared-child policy defined. Events hostquote/guestacceptance/approval; optional expiring exclusive offer holds. Existing overnight invoices/times preserved, old ledgers discovered on previous day, overdue checked-in presence fails closed. Shared/private allocation and all capacities are transactional. Read current release receipts under local/release-evidence/aroha-0.18.0 before claiming CI/deployment/browser results. Email/payments/audio parked; no synthetic production reservations.

## Actual leaf icon correction — 3 November 2026

Issue56 reopened: owner rejected the0.17.3 silhouette as a shape rather than an icon. Website0.17.4 booking.css and calendar-leaf.svg replace it with a botanical line illustration with stem/veins around selected date text, green/day and white/sunset; no selection or clock/API/CMS/booking changes. Current implementation/deployment/browser receipts in local/release-evidence/aroha-0.17.4. Prior production0.17.3 source2a9bdc3 / Hosting1e529bd8ce6ec10a remains until current receipts prove publication. Header refinement retained.

## Calendar leaf refinement — 3 November 2026

Issue56 / website0.17.3 changes guest calendar endpoint appearance and restores existing IST atmosphere before paint on /book/. Green leaf/white date in daylight, white leaf/green date on dark calendar in sunset. Selection/typed dates/range/keyboard/aria behavior stays intact; no API/CMS/booking/host changes. Source booking.css and scripts/build-website.mjs. Header0.17.2 source80dff7b / Hostingea0a5fdef222e794 is retained. Exact merge/deployment/check/browser receipts in local/release-evidence/aroha-0.17.3. Chrome extension became available after earlier Work-settings browser denial; fresh inventory required. Do not infer OAuth/booking writes/physical-device acceptance from calendar visual checks.

# Production booking continuation — 3 November 2026

Issue50 / PR51 now include production activation authorised by the owner after the local prototype. Owner confirmed no existing offline commitments and selected host-agreed pricing. Website0.17.0 / API0.4.0 are prepared; source merge, index readiness, provider deployment and live verification must be checked from actual release receipts, not inferred from this note.

Source: functions/booking/{domain,store}.mjs and contract.json; website/booking.mjs, booking-api.mjs and booking.css. Routes /book/, /admin/bookings/ and /api/v1/booking/*. Existing Website changes editor remains /admin/ and opens booking management in a new tab to preserve unsaved work. Public guest login completion opens /book/; restored sessions do not loop-redirect.

Initial production data has no demo people, bookings, rates or offers. Four identified two-person units open under a10-person site cap; unidentified fifth and future rooms closed. Explicit actual name/readiness is required to open those units. Null pricing means agreed with host, never free. No payments or automated email. Initial approval window24h and cancellation before arrival, with prospective settings and snapshotted terms.

Production authorization uses verified/non-revoked Firebase Google identity and active admin/superadmin checks inside host transactions. Nightly ledgers/config guard atomically prevent overbooking across instances. Quotes/version/idempotency, delayed-expiry correctness, date-change replacement, global promo-use queries, private contact and cursor scopes are covered. Overlapping/adjacent completed reservations coalesce into one lifetime stay credit. Own active reservations are supplied independently of25-record history pages. No booking collection is readable/writable directly by browser clients.

Local evidence:145 application tests (117 existing,22 prototype,6 production domain/DOM cases);21 foundation tests; production build; synthetic OTLP test;4 broad API/emulator cases covering existing CMS/member lifecycle plus production identity/concurrency/approval/cancellation, date change/expiry/loyalty/contact/cursors and global promo limits/direct rule denial. All passed in isolated demo-aroha; emulator owner/env and export-disable settings are removed before deployment. Actual Google browser writes and phone/visual acceptance remain separate/unverified while browser automation is disabled.

Production prerequisite: firestore.indexes.json query/credit indexes READY and exact read-only query probes before API/UI use. Metadata TTL affects only quote/cursor/request housekeeping; no reservation correctness depends on deletion timing. Existing production CMS snapshot is version8 and was hashed privately before release. Existing live Hosting0.16.3 was475c53d9fb33a56b at inspection; recheck if another release occurs. Pinned Natura export0.6.1 is available from /private/tmp/aroha-domain-release/dist/design and must be composed/verified against its pinned revision.

Deploy existing aroha-website Functions codebase/API first with production owner/secrets preserved, then the clean tested merged Hosting source through the observed deployment wrapper. Hash checks include guest/booking-host pages and new assets; unauthenticated booking state must return401. Do not make synthetic production reservations without explicit authorization. User-requested activation permits real guest requests, not fabricated verification bookings. Record provider revision, Hosting hashes, each ingestion receipt and tenant searchability independently. Email delivery is not_configured; future integration needs an explicit cutover/replay policy. Rollback must preserve bookings, ledgers, membership and configuration; pause new requests while retaining management if necessary.

## Preprod refinement0.22.0 / API0.8.0 — issue83

Read docs/booking-refinements-v1.md. New exclusive quotes use configurable eventDayRate3000000paise/day, inclusive first/last days, pending inventory hold and one host availability approval. Legacy unpriced/host-offer events keep their old acceptance path. Public bounded calendar exposes date/available only from environment ledgers/shared product policy; guest date picker loads/retries/fails closed and rechecks on changes. Enquiries on both public routes require current sign-in and never create reservations; account separates Enquire and Book. Current release state must come from ignored local/release-evidence/aroha-booking-refinements/handoff.md, not this prepared note. Production not authorised for this change. Existing email/PDF stage integration remains issue70.

## Scoped CRUD and lifecycle candidate — issue105/70

API0.12.0/contract1.2.0 and website0.26.0 implement the authorized full-CRUD expansion, including manual payment/reversal ledger, receipts/checkout statements, private feedback and new lifecycle notifications. See docs/api/platform-v1.2.md. Shared platform services also cover CMS/access, profile erasure, media and sponsored clients; existing Studio routes reuse them. Legacy mcp-readonly token ceilings remain unchanged. Source tests and actual deployment are separate; no live customer/booking/payment/email writes are authorized for testing. Deploy ready indexes plus API and affected email workers while preserving provider env/secret bindings and existing CMS/booking/media baselines.

## Host Studio0.28 — issue111

The missing navigation/decision redesign is implemented against existing API0.13/contract1.3: Needs review landing queue, grouped daily/guest/setup navigation, header Add booking, aligned responsive rows, replacing Next/Previous pages, one reviewed acceptance/inline decline and separate utilities/history/allocation. Read docs/host-studio-ux-0.28.md for actual scope and remaining boundaries. No backend/data/CMS/template changes. Production guest concierge is already live; older preprod-only entries above are historical. Verify actual source/Hosting receipts separately; this source note alone is not deployment proof.

## Front desk v2 preprod candidate — issue111

Website0.29/API0.14/contract1.4 implements the approved compact guest-first workspace. Read docs/host-studio-frontdesk-v2.md. Sources website/frontdesk.{mjs,css}, platform/host.mjs, booking/desk.mjs. The derived fields/indexes need preprod readiness/backfill before Hosting. Existing booking actions, manual quote/confirmation and policy remain authoritative. Production is explicitly held for owner review; do not infer approval from green tests or preprod deployment. Verify actual release receipts separately.
