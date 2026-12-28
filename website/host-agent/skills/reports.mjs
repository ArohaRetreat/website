const cash = (n) =>
  new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR" }).format(
    n / 100,
  );
const date = (iso) =>
  new Date(iso + "T12:00:00Z").toLocaleDateString("en-IN", {
    month: "short",
    day: "numeric",
    timeZone: "Asia/Kolkata",
  });

// Only fixed headings and numeric aggregates may be exported.
function offerDownload(ctx, rows) {
  if (
    !rows.every(
      ([name, value]) =>
        /^[A-Za-z][A-Za-z0-9 -]+$/.test(name) && Number.isSafeInteger(value),
    )
  )
    return;
  ctx.download("Download CSV", () => {
    const csv = [
      "Metric,Value",
      ...rows.map(([name, value]) => name + "," + value),
    ].join("\r\n");
    const url = URL.createObjectURL(
      new Blob([csv], { type: "text/csv;charset=utf-8" }),
    );
    const link = document.createElement("a");
    link.href = url;
    link.download = ctx.sample
      ? "aroha-sample-report.csv"
      : "aroha-booking-report.csv";
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 30000);
  });
}

export async function report(ctx, kind) {
  if (kind === "summary") {
    const s = await ctx.call("getHostBookingSummary", {});
    ctx.say("## Booking history\nAll dates · by current status");
    const rows = [
      ["Pending approval", s.pendingReview],
      ["Confirmed", s.confirmed],
      ["Checked in", s.checkedIn],
      ["Completed", s.completed],
      ["Cancelled", s.cancelled],
      ["Declined", s.declined],
      ["Expired", s.expired],
      ["No show", s.noShow],
    ];
    ctx.bars(rows);
    offerDownload(ctx, rows);
    return;
  }
  const data = await ctx.call("getStudioDashboard", {});
  ctx.say("## Daily report\n" + date(data.today) + " · India Standard Time");
  const counts = [
    ["To review", data.requests],
    ["Arriving", data.arrivals],
    ["In house", data.inHouse],
    ["Due out", data.departures],
  ];
  ctx.bars(counts);
  const values = counts.map(([name, value]) => [
    name + " " + data.today,
    value,
  ]);
  if (ctx.manager) {
    ctx.facts([
      [
        "On-site balance due",
        data.balanceDuePaise == null
          ? "See ledger"
          : cash(data.balanceDuePaise),
      ],
    ]);
    if (data.paymentTrend?.length) {
      const rows = data.paymentTrend.map((day) => [
        date(day.date),
        day.netPaise,
      ]);
      ctx.say(
        "### Verified payments\n7 days net · **" +
          cash(rows.reduce((total, [, n]) => total + n, 0)) +
          "**",
      );
      ctx.line(rows, cash);
      for (const day of data.paymentTrend)
        values.push(["Net payments in paise " + day.date, day.netPaise]);
    } else
      ctx.say(
        "The seven-day trend is unavailable. Check the ledger for payments and reversals.",
      );
    if (ctx.navigate) ctx.choose("Open ledger", () => ctx.navigate("payments"));
  }
  offerDownload(ctx, values);
  ctx.choose("Review requests", (fresh) => fresh.list({ view: "review" }));
  ctx.choose("Arrivals", (fresh) => fresh.list({ view: "arrivals" }));
  ctx.choose("Departures", (fresh) => fresh.list({ view: "departures" }));
}
