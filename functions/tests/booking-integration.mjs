import { readFile } from "node:fs/promises";
import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { initializeApp } from "firebase-admin/app";
import { getFirestore } from "firebase-admin/firestore";
if (
  !process.env.FIRESTORE_EMULATOR_HOST ||
  !process.env.FIREBASE_AUTH_EMULATOR_HOST
)
  throw Error(
    "Booking integration requires emulators; production writes forbidden",
  );
const project = "demo-aroha",
  base = `http://127.0.0.1:5001/${project}/asia-south2/arohaApi/api/v1`,
  db = getFirestore(
    initializeApp({ projectId: project }, "booking-integration"),
  );
async function google(email, verified = true) {
  const jwt = [
    Buffer.from(JSON.stringify({ alg: "none", typ: "JWT" })).toString(
      "base64url",
    ),
    Buffer.from(
      JSON.stringify({
        sub: email,
        email,
        email_verified: verified,
        iss: "https://accounts.google.com",
        aud: project,
      }),
    ).toString("base64url"),
    "",
  ].join(".");
  const r = await fetch(
    `http://${process.env.FIREBASE_AUTH_EMULATOR_HOST}/identitytoolkit.googleapis.com/v1/accounts:signInWithIdp?key=demo-api-key`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        postBody: "id_token=" + jwt + "&providerId=google.com",
        requestUri: "http://localhost",
        returnSecureToken: true,
      }),
    },
  );
  const data = await r.json();
  assert.ok(r.ok);
  return data;
}
async function call(
  user,
  op,
  body,
  { admin = false, key = randomUUID(), cursor } = {},
) {
  if (op === "create" && body && !body.contact)
    body = {
      ...body,
      contact: { name: "Synthetic guest", phone: "+12025550123" },
    };
  const query = new URLSearchParams();
  if (admin) query.set("admin", "1");
  if (cursor) query.set("cursor", cursor);
  const r = await fetch(
    base + "/booking/" + op + (query.size ? "?" + query : ""),
    {
      method: body === undefined ? "GET" : "POST",
      signal: AbortSignal.timeout(30000),
      headers: {
        "Content-Type": "application/json",
        "Idempotency-Key": key,
        ...(user ? { Authorization: "Bearer " + user.idToken } : {}),
      },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    },
  );
  return { httpStatus: r.status, ...(await r.json()) };
}
const day = new Date(Date.now() + 19800000 + 4 * 86400000)
    .toISOString()
    .slice(0, 10),
  dep = new Date(Date.parse(day) + 2 * 86400000).toISOString().slice(0, 10);
