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
  ].map((name, i) => ({
    id: "person-" + i,
    name,
    email: "sample-" + (i + 1) + "@example.invalid",
    creditsAvailable: [2, 0, 1, 0, 0, 1][i],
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
  ].map(([person, status, start, end, room, balance], i) => {
    const guest = people[person],
      unit = units[room];
    const startsAt = Date.parse(day(start) + "T14:00:00+05:30");
    return {
      id: "sample-" + i,
      reference: "AR-DEMO" + (i + 1),
      customerId: guest.id,
      guestName: guest.name,
      kind: "private",
      status,
      arrival: day(start),
      departure: day(end),
      startsAt,
      endsAt: Date.parse(day(end) + "T11:00:00+05:30"),
      expiresAt: asOf + 3600000,
      adults: 2,
      children: 0,
      units: [unit.id],
      unitNames: [unit.name],
      total: 520000 * (end - start),
      balance,
      version: 1,
      history: [{ status, at: Math.min(asOf, startsAt) }],
    };
  });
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
              paymentTrend: [4500, 8200, -500, 10600, 7200, 0, 4000].map(
                (n, i) => ({ date: day(i - 6), netPaise: n * 100 }),
              ),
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
        expired: 0,
        noShow: 0,
      };
    }
    if (op === "searchHostReservations")
      return {
        items: queue(view)
          .filter(
            (b) =>
              (!reference || b.reference === reference) &&
              (!status || b.status === status),
          )
          .slice(0, input.limit ?? 8),
      };
    if (op === "reservation-detail") return booking(id);
    if (!manager) return deny();
    if (op === "getFinancialSummary") {
      const b = booking(id);
      return { paidPaise: b.total - b.balance, balanceDuePaise: b.balance };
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
  return { identity: actor.id, manager, asOf, call: request, api: request };
}
