# Host Studio Agent mode

Hrudhi is the host guide in Agent mode. Each reply has a name and portrait. During a lookup, open the activity list to see which Studio skills ran and whether each read completed. Starting a new chat discards pending replies. The guide uses the existing English planner and permission checks. No external model receives guest information.

Website 0.36.0 candidate, issue #250. Bookings opens in Agent mode. The conversation has a shared collapsible Studio sidebar, phone drawer and task shortcuts. Chat and Tasks appear after the first turn. The composer moves below the conversation on the first turn. This is a guided English assistant for authenticated hosts. It uses the Studio session and local intent matching. There is no third-party chat provider, cloud transcript, background poller, automatic write, or new permission. The guest portal and public Hrudhi pilot have separate purposes.

## Conversation

The manager’s **New booking** control is in the header alongside the account menu. On phones the button shows a plus sign. The plus sign inside the composer opens actions for the conversation. Viewers and the isolated practice workspace have no booking creation control.

The [planner](../website/host-agent/planner.mjs) recognises booking references, guest lookup, visits, rooms, arrivals, requests, departures, check-in, checkout, private ID review, updates, walk-ins and reports. A host may connect up to four requests with **then**. The assistant asks for missing details, offers numbered matches and waits for a choice. Independent reads run in sequence. Host selections resume the remaining steps for that exact guest or booking. For example, “Loyalty points for Mira then show their bookings then check out” pauses for a guest match, retrieves credits and visits, and pauses again for the booking. The latest detail determines which actions can be reviewed. Selecting a result or opening a panel never confirms checkout.

The [skill registry](../website/host-agent/skills/index.mjs) maps supported intents to executable handlers and restricts reads by API channel. The accompanying SKILL.md files describe the procedures for maintainers. The browser executes local modules. It displays a task plan, followed by a record of the actual reads with skill names, progress, outcomes and pending choices. Only authored labels and counts enter this activity list. No hidden reasoning, raw requests, error bodies or document data are displayed there. An unsuccessful read stops the remaining work.

A review pauses the chain. After a successful matching panel action the host chooses **Continue** to resume any remaining steps. A saved ID means a photo is ready for review. This alone cannot check anyone in. Walk-ins open the separate manual workflow and end the conversation plan. A new request replaces the pending plan. Unsupported requests show examples. Dates outside the supported reporting windows belong in Calendar.

The [controller](../website/host-agent/agent.mjs) holds only the active conversation in the masked booking document. New chat discards the pending selection and invalidates requests in flight. Exiting the workspace discards chat. Each tool call uses the current account guard before and after the request. Role and membership checks remain server-owned. Chat cannot supply an operation name, grant, endpoint, identity claim or arbitrary mutation payload. Only locally authored templates use limited Markdown for headings, ordered steps, bullets, emphasis, code and quotes. Guest and API strings are rendered as text. Charts have matching numeric tables. CSV contains only labeled aggregate numbers.

## Existing v1 API boundaries

| Task | Read | Host decision |
| --- | --- | --- |
| Reservation | searchHostReservations, listCustomerReservations, reservation-detail | Select a match. Reopen the authoritative detail panel for changes. |
| Guest | lookupCustomers, getStudioGuest | Manager chooses the correct profile before seeing loyalty credits. |
| Rooms | booking state with admin and workspace flags | Compare readiness with date availability in Calendar. |
| Attendance | reservation-detail, getFinancialSummary on checkout | Manager confirms in Studio. The existing booking-action request carries expectedVersion and the retry key. |
| ID | guest-identity/status | Pre-prod managers use the existing consent, upload and verification panel. Never paste a document into chat. |
| Report | getStudioDashboard or getHostBookingSummary | Choose the report, inspect totals, optionally download aggregate CSV. |

Use the [platform operations](../functions/platform/contract.json), [Studio reads](../functions/platform/studio-contract.json) and [booking policy](../functions/booking/contract-notes.md). Booking pages request at most eight rows with opaque cursors. Guest lookup caps at six, and a full profile is fetched only on selection. A dashboard may show a subset of appointments. Its aggregate counts are authoritative. Seven-day payment trends are omitted when the service cannot compute them within its existing bound. A null balance is unknown. All-time status counts use the existing aggregate operation only on explicit request. Automatic retries, background refresh, hosting media, new storage collections and model charges are absent. Reads and normal uploads still consume the existing services.

## Pre-production samples and motion

The pre-production build lazy-loads [Sample Studio](../website/testing/sample-studio.mjs) on request after normal host authentication. The [12 sample visits](../website/testing/sample-data.mjs) are distributed with that build. Each launch creates a fresh in-memory copy. The sample shell replaces operational navigation, uses the same Agent, dashboard and confirmation views and receives no live booking client. Browse samples uses isolated queue state and the existing booking, payment and feedback renderers. Guest, payment and feedback pages require manager access. The ledger supplies the sample financial summary and seven-day trend. Mock attendance changes are limited to the fixture session. The sample clock is 15:00 IST so hosts can try the 14:00 arrival throughout the day. No database seeding, guest notification, credentials or personal files are needed. Test new scenarios against the real domain in tests/sample-studio.test.mjs.

The compact layout preserves browser zoom and 16 px composer input. Pointer transitions use the existing cancellable animation helper and CSS under the reduced-motion query. Exercise the sample reset, keyboard interaction, short screens, the popover and a rapid sidebar toggle. Check that the production bundle excludes the sample module.

## Living farm scenes

[studio-living.mjs](../website/studio-living.mjs) and [studio-living.css](../website/studio-living.css) own the front desk's day arc and the Agent tree. The arc runs from 06:00 to 22:00 IST with the sun handing over to the moon at 18:00. Night switches in one step because a half-lit sky leaves text unreadable. Arc markers duplicate Today's schedule, so they stay out of the tab order and the accessibility tree. Visits within 44 px share a counted marker. Labels are placed next visit first and stay hidden when they would collide. The farm is an artistic impression. Drawn cottages do not identify rooms. Roots list only tasks the planner accepts and the role permits. The curve formula appears in both files and must change together. Animation lives under the reduced-motion query. The sunrise plays at most once every four hours per page. Practice and live desks have separate clocks.

The stage is compact with four or more scheduled visits or a viewport of 820 px or less, read once per render so browser toolbars cannot resize it. Check the first schedule row on short screens with the pre-production banner. The legal links scroll with the schedule on short phones. The desk refreshes once when the day changes in India. Sample visits keep their fixed clock. Art fades in after decoding into reserved space. A failed image or Save-Data leaves the sky, arc, roots and every control working. The evening farm is requested only from 16:40 to 07:00 IST.

The three images are smaller derivatives of the approved farm art in website/assets/retreat, listed in config/preprod-media.json. Upload them to Storage before deploying pre-production.

## Verification and rollback

Run `node --test tests/host-agent.test.mjs tests/frontdesk.test.mjs`, `npm test` and both builds. Check the desk and chat at phone and desktop widths with synthetic data. Cover denied access, duplicate names, room turnover, confirmation, stale versions, interrupted writes, negative payment days, unavailable totals and clearing chat. Preserve existing journey and server audit events. Keep prompt text, guest identifiers and documents out of telemetry. Synthetic browser checks are separate from authorized Google sessions, live mail and tenant search.

Roll back the Hosting candidate through the checked workflow to the previous accepted website revision. No data migration is involved. Reverting the UI does not reverse confirmed bookings, files, payments or emails.
