export async function guests(ctx, task) {
  const { call, say, choose, session, manager } = ctx;
  if (!manager)
    return say("Guest search and loyalty require booking manager access.");
  const search = task.query?.trim();
  if (!search || search.length < 2) {
    session.awaiting = task;
    return say(
      "Enter the guest’s name, exact email, international phone or booking reference.",
    );
  }
  const mode = search.startsWith("+")
    ? "phone"
    : search.includes("@")
      ? "email"
      : /^ar-/i.test(search)
        ? "reference"
        : "name";
  const { items, hasMore } = await call("lookupCustomers", {
    mode,
    search,
    limit: 6,
  });
  if (!items.length) {
    session.awaiting = task;
    return say(
      "No guest matched. Try a different spelling or exact booking reference.",
    );
  }
  say(
    "## Choose a guest\n" +
      (hasMore
        ? "More results exist. Refine the name if needed."
        : "Check the email before continuing."),
  );
  session.choices = items.map((person) => async (fresh) => {
    session.choices = [];
    delete session.booking;
    session.customer = { id: person.id, name: person.name };
    if (task.action || task.kind === "visits")
      return fresh.list({ customer: session.customer, action: task.action });
    return profile(fresh);
  });
  items.forEach((person, i) =>
    choose(
      i + 1 + ". " + person.name,
      session.choices[i],
      person.email || "Email unavailable",
    ),
  );
}

export async function profile(ctx) {
  const { customer } = ctx.session;
  if (!ctx.manager || !customer) return;
  const data = await ctx.call("getStudioGuest", { id: customer.id });
  ctx.say("## Guest summary");
  ctx.facts([
    ["Guest", data.name],
    ["Loyalty credits", data.creditsAvailable],
    ["Completed visits", data.completedVisits],
    [
      "Recorded nights",
      data.nightsComplete ? data.recordedNights : "Incomplete history",
    ],
  ]);
  ctx.choose("Show bookings", (fresh) => fresh.list({ customer }));
  if (ctx.navigate)
    ctx.choose("Full profile", () =>
      ctx.navigate("guests", { customerId: customer.id }),
    );
}