test("production bookings enforce verified identity, transactional allocation, approval, ownership and cancellation", async () => {
  const anon = await call(null, "public");
  assert.equal(anon.httpStatus, 200);
  assert.equal(anon.bookings.length, 0);
  assert.equal(anon.settings.capacity, 10);
  assert.equal(anon.units.filter((u) => u.active).length, 5);
  assert.equal(anon.units.find((u) => u.id === "cottage-1").rate, null);
  assert.equal((await call(null, "state")).httpStatus, 401);
  const owner = await google("owner@example.test"),
    a = await google("booking-a@example.test"),
    b = await google("booking-b@example.test");
  const admit = await fetch(base + "/session", {
    method: "POST",
    headers: {
      Authorization: "Bearer " + owner.idToken,
      "Content-Type": "application/json",
    },
    body: "{}",
  });
  assert.equal(admit.status, 200);
  assert.equal(
    (await call(a, "state", undefined, { admin: true })).httpStatus,
    403,
  );
  const mine = await call(a, "state");
  assert.equal(mine.actor.id, a.localId);
  assert.equal(mine.loyalty.stays, 0);
  const request = {
    arrival: day,
    departure: dep,
    guests: 2,
    units: ["cottage-1"],
    promo: "",
  };
  const qa = await call(a, "quote", request),
    qb = await call(b, "quote", request);
  assert.equal(qa.httpStatus, 200);
  assert.equal(qa.total, null);
  assert.equal(qb.httpStatus, 200);
  const key = randomUUID(),
    creates = await Promise.all([
      call(
        a,
        "create",
        { quoteId: qa.id, note: "Synthetic booking integration note" },
        { key },
      ),
      call(b, "create", { quoteId: qb.id, note: "" }),
    ]);
  assert.deepEqual(creates.map((x) => x.httpStatus).sort(), [200, 409]);
  const winner = creates.find((x) => x.httpStatus === 200),
    winningUser = creates[0].httpStatus === 200 ? a : b,
    loser = creates[0].httpStatus === 200 ? b : a;
  if (winningUser === a) {
    const replay = await call(
      a,
      "create",
      { quoteId: qa.id, note: "Synthetic booking integration note" },
      { key },
    );
    assert.equal(replay.id, winner.id);
    assert.equal(
      (
        await call(
          a,
          "create",
          { quoteId: qa.id, note: "Changed body" },
          { key },
        )
      ).httpStatus,
      409,
    );
  }
  assert.equal(
    (await call(loser, "state")).bookings.some((x) => x.id === winner.id),
    false,
  );
  assert.equal(
    (
      await call(loser, "booking-action", {
        id: winner.id,
        action: "cancel",
        expectedVersion: 1,
      })
    ).httpStatus,
    404,
  );
  assert.equal(
    (
      await call(winningUser, "booking-action", {
        id: winner.id,
        action: "approve",
        expectedVersion: 1,
      })
    ).httpStatus,
    403,
  );
  const approved = await call(
    owner,
    "booking-action",
    { id: winner.id, action: "approve", expectedVersion: 1 },
    { admin: true },
  );
  assert.equal(approved.status, "confirmed");
  const ledger = (
    await db.collection("aroha_booking_days").doc(day).get()
  ).data();
  assert.equal(ledger.entries[winner.id].status, "confirmed");
  assert.equal(
    (
      await call(
        owner,
        "unit",
        {
          id: "cottage-1",
          expectedVersion: 1,
          capacity: 2,
          rate: null,
          active: false,
        },
        { admin: true },
      )
    ).httpStatus,
    409,
  );
  const edited = await call(winningUser, "note", {
    id: winner.id,
    expectedVersion: 2,
    note: "Updated private note",
  });
  assert.equal(edited.version, 3);
  const cancelled = await call(winningUser, "booking-action", {
    id: winner.id,
    action: "cancel",
    expectedVersion: 3,
  });
  assert.equal(cancelled.status, "cancelled");
  assert.ok(
    !(await db.collection("aroha_booking_days").doc(day).get()).data().entries[
      winner.id
    ],
  );
  const audit = await db.collection("aroha_booking_audit").get();
  assert.ok(
    !JSON.stringify(audit.docs.map((d) => d.data())).includes(
      "Updated private note",
    ),
  );
  const host = await call(owner, "state", undefined, { admin: true });
  assert.ok(host.bookings.some((x) => x.id === winner.id));
  assert.ok(!host.bookings.some((x) => x.reference?.startsWith("DEMO")));
  // A revoked host cannot use an earlier valid identity to mutate booking policy.
  const operator = await google("booking-operator@example.test");
  await db.collection("aroha_members").doc(operator.localId).set({
    email: "booking-operator@example.test",
    active: true,
    role: "admin",
  });
  assert.equal(
    (await call(operator, "state", undefined, { admin: true })).actor.role,
    "host",
  );
  await db
    .collection("aroha_members")
    .doc(operator.localId)
    .update({ active: false });
  assert.equal(
    (
      await call(
        operator,
        "unit",
        {
          id: "cottage-2",
          expectedVersion: 1,
          capacity: 2,
          rate: null,
          active: false,
        },
        { admin: true },
      )
    ).httpStatus,
    403,
  );
});

