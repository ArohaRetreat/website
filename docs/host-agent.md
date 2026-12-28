# Host Studio Agent mode

Website 0.36.0 candidate, issue #250. Bookings opens in Agent mode. The conversation has a shared collapsible Studio sidebar, phone drawer, and Chat and Tasks controls. The composer moves below the conversation on the first turn. This is a guided English assistant for authenticated hosts. It uses the Studio session and local intent matching. There is no third-party chat provider, cloud transcript, background poller, automatic write, or new permission. The guest portal and public Hrudhi pilot have separate purposes.

## Conversation

The [planner](../website/host-agent/planner.mjs) recognises booking references, guest lookup, visits, rooms, arrivals, requests, departures, check-in, checkout, private ID review, updates, walk-ins and reports. A host may connect up to four requests with **then**. The assistant asks for missing details, offers numbered matches and waits for a choice. Independent reads run in sequence. Host selections resume the remaining steps for that exact guest or booking. For example, “Loyalty points for Mira then show their bookings then check out” pauses for a guest match, retrieves credits and visits, and pauses again for the booking. The latest detail determines which actions can be reviewed. Selecting a result or opening a panel never confirms checkout.

The [skill registry](../website/host-agent/skills/index.mjs) maps supported intents to executable handlers and restricts reads by API channel. The accompanying SKILL.md files describe the procedures for maintainers. The browser executes local modules. It displays a task plan, followed by a record of the actual reads with skill names, progress, outcomes and pending choices. Only authored labels and counts enter this activity list. No hidden reasoning, raw requests, error bodies or document data are displayed there. An unsuccessful read stops the remaining work.

A review pauses the chain. After a successful matching panel action the host chooses **Continue** to resume any remaining steps. A saved ID means a photo is ready for review. This alone cannot check anyone in. Walk-ins open the separate manual workflow and end the conversation plan. A new request replaces the pending plan. Unsupported requests show examples. Dates outside the supported reporting windows belong in Calendar.

The shared Studio build renders Strato buttons, headings, surfaces, action groups and icons into static templates using [the component library](../scripts/studio-components.jsx). [The build](../scripts/build-studio.mjs) retains the styles used by these templates and the Strato spacing and type tokens. The templates hold no guest records. Dynamic labels use textContent or escaped values. Host Studio binds the existing form and booking handlers without loading a React runtime or platform clients. Keep the guest pages separate. Use the browser’s saved palette for cards, focus states, reports and the Settings preview.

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

The pre-production build lazy-loads [Sample Studio](../website/testing/sample-studio.mjs) on request after normal host authentication. The [eight sample visits](../website/testing/sample-data.mjs) are distributed with that build. Each launch creates a fresh in-memory copy. The sample shell replaces operational navigation, uses the same Agent, dashboard and confirmation views and receives no live booking client. Mock attendance changes are limited to the fixture session. The sample clock is 15:00 IST so hosts can try the 14:00 arrival throughout the day. No database seeding, guest notification, credentials or personal files are needed. Test new scenarios against the real domain in tests/sample-studio.test.mjs.

The compact layout preserves browser zoom and 16 px composer input. Pointer transitions use the existing cancellable animation helper and CSS under the reduced-motion query. Exercise the sample reset, keyboard interaction, short screens, the popover and a rapid sidebar toggle. Check that the production bundle excludes the sample module.

## Verification and rollback

Run `node --test tests/host-agent.test.mjs tests/frontdesk.test.mjs`, `npm test` and both builds. Check the desk and chat at phone and desktop widths with synthetic data. Cover denied access, duplicate names, room turnover, confirmation, stale versions, interrupted writes, negative payment days, unavailable totals and clearing chat. Preserve existing journey and server audit events. Keep prompt text, guest identifiers and documents out of telemetry. Synthetic browser checks are separate from authorized Google sessions, live mail and tenant search.

Roll back the Hosting candidate through the checked workflow to the previous accepted website revision. No data migration is involved. Reverting the UI does not reverse confirmed bookings, files, payments or emails.
