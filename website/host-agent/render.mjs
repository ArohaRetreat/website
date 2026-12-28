// Only format our response templates. Values from the host and API always use textContent.
function node(tag, text, cls) {
  const n = document.createElement(tag);
  if (text != null) n.textContent = String(text);
  if (cls) n.className = cls;
  return n;
}
export function markdown(text) {
  const block = node("div", null, "agent-copy");
  let list;
  for (const line of text.split("\n")) {
    const heading = line.match(/^(#{1,3}) /);
    const bullet = line.startsWith("- ");
    const part = node(
      heading ? "h" + (heading[1].length + 1) : bullet ? "li" : "p",
    );
    if (!bullet) list = null;
    if (bullet && !list) {
      list = node("ul");
      block.append(list);
    }
    for (const token of line
      .replace(/^(?:#{1,3}|-) /, "")
      .split(/(\*\*[^*]+\*\*|`[^`]+`|\*[^*]+\*)/g)) {
      const marker = token.startsWith("**")
        ? "**"
        : token.startsWith("`")
          ? "`"
          : token.startsWith("*")
            ? "*"
            : null;
      if (marker && token.length > marker.length * 2 && token.endsWith(marker))
        part.append(
          node(
            marker === "**" ? "strong" : marker === "*" ? "em" : "code",
            token.slice(marker.length, -marker.length),
          ),
        );
      else part.append(token);
    }
    (list || block).append(part);
  }
  return block;
}
function table(rows) {
  const table = node("table", null, "agent-data");
  for (const [label, value] of rows) {
    const tr = table.insertRow(),
      th = node("th", label);
    th.scope = "row";
    tr.append(th, node("td", value ?? "Unavailable"));
  }
  return table;
}
export function response(target, run) {
  const block = node("article", null, "agent-answer");
  target.append(block);
  return {
    say: (text) => block.append(markdown(text)),
    facts: (rows) => block.append(table(rows)),
    choose(label, fn, detail) {
      const control = node(
        "button",
        label,
        detail ? "agent-choice" : "agent-chip",
      );
      control.type = "button";
      if (detail) control.append(node("small", detail));
      control.onclick = () => run((ctx) => fn(ctx, control), label);
      block.append(control);
    },
    bars(rows) {
      const max = Math.max(1, ...rows.map(([, count]) => count));
      const chart = table(rows);
      for (const [i, [, count]] of rows.entries()) {
        const bar = node("span", null, "agent-bar");
        bar.style.width = (count / max) * 100 + "%";
        chart.rows[i].lastChild.prepend(bar);
      }
      block.append(chart);
    },
    line(rows, format) {
      const values = rows.map(([, v]) => v),
        min = Math.min(0, ...values),
        max = Math.max(0, ...values);
      const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
      svg.setAttribute("viewBox", "0 0 320 92");
      svg.setAttribute("aria-hidden", "true");
      const y = (value) => 82 - (72 * (value - min)) / (max - min || 1);
      const path = (points, opacity) => {
        const p = document.createElementNS(svg.namespaceURI, "polyline");
        p.setAttribute("points", points);
        p.setAttribute("opacity", opacity);
        svg.append(p);
      };
      path("4," + y(0) + " 316," + y(0), 0.25);
      path(
        values
          .map((v, i) => 4 + (i * 312) / (values.length - 1 || 1) + "," + y(v))
          .join(" "),
        1,
      );
      const figure = node("figure", null, "agent-line");
      figure.append(
        svg,
        node("figcaption", rows[0][0] + " – " + rows.at(-1)[0]),
      );
      block.append(
        figure,
        table(rows.map(([day, value]) => [day, format(value)])),
      );
    },
  };
}