test("production date changes, expiry, loyalty, contact and cursor boundaries use authoritative records", async () => {
  const owner = await google("owner@example.test"),
    guest = await google("booking-change@example.test"),
    peer = await google("booking-peer@example.test");
  await call(guest, "state");
  await call(peer, "state");
  const plus = (date, n) =>
    new Date(Date.parse(date) + n * 86400000).toISOString().slice(0, 10);
  const pick = {
    arrival: plus(day, 4),
    departure: plus(day, 6),
    guests: 2,
    units: ["cottage-2"],
    promo: "",
  };
  const q = await call(guest, "quote", pick),
    created = await call(guest, "create", { quoteId: q.id, note: "" });
  assert.equal(created.httpStatus, 200);
  const confirmed = await call(
    owner,
    "booking-action",
    { id: created.id, expectedVersion: 1, action: "approve" },
    { admin: true },
  );
  assert.equal(confirmed.status, "confirmed");
  const changePick = {
    id: created.id,
    expectedVersion: 2,
    arrival: plus(day, 8),
    departure: plus(day, 10),
    guests: 2,
    promo: "",
  };
  const changeQuote = await call(guest, "change-quote", changePick);
  assert.equal(changeQuote.httpStatus, 200);
  const change = await call(guest, "change-request", {
    id: created.id,
    expectedVersion: 2,
    quoteId: changeQuote.id,
  });
  assert.equal(change.arrival, pick.arrival);
  const competing = await call(peer, "quote", {
      ...pick,
      arrival: changePick.arrival,
      departure: changePick.departure,
    }),
    held = await call(peer, "create", { quoteId: competing.id, note: "" });
  assert.equal(held.httpStatus, 200);
  assert.equal(
    (
      await call(
        owner,
        "booking-action",
        { id: created.id, expectedVersion: 3, action: "approve_change" },
        { admin: true },
      )
    ).httpStatus,
    409,
  );
  await call(peer, "booking-action", {
    id: held.id,
    expectedVersion: 1,
    action: "cancel",
  });
  const changed = await call(
    owner,
    "booking-action",
    { id: created.id, expectedVersion: 3, action: "approve_change" },
    { admin: true },
  );
  assert.equal(changed.httpStatus, 200);
  assert.equal(changed.arrival, changePick.arrival);
  assert.ok(
    !(await db.collection("aroha_booking_days").doc(pick.arrival).get()).data()
      .entries[created.id],
  );
  assert.ok(
    (
      await db.collection("aroha_booking_days").doc(changePick.arrival).get()
    ).data().entries[created.id],
  );
  const contact = await call(
    owner,
    "guest-contact",
    { id: created.id },
    { admin: true },
  );
  assert.equal(contact.email, "booking-change@example.test");
  assert.equal(
    (await call(peer, "guest-contact", { id: created.id })).httpStatus,
    404,
  );
  // A released hold frees the room while the original request stays open.
  const expired = {
    ...created,
    id: randomUUID(),
    reference: "AR-REVIEW-OLD",
    deskAttention: "new",
    deskDeadline: Date.now() - 1000,
    owner: peer.localId,
    units: ["cottage-1"],
    status: "pending_approval",
    version: 1,
    expiresAt: Date.now() - 1000,
    createdAt: Date.now(),
    history: [],
  };
  await db.collection("aroha_bookings").doc(expired.id).set(expired);
  for (let d = expired.arrival; d < expired.departure; d = plus(d, 1))
    await db
      .collection("aroha_booking_days")
      .doc(d)
      .set({ date: d, entries: { [expired.id]: expired } });
  assert.equal((await call(owner, "reservation-detail", { id:expired.id }, { admin:true })).status, "pending_approval");
  const desk = await fetch(base + "/platform", {
    method: "POST",
    headers: {
      "Content-Type":"application/json",
      "Authorization":"Bearer " + owner.idToken,
      "Idempotency-Key":randomUUID(),
    },
    body: JSON.stringify({operation:"searchHostReservations",input:{view:"review",reference:expired.reference}}),
  });
  assert.equal(desk.status, 200);
  assert.equal((await desk.json()).items[0].status, "pending_approval");
  const freshQuote = await call(peer, "quote", {
      ...pick,
      units: ["cottage-1"],
    }),
    fresh = await call(peer, "create", { quoteId: freshQuote.id, note: "" });
  assert.equal(fresh.httpStatus, 200);
  assert.ok(
    !(await db.collection("aroha_booking_days").doc(pick.arrival).get()).data()
      .entries[expired.id],
  );
  const conflictingApproval = await call(owner, "booking-action",
    { id:expired.id, expectedVersion:1, action:"approve" }, { admin:true });
  assert.equal(conflictingApproval.httpStatus, 409);
  assert.equal(conflictingApproval.error.code, "AVAILABILITY_CHANGED");
  const freeAfterHold = { ...expired, id:randomUUID(), reference:"AR-REVIEW-FREE", arrival:plus(day,12), departure:plus(day,13) };
  await db.collection("aroha_bookings").doc(freeAfterHold.id).set(freeAfterHold);
  assert.equal((await call(owner, "booking-action",
    { id:freeAfterHold.id, expectedVersion:1, action:"approve" }, { admin:true })).status, "confirmed");
  const ended = { ...expired, id:randomUUID(), reference:"AR-REVIEW-ENDED", arrival:plus(day,-6), departure:plus(day,-5) };
  await db.collection("aroha_bookings").doc(ended.id).set(ended);
  const endedApproval = await call(owner, "booking-action",
    { id:ended.id, expectedVersion:1, action:"approve" }, { admin:true });
  assert.equal(endedApproval.error.code,"VISIT_WINDOW_PASSED");
  assert.equal((await call(owner, "booking-action",
    { id:ended.id, expectedVersion:1, action:"decline" }, { admin:true })).status, "declined");
  // Only a committed completion grants the next credit, once.
  const today = new Date(Date.now() + 19800000).toISOString().slice(0, 10),
    past = {
      ...created,
      id: randomUUID(),
      owner: guest.localId,
      arrival: plus(today, -3),
      departure: plus(today, -1),
      status: "checked_in",
      version: 1,
      history: [],
    };
  await db.collection("aroha_bookings").doc(past.id).set(past);
  await db
    .collection("aroha_booking_profiles")
    .doc(guest.localId)
    .update({ completedStays: 5 });
  assert.equal(
    (
      await call(
        owner,
        "booking-action",
        { id: past.id, expectedVersion: 1, action: "complete" },
        { admin: true },
      )
    ).status,
    "completed",
  );
  assert.equal((await call(guest, "state")).loyalty.name, "Friend");
  assert.equal(
    (
      await call(
        owner,
        "booking-action",
        { id: past.id, expectedVersion: 2, action: "complete" },
        { admin: true },
      )
    ).httpStatus,
    409,
  );
  assert.equal(
    (
      await db.collection("aroha_booking_profiles").doc(guest.localId).get()
    ).data().completedStays,
    6,
  );
  const splitId = randomUUID();
  await db
    .collection("aroha_bookings")
    .doc(splitId)
    .set({ ...past, id: splitId, status: "checked_in", version: 1 });
  assert.equal(
    (
      await call(
        owner,
        "booking-action",
        { id: splitId, expectedVersion: 1, action: "complete" },
        { admin: true },
      )
    ).status,
    "completed",
  );
  assert.equal(
    (
      await db.collection("aroha_booking_profiles").doc(guest.localId).get()
    ).data().completedStays,
    6,
    "Splitting one continuous stay cannot earn another credit",
  );
  const batch = db.batch();
  for (let i = 0; i < 27; i++) {
    const id = randomUUID();
    batch.set(db.collection("aroha_bookings").doc(id), {
      ...past,
      id,
      owner: peer.localId,
      status: "completed",
      createdAt: Date.now() + i,
    });
  }
  await batch.commit();
  const page = await call(peer, "state");
  assert.equal(page.bookings.length, 25);
  assert.ok(page.activeBookings.some((b) => b.id === fresh.id));
  assert.ok(page.nextCursor);
  assert.equal(
    (await call(guest, "state", undefined, { cursor: page.nextCursor }))
      .httpStatus,
    422,
  );
  const next = await call(peer, "state", undefined, {
    cursor: page.nextCursor,
  });
  assert.equal(next.httpStatus, 200);
  assert.ok(next.bookings.every((b) => b.owner === peer.localId));
  assert.equal(
    new Set([...page.bookings, ...next.bookings].map((b) => b.id)).size,
    page.bookings.length + next.bookings.length,
  );
});

