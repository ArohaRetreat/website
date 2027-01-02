---
name: host-reports
description: Booking and payment reports in Aroha Host Studio.
---

# Booking and payment reports

Use dashboard aggregates for the current day in India and the booking summary for all dates. Keep counts independent of result pages. Include payments only for managers. Show reversals with their sign and the ledger fallback for unavailable totals. Export only bounded labels and integer amounts or counts.

Use the signed series and a zero baseline. Keep an expandable table with the exact daily values. Display unavailable balances separately from zero and keep exports independent of any pending choice. See the [registry](../index.mjs).

The [executable skill](../reports.mjs) follows the [host contract](../../../../docs/host-agent.md). Run node --test tests/host-agent.test.mjs after changes.
