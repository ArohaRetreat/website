import {deskFields} from '../booking/desk.mjs';
import { todayIST, addDays } from "../booking/domain.mjs";
import { digest } from "./core.mjs";
import { col, fail, queryPage } from "./core.mjs";
import {
  customerProfiles,
  customerOwnerContext,
} from "../booking/customers.mjs";
import { projectReservation } from "../external/read.mjs";
export async function hostHandler({ tx, db, ctx, input }) {
  const bookings = col(db, "bookings");
  if (ctx.operation === "searchHostReservations") {
    if (input.arrivalFrom && input.arrivalThrough && input.arrivalFrom > input.arrivalThrough) fail('INVALID_DATE_RANGE');
    const {cursor,limit,...filters}=input;
    const view=input.view, today=todayIST(ctx.now);
    if(view!=='all' && input.status) fail('INVALID_FILTER_COMBINATION');
    if(view!=='review' && input.attention) fail('INVALID_FILTER_COMBINATION');
    let q=bookings;
    if(input.reference) q=q.where('reference','==',input.reference.trim().toUpperCase());
    if(input.kind) q=q.where('deskKind','==',input.kind);
    if(view==='review') q=q.where('deskAttention','in',input.attention?[input.attention]:['new','change','offer']);
    if(view==='arrivals') q=q.where('status','==','confirmed').where('arrival','==',today);
    if(view==='in_house') q=q.where('status','==','checked_in');
    if(view==='departures') q=q.where('status','==','checked_in');
    if(view==='all' && input.status) q=q.where('status','==',input.status);
    if(input.arrivalFrom) q=q.where('arrival','>=',input.arrivalFrom);
    if(input.arrivalThrough) q=q.where('arrival','<=',input.arrivalThrough);
    const orderField=view==='review'?'deskDeadline':'arrival';
    let queries=q;
    if(view==='departures') {
      queries=[];
      if(!input.kind||['private','individual'].includes(input.kind))queries.push((input.kind?q:q.where('deskKind','in',['private','individual'])).where('departure','==',today));
      if(!input.kind||input.kind==='day')queries.push((input.kind?q:q.where('deskKind','==','day')).where('arrival','==',today));
      if(!input.kind||input.kind==='event')queries.push((input.kind?q:q.where('deskKind','==','event')).where('departure','==',addDays(today,1)));
    }
    const secondaryFields = view === "review" && (input.arrivalFrom || input.arrivalThrough) ? ["arrival"] : [];
    const result = await queryPage(tx, db, ctx,
      "desk:v2:" + digest({...filters,today:view==='arrivals'||view==='departures'?today:null}),
      input, queries, (booking) => ({
        ...projectReservation(booking),
        guestName: String(booking.contact?.name || booking.guestName || "Guest").slice(0,120),
        attention: deskFields(booking).deskAttention,
        responseDeadline: booking.deskDeadline === Number.MAX_SAFE_INTEGER ? null : booking.deskDeadline,
      }), {orderField, secondaryFields});
    return {...result,asOf:ctx.now};
  }
  if (ctx.operation === "getHostBookingSummary") {
    const statuses = [
      "pending_approval",
      "confirmed",
      "checked_in",
      "completed",
      "cancelled",
      "declined",
      "expired",
      "no_show",
    ];
    // A separate read-only snapshot avoids locking every matched reservation while
    // the outer transaction rechecks current staff membership and records the read.
    const counts = await db.runTransaction(
      (read) => Promise.all(statuses.map(async (status) =>
        (await read.get(bookings.where("status", "==", status).count())).data().count)),
      { readOnly: true },
    );
    return {
      pendingReview: counts[0],
      confirmed: counts[1],
      checkedIn: counts[2],
      completed: counts[3],
      cancelled: counts[4],
      declined: counts[5],
      expired: counts[6],
      noShow: counts[7],
      asOf: ctx.now,
    };
  }
  if (input.reference) {
    if (input.cursor) fail("INVALID_CURSOR");
    const rows = await tx.get(
      bookings
        .where("reference", "==", input.reference.trim().toUpperCase())
        .limit(2),
    );
    if (rows.size > 1) fail("BOOKING_REFERENCE_CONFLICT", 409);
    return {
      items: rows.docs
        .filter((d) => !input.status || d.data().status === input.status)
        .map((d) => projectReservation({ id: d.id, ...d.data() })),
      nextCursor: null,
    };
  }
  let query = bookings,
    binding = "all";
  if (ctx.operation === "listCustomerReservations") {
    const profile = (await tx.get(customerProfiles(db).doc(input.id))).data();
    if (!profile) fail("NOT_FOUND", 404);
    const context = await customerOwnerContext(tx, db, input.id, profile);
    binding = context.ownerIds.sort().join(",");
    query = query.where("owner", "in", context.ownerIds);
  }
  if (input.reference)
    query = query.where(
      "reference",
      "==",
      input.reference.trim().toUpperCase(),
    );
  if (input.status) query = query.where("status", "==", input.status);
  return queryPage(
    tx,
    db,
    ctx,
    ctx.operation +
      ":" +
      binding +
      ":" +
      (input.reference || "").trim().toUpperCase() +
      ":" +
      (input.status || ""),
    input,
    query,
    projectReservation,
    { orderField: "createdAt", descending: true },
  );
}