test("global promo reservation limits and independent Firestore denials hold across different stays", async () => {
  const owner = await google("owner@example.test"),
    a = await google("booking-promo-a@example.test"),
    b = await google("booking-promo-b@example.test"),
    unverified = await google("booking-unverified@example.test", false);
  assert.equal((await call(unverified, "state")).httpStatus, 403);
  const configured = await call(
    owner,
    "unit",
    {
      id: "cottage-1",
      expectedVersion: 1,
      capacity: 2,
      rate: 420000,
      active: true,
    },
    { admin: true },
  );
  assert.equal(configured.httpStatus, 200);
  const plus = (date, n) =>
    new Date(Date.parse(date) + n * 86400000).toISOString().slice(0, 10);
  const offer = await call(
    owner,
    "promo",
    {
      code: "GLOBALONE",
      kind: "percent",
      value: 10,
      maxUses: 1,
      from: plus(day, -4),
      until: plus(day, 100),
    },
    { admin: true },
  );
  assert.equal(offer.httpStatus, 200);
  const qa = await call(a, "quote", {
      arrival: plus(day, 20),
      departure: plus(day, 22),
      guests: 2,
      units: ["cottage-1"],
      promo: "GLOBALONE",
    }),
    qb = await call(b, "quote", {
      arrival: plus(day, 30),
      departure: plus(day, 32),
      guests: 2,
      units: ["cottage-1"],
      promo: "GLOBALONE",
    });
  assert.equal(qa.total, 756000);
  assert.equal(qb.httpStatus, 200);
  const first = await call(a, "create", { quoteId: qa.id, note: "" });
  assert.equal(first.httpStatus, 200);
  assert.equal(
    (await call(b, "create", { quoteId: qb.id, note: "" })).httpStatus,
    409,
  );
  await call(a, "booking-action", {
    id: first.id,
    action: "cancel",
    expectedVersion: 1,
  });
  const released = await call(b, "create", { quoteId: qb.id, note: "" });
  assert.equal(released.httpStatus, 200);
  const { initializeTestEnvironment, assertFails } = await import(
      "@firebase/rules-unit-testing"
    ),
    { doc, getDoc, setDoc } = await import("firebase/firestore"),
    { readFile } = await import("node:fs/promises");
  const env = await initializeTestEnvironment({
    projectId: project,
    firestore: {
      host: "127.0.0.1",
      port: 8080,
      rules: await readFile(
        new URL("../../firestore.rules", import.meta.url),
        "utf8",
      ),
    },
  });
  try {
    const client = env.authenticatedContext(b.localId).firestore();
    await assertFails(getDoc(doc(client, "aroha_bookings", released.id)));
    await assertFails(
      setDoc(doc(client, "aroha_booking_config", "site"), {
        settings: { capacity: 999 },
      }),
    );
  } finally {
    await env.cleanup();
  }
});

