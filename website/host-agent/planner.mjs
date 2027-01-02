const patterns = [
  ["identity", /\b(?:id(?:s)?|identity|passport|document photo)\b/i],
  ["checkout", /\b(?:check[ -]?out|check (?:them|her|him) out)\b/i],
  ["checkin", /\b(?:check[ -]?in|check (?:them|her|him) in)\b/i],
  [
    "update",
    /\b(?:change|update|edit|approve|accept|decline|reject|cancel|reschedule|modify)\b/i,
  ],
];
export const privateSkills = new Set([
  "guest",
  "credits",
  "visits",
  "new",
  "payments",
]);
export function parse(text) {
  const q = text
    .trim()
    .replace(/[?.!]+$/, "")
    .replace(/\s+please$/i, "")
    .replace(/^check (?!(?:in|out)\b)(.+) (in|out)$/i, "check $2 $1");
  const refs = q.match(/\bar-[a-z0-9-]+\b/gi) || [];
  const reference = refs[0]?.toUpperCase();
  if (
    refs.length > 1 ||
    /\b(?:don['’]t|do not|never|except|without)\b/i.test(q)
  )
    return { kind: "clarify" };
  const actions = patterns.filter(([, pattern]) => pattern.test(q));
  if (actions.length > 1) return { kind: "clarify" };
  const action = actions[0]?.[0];
  if (
    !reference &&
    /\b(?:tomorrow|yesterday|next week|last month|this month|last year|next month|last week)\b|\d{4}-\d{2}-\d{2}/i.test(
      q,
    )
  )
    return { kind: "period" };
  if (
    /\b(?:new booking|create (?:a )?booking|add (?:a )?booking|walk[ -]?in)\b/i.test(
      q,
    )
  )
    return { kind: "new" };
  const credits = /\b(?:loyalty|points?|credits?)\b/i.test(q);
  const guest = /\b(?:guest|customer|profile|find|look up)\b/i.test(q);
  const visits = /\b(?:bookings?|reservations?|visits?|stays?)\b/i.test(q);
  const query =
    reference ||
    (
      q.match(/\b(?:for|named|of)\s+(.+)$/i)?.[1] ||
      q.match(
        /^(?:(?:what are|show|check|find)\s+)?(.+?)['’]s (?:loyalty |stay )?(?:points|credits|bookings)$/i,
      )?.[1] ||
      q.match(
        /\b(?:guest|customer|find|look up|check[ -]?(?:in|out))\s+(.+)$/i,
      )?.[1]
    )
      ?.replace(/^(?:(?:the|a|guest|customer|booking|for|named)\s+)+/i, "")
      .trim();
  const name =
    query &&
    !/^(?:a guest|the guest|guests?|bookings?|visits?|loyalty points|credits|profile|today|them|him|her|now|please|me|this guest|this booking|all)$/i.test(
      query,
    )
      ? query
      : undefined;
  if (
    /\b(?:today|today['’]s)\b/i.test(q) &&
    visits &&
    !name &&
    !action &&
    !/\b(?:arrivals?|departures?|checked in|requests?)\b/i.test(q)
  )
    return { kind: "report" };
  if (credits) return { kind: "credits", query: name };
  if (reference)
    return {
      kind: "list",
      reference,
      action:
        action ||
        (/\b(?:payments?|balance|invoice)\b/i.test(q)
          ? "payments"
          : "overview"),
    };
  if (/\b(?:room|rooms|cottages?|cleaning|turnover)\b/i.test(q) && !action)
    return { kind: "rooms" };
  if (
    /\b(?:history report|all.time|booking summary|by status|booking report)\b/i.test(
      q,
    )
  )
    return { kind: "summary" };
  if (
    /\b(?:report|chart|graph|dashboard|summary|overview|trend|how many|totals?)\b/i.test(
      q,
    )
  )
    return { kind: "report" };
  if (/\b(?:departures?|leaving|due out|check[ -]?outs)\b/i.test(q))
    return { kind: "list", view: "departures" };
  if (/\b(?:arrivals?|arriving|check[ -]?ins)\b/i.test(q))
    return { kind: "list", view: "arrivals" };
  if (/\b(?:in[ -]?house|checked in|on site|staying)\b/i.test(q))
    return { kind: "list", view: "in_house" };
  if (/\b(?:requests?|pending|review)\b/i.test(q) && !action)
    return { kind: "list", view: "review" };
  if (/\b(?:payments?|ledger|balance)\b/i.test(q)) return { kind: "payments" };
  if (/\b(?:their|his|her|those|this guest)\b/i.test(q) && visits && !action)
    return { kind: "list", related: true };
  if (name && (action || guest || visits))
    return { kind: action || visits ? "visits" : "guest", query: name, action };
  if (action) return { kind: "action", action };
  if (visits)
    return {
      kind: "list",
      view: "all",
      status: q
        .match(/\b(confirmed|cancelled|completed|declined|expired)\b/i)?.[1]
        .toLowerCase(),
    };
  if (guest || /\bguests\b/i.test(q)) return { kind: "guest" };
  if (/^today$/i.test(q)) return { kind: "report" };
  return { kind: "help" };
}
export function plan(text) {
  const parts = text.split(
    /\s+(?:(?:and )?then|and(?=\s+(?:(?:show|check|get)\s+)?(?:room status|daily report|booking summary|their bookings|loyalty points)\b))\s+/i,
  );
  if (parts.length > 4) return [{ kind: "clarify" }];
  return parts.map((part) => ({ ...parse(part), label: part }));
}
