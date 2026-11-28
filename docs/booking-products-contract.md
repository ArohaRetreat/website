# Approved mixed booking contract — website0.18.0 / API0.5.0

Kinds: day, individual, private, event. Typed requests add kind, adults (10+ on arrival), childrenAges (0–9), guests=adults+children, dates, units (empty for day/shared/event). Day/event are one local date with exclusive departure=date+1; actual window06:00–18:00 IST. Morning opening is host-configurable; breakfast/lunch included, meal-service times not promised. Stays11:00–11:00; legacy bookings retain snapshotted/default prior times and prices.

35 simultaneous adult site places,10 overnight adults, children excluded from adult quota but projected/countable. Ready rooms only. Private room max2 adults+2 children; ₹600000paise includes2 occupants, ₹150000/additional child. Shared adult sleeping place₹350000/night; children require private rooms until shared-child pricing defined. Day₹120000adult/₹70000child. Children array bound100 is an API payload bound, not an adult capacity charge. No payments/email.

Room bookings reserve whole units, individual bookings reserve explicit unit adult allocations for entire stay, day bookings reserve shared adult capacity, event enquiries are nonblocking until host quote accepted and host approval atomically checks exclusivity. Guest must accept current host event offer; no invented event tariff. Event/Day completions do not award stay credit. Promotions use one server-computed offer, events excluded. Config fields are prospective; old reservation totals/terms retained.

Every operation uses verified Google and existing active-host guards, strict schemas, version/idempotency, bounded DTO/cursors, audit/outbox privacy, expiry server clock. Day ledgers include departure morning and previous-day reads to discover legacy departure occupancy. All projections needed for shared resource checking are persisted in the same transaction; config guard serialises cross-type requests. Existing ledger entries remain valid through legacy interval fallback. Maintenance blocks affect unit occupancy; exclusive site blocks supported.

New host booking-action actions offer_event(amount paise) and accept_event (owner). Approval rejects unaccepted/unpriced events and conflicts. Cancellation frees inventory; note/date changes preserve owned permissions and original allocation pending approval. Host settings expose adult site/night limits, product rates and time windows; rate changes never rewrite existing confirmed totals. New UI and host actions share API policy.

### Pending request and hold policy

A request stays pending until a host records a decision or the guest withdraws it. For reservations, the API keeps the existing `expiresAt` field as the temporary inventory hold timestamp. The settings field `approvalHours` controls the hold duration. Quote expiry continues to use its existing quote lifetime.

Accepting a request uses current capacity and room allocation in the original reservation transaction. If the hold has ended, the original price and credits can be accepted only when the quoted promotion and credits are available. Unavailable capacity or benefits returns a conflict and leaves the request open. A visit window that has passed returns `VISIT_WINDOW_PASSED` on approval. The host can still decline and the guest can withdraw.

Validation: pricing/ages/room and shared allocation, temporal occupancy (including11AM turnover and morning day admission), event exclusivity/offer acceptance, legacy coexistence, cancellation/expiry/date changes, day credit exclusion, strict schemas/auth/idempotency/concurrency/rules. Firestore indexes unchanged unless actual queries change; provider readiness required before any new indexed query deployment.

Owner confirmed the fifth operating unit is the Master room in the main house. Preserve its `unmapped` ID; the scoped compare-and-swap migration changes only its name, type, adult capacity and activation/version. Existing rates and other host configuration stay intact. Future rooms remain closed. Event date changes require a fresh enquiry and accepted host offer.