test("mixed products share atomic site/room capacity, checkout morning, event consent and day credit exclusion", async () => {
  const host = await google("owner@example.test"),
    a = await google("mixed-a@example.test"),
    b = await google("mixed-b@example.test"),
    c = await google("mixed-c@example.test");
  for (const x of [a, b, c])
    assert.equal((await call(x, "state")).httpStatus, 200);
  const arrival = new Date(Date.now() + 19800000 + 120 * 86400000)
      .toISOString()
      .slice(0, 10),
    plus = (n) =>
      new Date(Date.parse(arrival) + n * 86400000).toISOString().slice(0, 10);
  const selection = (kind, adults, kids = [], more = {}) => ({
    kind,
    adults,
    childrenAges: kids,
    guests: adults + kids.length,
    arrival,
    departure: ["day", "event"].includes(kind) ? plus(1) : plus(2),
    units: kind === "private" ? ["tree-1"] : [],
    ...more,
  });
  const create = async (user, body) => {
    const q = await call(user, "quote", body);
    assert.equal(q.httpStatus, 200, JSON.stringify(q));
    const result = await call(user, "create", { quoteId: q.id }, { key: q.id });
    return result;
  };
  const day = await create(a, selection("day", 34, [2, 7]));
  assert.equal(day.total, 4220000);
  const q1 = await call(b, "quote", selection("individual", 1)),
    q2 = await call(c, "quote", selection("individual", 1));
  assert.equal(q1.httpStatus, 200);
  assert.equal(q2.httpStatus, 200);
  const concurrent = await Promise.all([
    call(b, "create", { quoteId: q1.id }),
    call(c, "create", { quoteId: q2.id }),
  ]);
  assert.deepEqual(concurrent.map((x) => x.httpStatus).sort(), [200, 409]);
  const shared = concurrent.find((x) => x.httpStatus === 200),
    sharedUser = concurrent[0].httpStatus === 200 ? b : c;
  assert.equal(shared.allocations[0].adults, 1);
  assert.equal(
    (await call(b, "reservation-detail", { id: day.id })).httpStatus,
    404,
  );
  assert.equal(
    (await call(host, "reservation-detail", { id: day.id }, { admin: true }))
      .httpStatus,
    200,
  );
  assert.equal(
    (
      await call(sharedUser, "booking-action", {
        id: shared.id,
        expectedVersion: 1,
        action: "cancel",
      })
    ).httpStatus,
    200,
  );
  assert.equal(
    (
      await call(a, "booking-action", {
        id: day.id,
        expectedVersion: 1,
        action: "cancel",
      })
    ).httpStatus,
    200,
  );
  const stay = await create(
    a,
    selection("private", 2, [3, 8], { arrival: plus(-1), departure: arrival }),
  );
  assert.equal(stay.total, 900000);
  const morning = await call(b, "availability", selection("day", 34));
  assert.equal(morning.httpStatus, 200, JSON.stringify(morning));
  assert.equal(morning.available, false);
  assert.equal(morning.remaining, 33);
  assert.equal(
    (
      await call(a, "booking-action", {
        id: stay.id,
        expectedVersion: 1,
        action: "cancel",
      })
    ).httpStatus,
    200,
  );
  const openCalendar=await call(null,"calendar",{start:plus(0),days:3,kind:"event",adults:25,childrenAges:[]});
  assert.equal(openCalendar.httpStatus,200,JSON.stringify(openCalendar));
  assert.equal(openCalendar.days[0].available,true);
  assert.deepEqual(Object.keys(openCalendar.days[0]).sort(),["available","date"]);
  assert.equal((await call(null,"calendar",{start:plus(0),days:63,kind:"event",adults:25,childrenAges:[]})).httpStatus,422);
  const event = await create(a, selection("event", 25));
  const heldCalendar=await call(null,"calendar",{start:plus(0),days:3,kind:"day",adults:1,childrenAges:[]});
  assert.equal(heldCalendar.httpStatus,200,JSON.stringify(heldCalendar));assert.equal(heldCalendar.days[0].available,false);
  assert.equal(event.total,3000000);
  assert.equal(event.quoteAccepted,true);
  assert.equal((await call(b,"availability",selection("day",1))).available,false);
  const approved=await call(host,"booking-action",{id:event.id,expectedVersion:1,action:"approve"},{admin:true});
  assert.equal(approved.httpStatus,200,JSON.stringify(approved));
  assert.equal(approved.total,3000000);
  assert.equal((await call(host,"booking-action",{id:event.id,expectedVersion:2,action:"cancel"},{admin:true})).httpStatus,200);
  // Complete a synthetic past day visit through the API; it must never award an overnight credit.
  const pastDate = new Date(Date.now() + 19800000 - 2 * 86400000)
      .toISOString()
      .slice(0, 10),
    pastId = randomUUID();
  const past = {
    ...day,
    id: pastId,
    reference: "AR-DAY-CREDIT",
    arrival: pastDate,
    departure: new Date(Date.parse(pastDate) + 86400000)
      .toISOString()
      .slice(0, 10),
    startsAt: Date.now() - 2 * 86400000,
    endsAt: Date.now() - 86400000,
    status: "checked_in",
    version: 1,
  };
  await db.collection("aroha_bookings").doc(pastId).set(past);
  const profileRef = db.collection("aroha_booking_profiles").doc(a.localId),
    before = (await profileRef.get()).data().completedStays;
  const completed = await call(
    host,
    "booking-action",
    { id: pastId, expectedVersion: 1, action: "complete" },
    { admin: true },
  );
  assert.equal(completed.httpStatus, 200, JSON.stringify(completed));
  assert.equal((await profileRef.get()).data().completedStays, before);
});

