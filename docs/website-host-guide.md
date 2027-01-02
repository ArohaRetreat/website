# Host studio guide

Open `/admin/` on the published Aroha site and continue with Google. Use an approved owner account or the exact verified Google email that was invited. Signing in alone does not grant editing access.

See the [public roadmap](https://aroharetreat.github.io/website/) for planned improvements and the [website release notes](https://aroharetreat.github.io/website/releases/) for updates available to hosts and guests.

## Front desk and Agent mode

Managers can use **New booking** at the top right of any booking screen. On a phone, tap **+** beside the account button. In Hrudhi, the **+** in the message field still opens chat tools. Use the top-left menu on smaller screens or collapse the sidebar on a desktop. In Website changes, **Toggle sections** gives the draft more room without closing it. On narrow screens, use the module picker to move between the sections your account can access.

Ask Hrudhi “Room status then daily report” in Agent mode. Expand the line under Hrudhi’s name to see the checks in progress. Review any proposed changes before confirming. While pages load, shaded shapes show where results will appear. For still indicators, enable reduced motion on your device.

Each booking page shows its title and a short guide above the controls. On phones, use the menu at the top left to change tasks. The tabs below the illustration stay visible together. For example, open **Cottages & spaces** and choose **Booking rules**. Check the text next to each cottage for its current status. In **Payments & credits**, each phone entry shows the booking, date, payment method and amount together.

Staff with website access can choose **Section** on phones and tablets to move between website drafts, page layout, media and published history. Switching sections keeps your edits in the current draft. Choose **Save draft** to save changes. Publishing still needs a separate confirmation.

**Bookings** opens in Agent mode. Choose **Front desk** at the top to see today’s schedule in India time. Choose **To review**, **Arrivals**, **In house** or **Departures** to see the full queue. Choose **In house** for an early checkout. The schedule can show fewer visits than the queue.

The default **Forest** palette matches the public website. Open **Settings** to change the palette, light or dark mode and fonts. This browser remembers them for your account across Agent mode, the front desk, People & access and the website editor. These choices leave the public website unchanged.

On a booking list, use **Visit type** or **Arrival date** to narrow the results. The line below the filters shows the last update and sort order. On a phone, open a booking from its card to move between the details and the actions available for your role. When a text field shows a validation message, edit the field and submit again.

The front desk highlights the first timed visit in the loaded schedule. Its button opens the booking for review. A time that has passed does not change the booking. Use the full queues when more visits are scheduled. The sky follows India time. The illustration does not show live room occupancy.

On the Agent home screen, choose a shortcut under **Visits**, **Guests** or **The farm**, or type in **Ask Hrudhi**. The available shortcuts depend on your access. The highlighted group previews the request without reading a booking. Use **+** for more actions or **Tasks** during a conversation. On desktop, collapse the sidebar for more space. On a phone, use the menu at the top left. From a booking screen, choose **Agent** to return to chat. For example, ask “Show arrivals then check in”. Choose the correct booking by number, verify the reference, and review the next step. Confirm only after the guest has arrived. A chat message alone cannot change a booking.

Expand the line above an answer to see the checks performed, which skill ran and what still needs your input. Connect up to four steps with **then**. Lookups run in sequence. When the agent asks you to choose, tap the correct row or enter its number. A new request replaces a pending plan.

- Try “Loyalty points for Mira then show their bookings”. Select the correct email to see the guest’s credits and bookings together.
- Try “Show departures then check out”. Choose the booking and select **Review checkout**. Verify the guest, dates and outstanding balance. **Keep reviewing** returns to details. **Confirm checkout** records departure. Any unpaid amount remains due.
- Ask “Room status” to see cleaning readiness. Use Calendar to check availability on specific dates.
- Try “Daily report” for today’s counts and, for managers, verified net payments over seven days. “Booking summary by status” covers all dates. Expand **Daily amounts** to check individual days, including reversals. **Download CSV** saves aggregate numbers. Payment values in the file use paise.
- Managers can ask “Upload ID” and supply the booking reference. Get the guest’s consent before using the private upload form. Use only synthetic images for testing in pre-production. Keep ID numbers, documents and payment details out of chat.

Agent mode supports guided English requests. Use **New chat** to clear the conversation or **Front desk** to see the schedule. Viewers can inspect bookings and operational totals. Guest profiles and changes require booking manager access.

### Practise with sample visits on pre-production

Open [Bookings in pre-production](https://aroha-retreat-preprod.web.app/admin/#bookings), sign in and choose **Try sample data** on the New chat screen. The **Sample data** header stays visible. The practice day uses today’s date in India with a simulated time of 3 pm. Choose **Agent** for chat, or tap a queue on the sample front desk. Try the following tasks.

- Open **Browse samples** above the farm illustration to see today’s visits, requests, all bookings, cottage readiness and example promotions. Use **All bookings** to filter by visit type or date. Managers can also open guest histories and loyalty balances, filter the ledger by booking reference and read sample feedback.
- Search the sample ledger for **AR-DEMO7** to see the original payment and a reversal. The same reversal appears in the daily report.
- Ask “Loyalty points for Mira then show their bookings”. Choose Mira Rao to see more than one visit.
- Ask “Departures then check out”. Choose Arun Das and review the balance. After confirming, check **Room status** for the cleaning change.
- Choose **Daily report** and expand **Daily amounts** to inspect a sample reversal.

Managers can rehearse attendance. Request approval, new bookings, real documents, ID uploads, email and payment entry are outside this exercise. **Reset** restores all 12 sample bookings for eight fictional guests. **Exit** returns to the signed-in workspace. Reloading also discards practice changes. Sample data does not occupy inventory or contact anyone.

## Website editing

Choose a section in Website changes to edit its text, photos, contacts, FAQs or design settings. Page layout controls section order and visibility. The hero has separate desktop and mobile photo fields. Add, reorder or remove repeated items; keep stable IDs when changing existing items. Images should be web-ready JPEG, PNG, WebP or AVIF below 10 MB. Uploading makes the image public immediately; selecting it in a draft does not publish the draft.

Save draft preserves the changes privately. Preview shows the current draft without replacing the public site. Publish requires admin/super-admin access and explicit confirmation. If another host saved first, export your backup, reload the current draft and reconcile your changes; a stale draft cannot silently overwrite it. Published history restores an earlier version into a new draft, which must be reviewed and published separately.

People & access creates seven-day invitations and provides a link to share manually. No invitation email is sent. Admins manage editors/viewers; super-admins can manage admins. Editors save drafts but cannot publish or manage people. Viewers read only. Protected owner identities cannot be changed through this screen. Revoke access to stop future protected operations.

The guest enquiry form opens WhatsApp for the guest to review and send their message. Direct guests to the booking portal for current Day Visit and Farm Stay prices. Share the Day Visit guide for the standard vegetarian breakfast and lunch, farm directions, and group enquiries. The hosts confirm availability after reviewing the booking request. [Day Visit guide](https://aroharetreat.com/day-visit/)

The cinematic public view uses the final journey photograph for its evening atmosphere and closing invitation. Keep that chapter paired with an evening image when changing photographs. Simple View presents all journey chapters without spatial movement; guests can switch views at any time.

## Mixed booking products (0.18.0)

Open `/admin/` and choose Bookings or Website changes. Both stay inside one authenticated workspace; switching preserves unsaved website edits. The old `/admin/bookings/` link forwards to the Bookings module. Review requests before approving. Day visits and overnight bookings share35 adult onsite places, while overnight adults also use the10-bed limit. Children under10 are listed separately. The calendar includes departure morning, shared sleeping places and day/event requests. Use Rooms & inventory for cleaning handover; a room that needs cleaning cannot be checked in. Future rooms remain closed until explicitly verified.

Requests & Quotes keeps new requests open for a decision after a temporary hold releases. Accepting a request rechecks available places and any quoted credits or promotions. For a visit window that has passed, open the request and decline it to update the guest. When a new request is still waiting, the configured host inboxes receive one reminder after 24 hours or sooner for an imminent visit.

Booking policies configures product rates, adult limits and IST arrival/departure windows for new quotes. Rates & offers manages promo codes and loyalty offers. For an invitation code, enter a whole percentage from 1 to 100 or a fixed discount from ₹1 to ₹1,00,000. A 100% offer is complimentary, with no payment due. Existing reservations retain their totals and terms. Private rooms include the first two occupants and allow at most two adults and two children. Shared individual stays reserve sleeping places without private-room guarantees; hosts may assign available rooms.

Exclusive event enquiries initially do not reserve inventory. Send a host price offer, optionally holding exclusive availability up to24 hours. Guests must accept the current offer before host approval, which rechecks conflicts. Replacing an offer resets acceptance. Event date changes require a fresh enquiry and offer. Day visits/events never earn overnight loyalty credits. Email, external calendar sync and online payments remain disabled. The [booking rules](booking-products-contract.md) describe pricing and capacity in detail.

## Check in a guest

Open **Today’s visits → Check-ins today**, choose **Check in** on the guest’s booking, and confirm once they have arrived. Separate shared bookings can check in individually in the same room within its sleeping-place limit.

If check-in reports that an assigned room needs cleaning, choose **Review assigned rooms**. Prepare the assigned guest’s space and mark its room ready there. Then confirm check-in separately. If the response is interrupted, choose **Retry same check-in** or reopen the booking to check its current status. Share the displayed reference with the retreat owner if an error persists.

## Check out a guest

Open **Today’s visits → In house** and choose **Check out** for the guest. **Check-outs today** shows today’s scheduled departures. Use **In house** for early or overdue departures. You can also choose **Check out guest** from any checked-in booking’s details.

Confirm when the guest has actually left. Checkout records the actual departure and can leave an outstanding balance. The confirmation shows recorded payments when available. Use **Payments** whenever you need to review or record a verified payment.

If the response is interrupted, choose **Retry same checkout** or reopen the booking to check its status. The server applies the existing room turnover, eligible loyalty credits and checkout statement rules.

## Profiles, access and event ranges (0.19.0)

People & access independently assigns Website access and Bookings: No access, View bookings or Manage bookings. Website role continues to govern editing/publishing. Booking viewers cannot change inventory or reservations, including through direct API calls. Owner identities remain protected. Revocations apply on the next protected request. If concurrent staff changes conflict, refresh before saving again.

Guests can open My profile from their account or Profile inside the booking page. Save a name and international phone number, then review/edit the inherited details at the end of each booking. The optional save checkbox updates the profile for future visits; each reservation retains its own contact snapshot. Google email is read-only. Phone numbers are syntax-validated, not verified by SMS. Existing reservations remain accessible even when no phone was previously collected. Host contact lookup is separate from the bulk calendar.

Exclusive retreat uses Start date and End date, both inclusive. The approved reservation or explicit offer hold protects the entire interval from the first configured morning through the final18:00, including nights between dates. Accommodation needs an explicit host quote/agreement. An enquiry alone holds nothing. Existing single-day events retain their original time snapshots.

Operational booking business events in Dynatrace include server-validated contact.phone when a profile/booking contact exists. Names, email, private requests and child ages are excluded. Detailed browser steps follow optional monitoring consent; essential server and committed booking outcomes are operational records. Logs, metrics and traces exclude phone. New events use a durable retry queue; delivery can be delayed, and complete network/database outages can still leave capture gaps. Email delivery remains a separate next step.
