// Synthetic visits are relative to today's date in India. Each launch owns its copy.
// No connection to Firebase, storage, the mail queue or the signed-in host's records.
export function sampleData(manager, now = Date.now()) {
  const day = (offset) =>
    new Date(now + 19800000 + offset * 86400000).toISOString().slice(0, 10);
  const today = day(0);
  // Rehearse after the scheduled arrival even when the host tests in the morning.
  const asOf = Date.parse(today + "T15:00:00+05:30");
  const actor = { id: "sample-host", role: "host" };
  const units = [
    "Cottage 01",
    "Tree house 01",
    "Cottage 02",
    "Tree house 02",
    "Master room",
  ].map((name, i) => ({
    id: "room-" + i,
    name,
    active: i !== 4,
    ready: i !== 3,
  }));
  const people = [
    "Mira Rao",
    "Arun Das",
    "Nila Bose",
    "Mira Shah",
    "Kiran Dev",
    "Riya Sen",
    "Anika Paul",
    "Dev Malik",
  ].map((name, i) => ({
    id: "person-" + i,
    name,
    email: "sample-" + (i + 1) + "@example.invalid",
    creditsAvailable: [2, 0, 1, 0, 0, 1, 1, 0][i],
    nightsComplete: true,
  }));
  // Guest, status, arrival, departure, assigned space, balance (paise).
  const visits = [
    [0, "confirmed", 0, 2, 0, 120000],
    [1, "checked_in", -2, 0, 1, 60000],
    [2, "checked_in", -1, 1, 2, 0],
    [3, "pending_approval", 4, 5, 0, 0],
    [4, "pending_approval", 6, 8, 1, 0],
    [0, "completed", -12, -10, 1, 0],
    [5, "completed", -8, -6, 0, 0],
    [2, "cancelled", -7, -6, 2, 0],
    [6, "confirmed", 3, 5, 2, 520000],
    [7, "confirmed", 7, 8, null, 0],
    [6, "completed", -6, -5, 2, 0],
    [7, "expired", -16, -15, 0, 0],
  ].map(([person, status, start, end, room, balance], i) => {
    const guest = people[person],
      unit = units[room];
    const startsAt = Date.parse(
      day(start) + (unit ? "T14:00:00+05:30" : "T06:00:00+05:30"),
    );
    const total = unit ? 520000 * (end - start) : 240000;
    return {
      id: "sample-" + i,
      reference: "AR-DEMO" + (i + 1),
      customerId: guest.id,
      guestName: guest.name,
      kind: unit ? "private" : "day",
      status,
      arrival: day(start),
      departure: day(end),
      startsAt,
      endsAt: Date.parse(
        unit ? day(end) + "T11:00:00+05:30" : day(start) + "T18:00:00+05:30",
      ),
      ...(status === "pending_approval" && {
        attention: "new",
        expiresAt: asOf + 3600000,
      }),
      adults: 2,
      children: 0,
      units: unit ? [unit.id] : [],
      unitNames: unit ? [unit.name] : [],
      total,
      balance: status === "pending_approval" ? total : balance,
      version: 1,
      history: [{ status, at: Math.min(asOf, startsAt) }],
    };
  });
  // One ledger powers both the sample report and the per-booking totals.
  const entries = [
    [0, 0, 9200, "upi"],
    [9, -1, 2400, "card"],
    [1, -2, 9800, "upi"],
    [2, -2, 10400, "card"],
    [6, -4, -500, "upi"],
    [10, -5, 5200, "cash"],
    [8, -6, 5200, "upi"],
    [6, -8, 10900, "upi"],
    [5, -12, 10400, "card"],
  ].map(([index, offset, amount, method]) => ({
    bookingId: visits[index].id,
    bookingReference: visits[index].reference,
    method,
    kind: amount < 0 ? "reversal" : "payment",
    amountPaise: amount * 100,
    createdAt: asOf + offset * 86400000 - 3600000,
  }));
  const feedback = [
    [10, 5, "Breakfast on the verandah was our favourite part."],
    [6, 4, "We enjoyed the farm walk. A little more shade would help."],
    [5, 5, "The tree house was quiet and the sunrise was beautiful."],
  ].map(([index, rating, comment]) => ({
    bookingId: visits[index].id,
    bookingReference: visits[index].reference,
    createdAt: visits[index].endsAt + 3600000,
    rating,
    comment,
  }));
  const queue = (view) =>
    visits.filter(
      (b) =>
        ({
          all: true,
          arrivals: b.status === "confirmed" && b.arrival === today,
          departures: b.status === "checked_in" && b.departure === today,
          in_house: b.status === "checked_in",
          review: b.status === "pending_approval",
        })[view],
    );
  const deny = () => {
    throw Object.assign(Error("Unsupported sample operation"), { status: 403 });
  };
  const booking = (id) => visits.find((b) => b.id === id) || deny();
  function read(op, input) {
    const { id, reference, status, view = "all" } = input;
    if (op === "state") return { actor, units };
    if (op === "getStudioDashboard") {
      const agenda = ["departures", "arrivals"].flatMap((view) =>
        queue(view).map((b) => ({
          id: b.id,
          reference: b.reference,
          guestName: b.guestName,
          kind: b.kind,
          action: view === "arrivals" ? "arrival" : "departure",
          at: view === "arrivals" ? b.startsAt : b.endsAt,
        })),
      );
      return {
        today,
        requests: queue("review").length,
        arrivals: queue("arrivals").length,
        inHouse: queue("in_house").length,
        departures: queue("departures").length,
        agenda,
        ...(manager
          ? {
              balanceDuePaise: queue("in_house").reduce(
                (sum, b) => sum + b.balance,
                0,
              ),
              paymentTrend: Array.from({ length: 7 }, (_, i) => {
                const date = day(i - 6);
                const netPaise = entries
                  .filter(
                    (row) =>
                      new Date(row.createdAt + 19800000)
                        .toISOString()
                        .slice(0, 10) === date,
                  )
                  .reduce((sum, row) => sum + row.amountPaise, 0);
                return { date, netPaise };
              }),
            }
          : {}),
      };
    }
    if (op === "getHostBookingSummary") {
      const count = (s) => visits.filter((b) => b.status === s).length;
      return {
        pendingReview: count("pending_approval"),
        confirmed: count("confirmed"),
        checkedIn: count("checked_in"),
        completed: count("completed"),
        cancelled: count("cancelled"),
        declined: 0,
        expired: count("expired"),
        noShow: 0,
      };
    }
    if (op === "searchHostReservations") {
      const rows = queue(view)
        .filter(
          (b) =>
            (!reference || b.reference === reference) &&
            (!status || b.status === status) &&
            (!input.attention || b.attention === input.attention) &&
            (!input.kind || b.kind === input.kind) &&
            (!input.arrivalFrom || b.arrival >= input.arrivalFrom) &&
            (!input.arrivalThrough || b.arrival <= input.arrivalThrough),
        )
        .sort((a, b) =>
          view === "review"
            ? a.expiresAt - b.expiresAt
            : a.startsAt - b.startsAt,
        )
        .map((b) => ({ ...b, totalPaise: b.total }));
      const start = Number(input.cursor || 0);
      const end = start + (input.limit ?? rows.length);
      return {
        asOf,
        items: rows.slice(start, end),
        ...(end < rows.length && { nextCursor: String(end) }),
      };
    }
    if (op === "reservation-detail") return booking(id);
    if (!manager) return deny();
    if (op === "listPaymentLedger" || op === "reviewPrivateFeedback") {
      const rows = op === "listPaymentLedger" ? entries : feedback;
      return {
        items: rows.filter(
          (row) => !reference || row.bookingReference === reference,
        ),
      };
    }
    if (op === "getFinancialSummary") {
      const b = booking(id);
      const paidPaise = entries
        .filter((row) => row.bookingId === id)
        .reduce((sum, row) => sum + row.amountPaise, 0);
      return { paidPaise, balanceDuePaise: b.balance };
    }
    if (op === "lookupCustomers") {
      const query = input.search.toLowerCase();
      return {
        items: people.filter((p) =>
          input.mode === "reference"
            ? visits.some(
                (b) =>
                  b.customerId === p.id && b.reference.toLowerCase() === query,
              )
            : input.mode === "email"
              ? p.email === query
              : input.mode === "name" && p.name.toLowerCase().startsWith(query),
        ),
      };
    }
    if (op === "listCustomerReservations")
      return { items: visits.filter((b) => b.customerId === id) };
    if (op === "getStudioGuest") {
      const stays = visits.filter(
        (b) => b.customerId === id && b.status === "completed",
      );
      return {
        ...(people.find((p) => p.id === id) || deny()),
        completedVisits: stays.length,
        recordedNights: stays.reduce(
          (n, b) =>
            n + (Date.parse(b.departure) - Date.parse(b.arrival)) / 86400000,
          0,
        ),
      };
    }
    return deny();
  }
  async function request(op, input = {}) {
    if (op !== "booking-action") return structuredClone(read(op, input));
    if (!manager) return deny();
    const b = booking(input.id);
    if (b.version !== input.expectedVersion)
      throw { status: 409, code: "VERSION_CONFLICT" };
    // Rehearse only the two fixed attendance cases, without any persistent writes.
    if (
      input.action === "checkin" &&
      b.status === "confirmed" &&
      b.arrival === today
    )
      b.status = "checked_in";
    else if (
      input.action === "complete" &&
      input.earlyCheckout === true &&
      b.status === "checked_in"
    ) {
      b.status = "completed";
      units.find((unit) => unit.id === b.units[0]).ready = false;
    } else throw { status: 409, code: "INVALID_TRANSITION" };
    b.version++;
    b.history.push({ status: b.status, at: asOf });
    return structuredClone(b);
  }
  return {
    identity: actor.id,
    manager,
    asOf,
    call: request,
    api: request,
    rooms: () => structuredClone(units),
    ...(manager && { guests: () => structuredClone(people) }),
  };
}