test("module access, private profiles, contact snapshots, multi-day events and business capture use authoritative records", async () => {
  const host = await google("owner@example.test"),
    guest = await google("platform-guest@example.test"),
    peer = await google("platform-peer@example.test"),
    manager = await google("platform-manager@example.test"),
    viewer = await google("platform-viewer@example.test");
  const general = async (
    user,
    path,
    body,
    method = body === undefined ? "GET" : "POST",
    extra = {},
  ) => {
    const r = await fetch(base + path, {
      method,
      headers: {
        "Content-Type": "application/json",
        ...(user ? { Authorization: "Bearer " + user.idToken } : {}),
        "Idempotency-Key": randomUUID(),
        ...extra,
      },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    });
    return { httpStatus: r.status, ...(await r.json()) };
  };
  await general(host, "/session", {});
  for (const u of [guest, peer, manager, viewer]) await call(u, "state");
  for (const u of [manager, viewer])
    await db
      .collection("aroha_members")
      .doc(u.localId)
      .set({
        email:
          u === manager
            ? "platform-manager@example.test"
            : "platform-viewer@example.test",
        role: "editor",
        active: true,
      });
  assert.equal(
    (
      await general(host, "/members/" + manager.localId, {
        role: "editor",
        active: true,
        expectedVersion: 0,
        websiteAccess: false,
        bookingAccess: "manager",
      })
    ).httpStatus,
    200,
  );
  assert.equal(
    (
      await general(host, "/members/" + viewer.localId, {
        role: "viewer",
        active: true,
        expectedVersion: 0,
        websiteAccess: false,
        bookingAccess: "viewer",
      })
    ).httpStatus,
    200,
  );
  const admitted = await general(manager, "/session", {});
  assert.equal(admitted.session.modules.website, false);
  assert.equal(admitted.session.modules.bookings, "manager");
  assert.equal((await general(manager, "/draft")).httpStatus, 403);
  assert.equal((await general(manager, "/members")).httpStatus, 403);
  assert.equal(
    (await call(viewer, "state", undefined, { admin: true })).httpStatus,
    200,
  );
  assert.equal(
    (
      await call(
        viewer,
        "profile",
        { name: "Staff", phone: "+12025550123", expectedVersion: 0 },
        { admin: true },
      )
    ).httpStatus,
    403,
  );
  const { initializeTestEnvironment, assertFails } = await import(
    "@firebase/rules-unit-testing"
  );
  const { ref, uploadBytes } = await import("firebase/storage");
  const rulesEnv = await initializeTestEnvironment({
    projectId: project,
    firestore: {
      host: "127.0.0.1",
      port: 8080,
      rules: await readFile(
        new URL("../../firestore.rules", import.meta.url),
        "utf8",
      ),
    },
    storage: {
      host: "127.0.0.1",
      port: 9199,
      rules: await readFile(
        new URL("../../storage.rules", import.meta.url),
        "utf8",
      ),
    },
  });
  try {
    await assertFails(
      uploadBytes(
        ref(
          rulesEnv
            .authenticatedContext(manager.localId, { email_verified: true })
            .storage(),
          "media/booking-only-staff.png",
        ),
        new Uint8Array([1, 2, 3]),
        { contentType: "image/png" },
      ),
    );
  } finally {
    await rulesEnv.cleanup();
  }
  const before = Date.now(),
    arrival = new Date(Date.now() + 19800000 + 220 * 86400000)
      .toISOString()
      .slice(0, 10),
    add = (n) =>
      new Date(Date.parse(arrival) + n * 86400000).toISOString().slice(0, 10);
  const pick = {
    kind: "day",
    arrival,
    departure: add(1),
    adults: 2,
    childrenAges: [],
    guests: 2,
    units: [],
  };
  const q = await call(guest, "quote", pick);
  assert.equal(q.httpStatus, 200);
  const missing = await general(guest, "/booking/create", {
    quoteId: q.id,
    note: "",
  });
  assert.equal(missing.error.code, "CONTACT_REQUIRED");
  const saved = await call(guest, "profile", {
    name: "Synthetic Contact",
    phone: "+1 (202) 555-0123",
    expectedVersion: 0,
  });
  assert.equal(saved.httpStatus, 200);
  assert.equal(saved.phone, "+12025550123");
  assert.equal(saved.email, "platform-guest@example.test");
  assert.equal(
    (
      await call(guest, "profile", {
        name: "Other",
        phone: "+12025550124",
        expectedVersion: 0,
      })
    ).httpStatus,
    409,
  );
  assert.equal(
    (
      await call(peer, "profile", {
        name: "Other",
        phone: "+12025550124",
        expectedVersion: 0,
        guestId: guest.localId,
      })
    ).httpStatus,
    422,
  );
  const created = await general(guest, "/booking/create", {
    quoteId: q.id,
    note: "PRIVATE_NOTE_NOT_FOR_MONITORING",
  });
  assert.equal(created.httpStatus, 200, JSON.stringify(created));
  assert.equal(created.contact, undefined);
  const stored = (
    await db.collection("aroha_bookings").doc(created.id).get()
  ).data();
  assert.equal(stored.contact.phone, saved.phone);
  assert.equal(
    (await call(guest, "guest-contact", { id: created.id })).phone,
    saved.phone,
  );
  assert.equal(
    (await call(peer, "guest-contact", { id: created.id })).httpStatus,
    404,
  );
  assert.equal(
    (await call(viewer, "guest-contact", { id: created.id }, { admin: true }))
      .phone,
    saved.phone,
  );
  assert.equal(
    (
      await call(
        viewer,
        "guest-profile",
        { guestId: guest.localId },
        { admin: true },
      )
    ).httpStatus,
    403,
  );
  assert.equal(
    (
      await call(
        viewer,
        "booking-action",
        { id: created.id, expectedVersion: 1, action: "approve" },
        { admin: true },
      )
    ).httpStatus,
    403,
  );
  assert.equal(
    (
      await call(
        manager,
        "booking-action",
        { id: created.id, expectedVersion: 1, action: "approve" },
        { admin: true },
      )
    ).httpStatus,
    200,
  );
  await call(guest, "profile", {
    name: "Changed Contact",
    phone: "+12025550124",
    expectedVersion: 1,
  });
  assert.equal(
    (await call(guest, "guest-contact", { id: created.id })).phone,
    "+12025550123",
  );
  const state = await call(host, "state", undefined, { admin: true });
  assert.ok(state.bookings.every((b) => !b.contact));
  assert.doesNotMatch(JSON.stringify(state.calendarDays), /1202555012/);
  const eventPick = {
    ...pick,
    kind: "event",
    arrival: add(5),
    departure: add(8),
    adults: 20,
    guests: 20,
  };
  const eq = await call(guest, "quote", eventPick);
  assert.equal(eq.httpStatus, 200);
  assert.equal(new Date(eq.endsAt).toISOString(), add(7) + "T12:30:00.000Z");
  const event = await general(guest, "/booking/create", {
    quoteId: eq.id,
    note: "",
  });
  assert.equal(event.httpStatus, 200);
  assert.equal(event.total,9000000);
  assert.equal(event.quoteAccepted,true);
  const conflict = await call(peer, "quote", {
    ...pick,
    arrival: add(7),
    departure: add(8),
  });
  assert.equal(conflict.httpStatus, 409);
  assert.equal((await call(manager,"booking-action",{id:event.id,expectedVersion:1,action:"approve"},{admin:true})).httpStatus,200);
  const step = {
    eventId: randomUUID(),
    journeyId: randomUUID(),
    step: "review",
    outcome: "viewed",
    kind: "event",
  };
  assert.equal(
    (await general(guest, "/booking/journey-event", step)).httpStatus,
    403,
  );
  assert.equal(
    (
      await general(guest, "/booking/journey-event", step, "POST", {
        "X-Aroha-Consent": "monitoring",
      })
    ).httpStatus,
    200,
  );
  assert.equal(
    (
      await general(guest, "/booking/journey-event", step, "POST", {
        "X-Aroha-Consent": "monitoring",
      })
    ).httpStatus,
    200,
  );
  assert.equal(
    (
      await general(
        guest,
        "/booking/journey-event",
        { ...step, eventId: randomUUID(), phone: "+12025550123" },
        "POST",
        { "X-Aroha-Consent": "monitoring" },
      )
    ).httpStatus,
    422,
  );
  const events = (
    await db
      .collection("aroha_observability_outbox")
      .where("createdAt", ">=", before)
      .limit(300)
      .get()
  ).docs.map((d) => d.data().event);
  const observed = events.filter(
    (e) => e["event.id"] === "client:" + step.journeyId + ":" + step.eventId,
  );
  assert.equal(observed.length, 1);
  assert.equal(observed[0]["event.authority"], "client-reported");
  assert.equal(observed[0]["contact.phone"], "+12025550124");
  assert.ok(
    events.some(
      (e) =>
        e["event.type"] === "booking.api_response" &&
        e["booking.outcome"] === "failed" &&
        e["error.type"] === "CONTACT_REQUIRED",
    ),
  );
  assert.ok(
    events.some(
      (e) =>
        e["event.type"] === "booking.requested" &&
        e["event.authority"] === "server-confirmed" &&
        e["contact.phone"] === "+12025550123",
    ),
  );
  assert.doesNotMatch(
    JSON.stringify(events),
    /PRIVATE_NOTE_NOT_FOR_MONITORING|Synthetic Contact|platform-guest@example/,
  );
  await general(host, "/members/" + manager.localId, {
    role: "editor",
    active: false,
    expectedVersion: 1,
    websiteAccess: false,
    bookingAccess: "manager",
  });
  assert.equal(
    (await call(manager, "state", undefined, { admin: true })).httpStatus,
    403,
  );
  const { drainEvents } = await import("../booking/observability.mjs");
  const legacy = db
    .collection("aroha_booking_outbox")
    .doc("legacy-cutover-probe");
  await legacy.set({ delivery: "not_configured", schemaVersion: 1 });
  const delivered = await drainEvents(db, async () => ({ status: 202 }), {
    limit: 1,
  });
  assert.equal(delivered.delivered, 1);
  assert.equal((await legacy.get()).data().delivery, "not_configured");
});

