// Only format authored templates. Guest and API values are plain text.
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
    if (!line.trim()) {
      list = null;
      continue;
    }
    const heading = line.match(/^(#{1,3}) /);
    const type = /^[-*] /.test(line)
      ? "ul"
      : /^\d+\. /.test(line)
        ? "ol"
        : null;
    const part = node(
      heading
        ? "h" + (heading[1].length + 1)
        : type
          ? "li"
          : line.startsWith("> ")
            ? "blockquote"
            : "p",
    );
    if (!type) list = null;
    else if (list?.localName !== type) {
      list = node(type);
      block.append(list);
    }
    for (const token of line
      .replace(/^(?:#{1,3}|[-*>]|\d+\.) /, "")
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

function speaker(block, working = false) {
  if (!block.querySelector(".hrudhi-byline")) {
    const byline = node("div", null, "hrudhi-byline");
    const portrait = node("span", "H", "hrudhi-portrait");
    portrait.setAttribute("aria-hidden", "true");
    const pulse = node("span", null, "hrudhi-pulse");
    pulse.setAttribute("aria-hidden", "true");
    pulse.append(node("i"), node("i"), node("i"));
    byline.append(portrait, node("strong", "Hrudhi"), pulse);
    block.prepend(byline);
  }
  if (working) block.setAttribute("aria-busy", "true");
}

function activity(block) {
  const detail = node("details", null, "agent-activity");
  const summary = node("summary"),
    list = node("ol"),
    queue = node("p");
  detail.append(summary, list, queue);
  const running = new Map();
  let last;
  const attach = () => {
    speaker(block, true);
    if (!detail.parentElement) block.append(detail);
  };
  const skills = new Set();
  let taskCount = 0;
  function describe() {
    if (!block.hasAttribute("aria-busy") || !running.size) return;
    const current = [...running.values()].at(-1).instruction;
    summary.textContent = detail.open
      ? taskCount > 1 ? `Working on ${taskCount} tasks` : "Work in progress"
      : current + "…";
  }
  detail.ontoggle = describe;
  return {
    plan(labels) {
      if (!labels.length) return;
      attach();
      detail.open = labels.length > 1;
      summary.textContent = "Working on " + labels[0].toLowerCase() + "…";
      taskCount = labels.length;
    },
    start(skill, instruction) {
      attach();
      skills.add(skill);
      const row = node("li");
      row.dataset.state = "working";
      const result = node("small", skill + " · Working");
      row.append(node("span", instruction), result);
      list.append(row);
      running.set(row, { instruction, skill });
      last = skill;
      describe();
      return (outcome) => {
        if (!running.delete(row)) return;
        row.dataset.state = "done";
        result.textContent = skill + " · " + outcome;
        describe();
      };
    },
    finish(state, next) {
      block.removeAttribute("aria-busy");
      if (!list.childElementCount) {
        detail.remove();
        if (!block.querySelector(".agent-result")) block.replaceChildren();
        return;
      }
      for (const [row, step] of running) {
        row.dataset.state = "failed";
        row.lastElementChild.textContent = step.skill + " · Could not finish";
      }
      running.clear();
      const count = list.childElementCount;
      detail.dataset.state = state;
      summary.textContent =
        (skills.size === 1 ? last : count + " steps") + " · " + state;
      queue.textContent = next.length ? "Next · " + next.join(" → ") : "";
      if (state === "Stopped" || next.length || skills.size > 1)
        detail.open = true;
    },
  };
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
function chartLine(rows, format) {
  const values = rows.map(([, v]) => v),
    min = Math.min(0, ...values),
    max = Math.max(0, ...values);
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  svg.setAttribute("viewBox", "0 0 320 108");
  svg.setAttribute("preserveAspectRatio", "none");
  svg.setAttribute("aria-hidden", "true");
  function draw(tag, attrs) {
    const el = document.createElementNS(svg.namespaceURI, tag);
    for (const [key, val] of Object.entries(attrs)) el.setAttribute(key, val);
    svg.append(el);
  }
  const y = (v) => (max === min ? 54 : 98 - (88 * (v - min)) / (max - min));
  const x = (i) =>
    values.length === 1 ? 160 : 6 + (i * 308) / (values.length - 1);
  const points = values.map((v, i) => x(i) + "," + y(v)).join(" ");
  draw("polyline", { points: "0," + y(0) + " 320," + y(0), class: "baseline" });
  draw("polygon", {
    points:
      x(0) +
      "," +
      y(0) +
      " " +
      points +
      " " +
      x(values.length - 1) +
      "," +
      y(0),
  });
  draw("polyline", { points });
  const plot = node("div", null, "agent-plot");
  plot.setAttribute("aria-hidden", "true");
  plot.append(svg);
  values.forEach((value, i) => {
    const point = node("span", null, value < 0 ? "negative" : "positive");
    point.style.left = (x(i) / 320) * 100 + "%";
    point.style.top = (y(value) / 108) * 100 + "%";
    point.title = rows[i][0] + " · " + format(value);
    plot.append(point);
  });
  const figure = node("figure", null, "agent-line");
  const scale = node("div", null, "agent-scale");
  scale.append(
    node("span", format(max)),
    node("span", min === max ? "" : format(min)),
  );
  const caption = node("figcaption");
  caption.append(node("span", rows[0][0]), node("span", rows.at(-1)[0]));
  const detail = node("details");
  detail.append(
    node("summary", "Daily amounts"),
    table(rows.map(([day, v]) => [day, format(v)])),
  );
  figure.append(scale, plot, caption, detail);
  return figure;
}
export function response(target, run) {
  const block = node("article", null, "agent-answer");
  target.append(block);
  let group, result;
  function append(el) {
    if (!result) {
      speaker(block);
      result = node("div", null, "agent-result");
      block.append(result);
    }
    result.append(el);
  }
  return {
    activity: activity(block),
    separate() {
      result = null;
      group = null;
    },
    say: (text) => append(markdown(text)),
    facts: (rows) => append(table(rows)),
    download(label, fn) {
      const control = this.choose(label, fn);
      control.onclick = fn;
    },
    choose(label, fn, detail) {
      const control = node(
        "button",
        label,
        detail ? "agent-choice" : "agent-chip",
      );
      control.type = "button";
      if (detail) control.append(node("small", detail));
      control.onclick = () => run((ctx) => fn(ctx, control), label);
      const cls = detail ? "agent-options" : "agent-actions";
      if (group?.className !== cls || group !== result?.lastElementChild) {
        group = node("div", null, cls);
        append(group);
      }
      group.append(control);
      return control;
    },
    bars(rows) {
      const max = Math.max(1, ...rows.map(([, count]) => count));
      const chart = table(rows);
      chart.classList.add("agent-bars");
      for (const [i, [, count]] of rows.entries()) {
        const track = node("span", null, "agent-track"),
          bar = node("span", null, "agent-bar");
        track.append(bar);
        bar.style.width = (count / max) * 100 + "%";
        chart.rows[i].lastChild.prepend(track);
      }
      append(chart);
    },
    // Name, state and wording come from the caller; the drawing only repeats the state.
    rooms(rows) {
      const list = node("ul", null, "agent-rooms");
      for (const [name, label, state] of rows) {
        const item = node("li");
        item.dataset.state = state;
        const cottage = node("i");
        cottage.setAttribute("aria-hidden", "true");
        item.append(cottage, node("span", name), node("strong", label));
        list.append(item);
      }
      append(list);
    },
    line(rows, format) {
      append(chartLine(rows, format));
    },
  };
}