test("hosts can check in two separate shared reservations after confirming room readiness", async () => {
  const host = await google("owner@example.test");
  const guests = await Promise.all([google("shared-arrival-a@example.test"), google("shared-arrival-b@example.test")]);
  for (const guest of guests) assert.equal((await call(guest, "state")).httpStatus, 200);
  const { units } = await call(host, "state", undefined, { admin: true });
  const room = units.find(unit => unit.active && unit.capacity >= 2);
  assert.ok(room);
  const arrival = new Date(Date.now() + 19_800_000).toISOString().slice(0, 10);
  const departure = new Date(Date.parse(arrival) + 86_400_000).toISOString().slice(0, 10);
  const refs = guests.map(() => db.collection("aroha_bookings").doc(randomUUID()));
  try {
    for (const [index, ref] of refs.entries()) {
      await ref.set({
        id: ref.id, reference: "AR-SHARED-ARRIVAL-" + index, owner: guests[index].localId,
        kind: "individual", status: "confirmed", version: 1, arrival, departure,
        startsAt: Date.now() - 1_000, endsAt: Date.now() + 3_600_000,
        adults: 1, guests: 1, children: 0, units: [room.id], unitNames: [room.name],
        allocations: [{ unitId: room.id, adults: 1, children: 0, private: false }],
        total: 350000, history: [],
      });
    }
    const updateRoom = (user, ready, expectedVersion) =>
      call(user, "readiness", { id: room.id, expectedVersion, ready }, { admin: true });
    const checkin = (ref, key) => call(host, "booking-action",
      { id: ref.id, expectedVersion: 1, action: "checkin" }, { admin: true, key });
    assert.equal((await updateRoom(guests[0], false, room.version)).httpStatus, 403);
    const notReady = await updateRoom(host, false, room.version);
    assert.equal(notReady.httpStatus, 200);
    const blocked = await checkin(refs[0]);
    assert.equal(blocked.httpStatus, 409);
    assert.equal(blocked.error.code, "ROOM_TURNOVER_REQUIRED");
    assert.match(blocked.error.requestId, /^[0-9a-f-]{36}$/i);
    assert.equal((await updateRoom(host, true, room.version)).error.code, "VERSION_CONFLICT");
    assert.equal((await updateRoom(host, true, notReady.version)).httpStatus, 200);
    const keys = refs.map(() => randomUUID());
    const results = await Promise.all(refs.map((ref, index) => checkin(ref, keys[index])));
    assert.deepEqual(results.map(result => [result.httpStatus, result.status]), [[200, "checked_in"], [200, "checked_in"]]);
    assert.equal((await checkin(refs[1], keys[1])).version, results[1].version);
  } finally {
    await Promise.all(refs.map(ref => ref.delete()));
  }
});
