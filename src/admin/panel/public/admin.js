const $ = (id) => document.getElementById(id);
const PLATFORMS = { facebook: "Facebook", instagram: "Instagram", whatsapp: "WhatsApp", google: "Google" };
const FILES = { logo: "Logo", photo: "Photo", ad: "Finished ad" };
const TABS = { budget: "Budget to set", design: "Design to make", all: "All" };

const SECTIONS = { budget: "Budget Allocation", payments: "Payments", users: "Users", plans: "Plans" };
const ABOUT = {
  payments: "Paid orders, and what still needs a budget or a design.",
  users: "Everyone who has logged in to the app.",
  plans: "Plans, packages and prices the app sells.",
};

let show = "budget";
let page = 0;
let listRequest = 0;

/** Builds an element. Text is always set as text, never as HTML. */
function el(tag, props = {}, ...children) {
  const node = document.createElement(tag);
  for (const [key, value] of Object.entries(props)) {
    if (key in node) node[key] = value;
    else node.setAttribute(key, value);
  }
  node.append(...children.flat(Infinity).filter((child) => child != null && child !== false));
  return node;
}

const money = (value) => "₹" + Number(value).toLocaleString("en-IN");
const day = (value) =>
  new Date(value).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" });
const date = (value) =>
  new Date(value).toLocaleString("en-IN", { day: "numeric", month: "short", year: "numeric", hour: "numeric", minute: "2-digit" });

async function api(path, body) {
  let response;
  try {
    response = await fetch("/admin/api/" + path, body && {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
  } catch {
    throw new Error("No connection to the server. Check your internet and try again.");
  }
  if (response.status === 401) location.replace("/admin/login" + location.hash);
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.message || "Something went wrong. Reload the page and try again.");
  return data;
}

/** The address is #section or #section/item. */
const route = () => {
  const [section, id] = location.hash.slice(1).split("/").map(decodeURIComponent);
  return { section: section in SECTIONS ? section : "payments", id };
};
const link = (section, id) => `#${section}/${encodeURIComponent(id)}`;
const isOpen = (section, id) => route().section === section && route().id === String(id);

function markSelected() {
  for (const row of document.querySelectorAll(".row")) {
    row.setAttribute("aria-current", row.hash === location.hash);
  }
}

function row(p) {
  const todo = [
    !p.allocated && "Set budget",
    p.made_by === "designer" && !p.done_at && "Make design",
  ].filter(Boolean);
  return el("a", { className: "row", href: link("payments", p.id) },
    el("strong", {}, p.business || p.customer || p.phone),
    el("span", { className: "money" }, money(p.amount)),
    el("span", { className: "sub" }, [p.plan, p.package].filter(Boolean).join(", ")),
    el("span", { className: "sub" }, day(p.paid_at)),
    todo.length > 0 && el("span", { className: "todo" }, todo.join(" and ")));
}

const empty = (text) => el("p", { className: "empty" }, text);

const LISTS = {
  async payments(q) {
    const data = await api("payments?" + new URLSearchParams({ show, q, page }));
    return {
      top: Object.entries(TABS).map(([key, label]) => el("button", {
        type: "button",
        "aria-pressed": key === show,
        onclick: () => { show = key; page = 0; loadList(); },
      }, key === "all" ? label : `${label} (${data.counts[key]})`)),
      rows: data.payments.map(row),
      more: data.more,
      nothing: q ? "No payment matches this search here. Try the All tab."
        : show === "all" ? "No payments yet." : "All done. Nothing is waiting here.",
    };
  },

  async users(q) {
    const data = await api("users?" + new URLSearchParams({ q, page }));
    const count = (label, value) => tile(label, value.toLocaleString("en-IN"));
    return {
      top: [],
      stats: [
        count("Users", data.counts.total),
        count("Logged in this week", data.counts.login_week),
        count("New this week", data.counts.new_week),
        count("Have paid", data.counts.paying)],
      rows: data.users.map((u) => el("a", { className: "row", href: link("users", u.id) },
        el("strong", {}, u.business || u.name || u.phone),
        el("span", { className: "money" }, u.paid ? money(u.paid) : ""),
        el("span", { className: "sub" }, u.phone),
        el("span", { className: "sub" }, day(u.last_login_at || u.created_at)))),
      more: data.more,
      nothing: q ? "No user matches this search." : "Nobody has logged in yet.",
    };
  },

  async plans() {
    const data = await api("plans");
    return {
      top: [el("a", { className: "btn main", href: link("plans", "new") }, "Add a plan")],
      rows: [
        ...data.plans.map((p) => {
          const onSale = p.packages.filter((k) => k.active);
          return el("a", { className: "row", href: link("plans", p.plan_key) },
            el("strong", {}, p.title),
            el("span", { className: "money" }, onSale.length ? "from " + money(onSale[0].price) : ""),
            el("span", { className: "sub" }, `${onSale.length} of ${p.packages.length} packages on sale`),
            el("span", { className: "sub" }, p.active && onSale.length ? (p.popular ? "Most popular" : "") : "Not in the app"));
        }),
        el("a", { className: "row", href: link("plans", "design-charge") },
          el("strong", {}, "Design charge"),
          el("span", { className: "money" }, data.design_charge ? money(data.design_charge) : "Free"),
          el("span", { className: "sub" }, "When our designer makes the ad image")),
      ],
    };
  },
};

async function loadList() {
  const request = ++listRequest;
  const { section } = route();
  const isBudget = section === "budget";
  $("search").hidden = isBudget || section === "plans";
  $("workspace").hidden = $("page-head").hidden = isBudget;
  $("budget").hidden = !isBudget;
  if (section !== "users") $("stats").replaceChildren();
  for (const item of $("sections").querySelectorAll("a")) {
    item.setAttribute("aria-current", item.hash === "#" + section ? "page" : "false");
  }
  if (isBudget) return;
  $("page-head").firstChild.textContent = SECTIONS[section];
  $("page-head").lastChild.textContent = ABOUT[section];
  try {
    const list = await LISTS[section]($("q").value.trim());
    if (request !== listRequest) return;
    $("stats").replaceChildren(...(list.stats ?? []));
    $("tabs").replaceChildren(...list.top);
    $("rows").replaceChildren(...(list.rows.length ? list.rows : [empty(list.nothing)]));
    const move = (label, step) => el("button", { type: "button", className: "btn", onclick: () => { page += step; loadList(); scrollTo(0, 0); } }, label);
    $("pager").replaceChildren(page > 0 ? move("Newer", -1) : "", list.more ? move("Older", 1) : "");
    markSelected();
  } catch (error) {
    if (request === listRequest) $("rows").replaceChildren(el("p", { className: "empty error" }, error.message));
  }
}

function facts(pairs) {
  return el("dl", {}, pairs.filter(([, value]) => value).map(([label, value]) => [el("dt", {}, label), el("dd", {}, String(value))]));
}

/** Only shows the budget. It is set on the Budget Allocation page. */
function budgetSection(p) {
  if (!p.allocated) {
    return [
      el("h3", {}, "Ad budget"),
      el("p", { className: "lead" }, "Not set yet. The app shows ₹0 until you set it."),
      el("p", {}, el("a", { className: "btn main", href: link("budget", p.id) }, "Set budget")),
    ];
  }
  return [
    el("h3", {}, "Ad budget"),
    el("p", { className: "lead" }, p.allocations[0].campaign_id
      ? `The app shows ${money(p.allocations.reduce((sum, a) => sum + Number(a.amount), 0))}`
      : "Not in the app yet. Choose the campaign under Change budget."),
    facts([
      ["Campaign", p.allocations[0].campaign || "No campaign chosen"],
      ...p.allocations.map((a) => [PLATFORMS[a.platform.toLowerCase()] || a.platform, [money(a.amount), a.remarks?.replace(/^Duration: /, "for ")].filter(Boolean).join(" ")]),
    ]),
    el("p", {}, el("a", { className: "btn", href: link("budget", p.id) }, "Change budget")),
  ];
}

function designSection(p) {
  if (!p.design_id) return [];
  const byUs = p.made_by === "designer";
  const error = el("p", { className: "error", role: "alert" });
  const toggle = byUs && el("button", {
    type: "button",
    className: "btn",
    onclick: async () => {
      toggle.disabled = true;
      try {
        await api(`designs/${p.design_id}/done`, { done: !p.done_at });
        if (isOpen("payments", p.id)) loadDetail();
        loadList();
      } catch (problem) {
        error.textContent = problem.message;
        toggle.disabled = false;
      }
    },
  }, p.done_at ? "Mark as not finished" : "Mark design as finished");
  return [
    el("h3", {}, byUs ? "Design we make" : "Customer's own ad image"),
    byUs && facts([
      ["Ad message", p.headline],
      ["Phone on the ad", p.design_phone],
      ["Language", p.language],
      ["Style they liked", p.sample],
      ["Notes", p.notes],
      ["Finished", p.done_at && date(p.done_at)],
    ]),
    p.files.length > 0 && el("div", { className: "files" }, p.files.map((f) =>
      el("a", { href: "/admin/api/files/" + f.id, target: "_blank", rel: "noopener" },
        el("img", { src: "/admin/api/files/" + f.id, alt: "", loading: "lazy" }), FILES[f.kind]))),
    byUs && el("p", {}, toggle),
    error,
  ];
}

const back = () => el("a", { className: "btn back", href: "#" + route().section }, "Back to " + SECTIONS[route().section].toLowerCase());

function showPayment(p) {
  const adBudget = Number(p.amount) - p.design_charge;
  const amount = (label, value) => el("div", {}, el("b", {}, money(value)), el("span", {}, label));
  const f = p.form;
  $("detail").replaceChildren(...[
    back(),
    el("h2", { className: "title" }, p.business || p.customer || "Customer"),
    el("p", { className: "lead" }, [p.customer !== p.business && p.customer, p.category].filter(Boolean).join(", "), " ",
      el("a", { href: link("users", p.user_id) }, p.phone)),
    el("div", { className: "split" },
      amount("Paid", p.amount),
      p.design_charge > 0 && amount("Design charge", p.design_charge),
      amount("For ads", adBudget)),
    budgetSection(p),
    designSection(p),
    el("h3", {}, "Audience"),
    f ? facts([
      ["Area", f.target_area],
      ["Age", f.min_age && `${f.min_age} to ${f.max_age}`],
      ["Gender", f.gender],
      ["Details", f.targeting_details],
      ["Contact number", f.contact_number],
    ]) : el("p", { className: "lead" }, "The customer has not sent the audience form."),
    el("h3", {}, "Payment"),
    facts([
      ["Plan", [p.plan, p.package].filter(Boolean).join(", ")],
      ["Paid on", date(p.paid_at)],
      ["Razorpay ID", p.razorpay_payment_id],
    ]),
  ].flat(Infinity).filter(Boolean));
}

function showUser(u) {
  $("detail").replaceChildren(...[
    back(),
    el("h2", { className: "title" }, u.name || u.businesses[0]?.name || u.phone),
    el("p", { className: "lead" }, el("a", { href: "tel:" + u.phone }, u.phone), u.email && ", " + u.email),
    el("div", { className: "split" },
      el("div", {}, el("b", {}, money(u.paid)), el("span", {}, "Paid in total")),
      el("div", {}, el("b", {}, String(u.campaigns)), el("span", {}, "Campaigns"))),
    el("h3", {}, "Account"),
    facts([
      ["First login", date(u.created_at)],
      ["Last login", u.last_login_at ? date(u.last_login_at) : "Not recorded yet"],
      ["Facebook Pages", u.pages.map((p) => p.name).join(", ") || "None linked"],
    ]),
    el("h3", {}, u.businesses.length > 1 ? "Businesses" : "Business"),
    el("ul", { className: "plain" }, u.businesses.map((b) => el("li", {},
      el("strong", {}, b.name || "No name yet"),
      el("div", { className: "lead" }, [b.category, b.phone, b.address, b.gst_number && "GST " + b.gst_number].filter(Boolean).join(", "))))),
    el("h3", {}, "Payments"),
    u.payments.length
      ? el("ul", { className: "plain" }, u.payments.map((p) => el("li", {},
        el("a", { href: link("payments", p.id) }, money(p.amount)), ` ${[p.plan, p.package].filter(Boolean).join(", ")}, ${day(p.paid_at)}`)))
      : el("p", { className: "lead" }, "No payments yet."),
  ].flat(Infinity).filter(Boolean));
}

const field = (label, input) => el("label", { className: "field" }, label, input);
const check = (label, checked) => {
  const input = el("input", { type: "checkbox", checked: Boolean(checked) });
  return { input, node: el("label", { className: "check" }, input, label) };
};
const textInput = (value, props = {}) => el("input", { type: "text", value: value ?? "", ...props });
const rupeeInput = (value, props = {}) => el("input", { type: "number", min: 0, step: 1, inputMode: "numeric", value: value ?? "", ...props });

/** A form that sends `read()` to `path` and then calls `done(answer)`. */
function editForm({ path, read, done, button }, ...fields) {
  const note = el("p", { role: "status" });
  const save = el("button", { className: "btn main" }, button);
  return el("form", {
    oninput: () => { note.textContent = ""; },
    onsubmit: async (event) => {
      event.preventDefault();
      save.disabled = true;
      note.textContent = "";
      try {
        const answer = await api(path, read());
        note.className = "saved";
        note.textContent = "Saved. The app shows it now.";
        done?.(answer);
        loadList();
      } catch (problem) {
        note.className = "error";
        note.textContent = problem.message;
      }
      save.disabled = false;
    },
  }, fields, note, save);
}

function planForm(plan) {
  const title = textInput(plan?.title, { maxLength: 60, required: true });
  const description = el("textarea", { maxLength: 300, value: plan?.description ?? "" });
  const highlight = textInput(plan?.highlight, { maxLength: 80, placeholder: "Text leads: 135 to 170" });
  const platforms = Object.entries(PLATFORMS).filter(([key]) => key !== "google")
    .map(([key, label]) => ({ key, ...check(label, plan?.platforms?.includes(key)) }));
  const popular = check("Most popular", plan?.popular);
  const active = check("Show in the app", plan?.active ?? true);
  return editForm({
    path: plan ? "plans/" + encodeURIComponent(plan.plan_key) : "plans",
    button: plan ? "Save plan" : "Add plan",
    read: () => ({
      title: title.value,
      description: description.value,
      highlight: highlight.value,
      platforms: platforms.filter((p) => p.input.checked).map((p) => p.key),
      popular: popular.input.checked,
      active: active.input.checked,
    }),
    done: (answer) => { if (!plan) location.hash = link("plans", answer.key); },
  },
  field("Name", title),
  field("Description", description),
  field("Short line with a tick (optional)", highlight),
  el("fieldset", { className: "checks" }, el("legend", {}, "Platforms"), platforms.map((p) => p.node)),
  el("div", { className: "checks" }, popular.node, active.node));
}

function packageForm(planKey, pack) {
  const f = pack?.features ?? {};
  const custom = pack?.type === "custom";
  const title = textInput(pack?.title, { maxLength: 40, required: true, placeholder: "10 Days" });
  const price = rupeeInput(pack?.price, { min: custom ? 1000 : 1, step: custom ? 500 : 1, required: true });
  const oldPrice = rupeeInput(f.original_price);
  const leads = textInput(f.estimated_leads, { maxLength: 30, placeholder: "76 to 96" });
  const views = textInput(f.estimated_views, { maxLength: 30, placeholder: "40K" });
  const badge = textInput(f.badge, { maxLength: 20, placeholder: "Best value" });
  const recommended = check("Selected first", f.is_recommended);
  const active = check("On sale", pack?.active ?? true);
  return editForm({
    path: pack ? "packages/" + encodeURIComponent(pack.package_key) : `plans/${encodeURIComponent(planKey)}/packages`,
    button: pack ? "Save package" : "Add package",
    read: () => ({
      title: title.value,
      price: Number(price.value),
      original_price: oldPrice.value === "" ? null : Number(oldPrice.value),
      estimated_leads: leads.value,
      estimated_views: views.value,
      badge: badge.value,
      is_recommended: recommended.input.checked,
      active: active.input.checked,
    }),
    done: (answer) => showPlans(answer, planKey, answer.key),
  },
  field("Name", title),
  el("div", { className: "pair" },
    field(custom ? "Starting budget (₹)" : "Price (₹)", price),
    field("Old price, crossed out (optional)", oldPrice),
    field("Expected leads (optional)", leads),
    field("Expected views (optional)", views)),
  field("Badge (optional)", badge),
  el("div", { className: "checks" }, active.node, recommended.node));
}

/** `savedKey` is the package that was just saved; it stays open. */
function showPlans(data, id, savedKey) {
  if (!isOpen("plans", id)) return;
  if (id === "new") {
    return $("detail").replaceChildren(back(), el("h2", { className: "title" }, "Add a plan"),
      el("p", { className: "lead" }, "It appears in the app after you add its first package."), el("h3", {}, "Plan"), planForm(null));
  }
  if (id === "design-charge") {
    const value = rupeeInput(data.design_charge, { required: true });
    return $("detail").replaceChildren(back(), el("h2", { className: "title" }, "Design charge"),
      el("p", { className: "lead" }, "Added to any plan when the customer wants our designer to make the ad image. Use 0 for free."),
      el("h3", {}, "Amount"),
      editForm({ path: "design-charge", button: "Save charge", read: () => ({ value: Number(value.value) }) }, field("Charge (₹)", value)));
  }
  const plan = data.plans.find((p) => p.plan_key === id);
  if (!plan) return $("detail").replaceChildren(back(), el("p", { className: "error" }, "Plan not found."));
  $("detail").replaceChildren(
    back(),
    el("h2", { className: "title" }, plan.title),
    el("p", { className: "lead" }, "New prices apply to new orders and extensions. Past payments stay as they are."),
    el("h3", {}, "Packages and prices"),
    ...plan.packages.map((k) => {
      const node = el("details", { open: k.package_key === savedKey },
        el("summary", {}, k.title, el("span", { className: "price" }, money(k.price)),
          el("span", { className: "sub" }, [k.active ? "On sale" : "Hidden", `sold ${k.sold} times`, k.features?.discount_text].filter(Boolean).join(", "))),
        packageForm(plan.plan_key, k));
      if (k.package_key === savedKey) {
        node.querySelector("[role=status]").className = "saved";
        node.querySelector("[role=status]").textContent = "Saved. The app shows it now.";
      }
      return node;
    }),
    el("details", {}, el("summary", {}, "Add a package"), packageForm(plan.plan_key, null)),
    el("h3", {}, "Plan details"),
    planForm(plan));
}

const DETAILS = {
  payments: async (id) => showPaymentIfOpen(await api("payments/" + encodeURIComponent(id))),
  users: async (id) => {
    const user = await api("users/" + encodeURIComponent(id));
    if (isOpen("users", id)) showUser(user);
  },
  plans: async (id) => showPlans(await api("plans"), id),
};
const showPaymentIfOpen = (payment) => { if (isOpen("payments", payment.id)) showPayment(payment); };

async function loadDetail() {
  const { section, id } = route();
  document.body.classList.toggle("open", Boolean(id) && section !== "budget");
  markSelected();
  if (section === "budget") return openBudget(id);
  if (!id) return $("detail").replaceChildren(empty("Choose one from the list."));
  try {
    await DETAILS[section](id);
  } catch (error) {
    if (isOpen(section, id)) $("detail").replaceChildren(back(), el("p", { className: "error" }, error.message));
  }
}

let typing;
$("q").addEventListener("input", () => {
  clearTimeout(typing);
  typing = setTimeout(() => {
    show = $("q").value.trim() ? "all" : "budget";
    page = 0;
    loadList();
  }, 300);
});
$("search").addEventListener("submit", (event) => {
  event.preventDefault();
  location.hash = route().section;
});

const setMenu = (open) => {
  document.body.classList.toggle("menu-open", open);
  $("menu").setAttribute("aria-expanded", open);
};
$("menu").addEventListener("click", () => setMenu(true));
$("shade").addEventListener("click", () => setMenu(false));
$("sections").addEventListener("click", (event) => { if (event.target.closest("a")) setMenu(false); });
addEventListener("keydown", (event) => { if (event.key === "Escape") setMenu(false); });
$("logout").addEventListener("click", async () => {
  try {
    await api("logout", {});
    location.replace("/admin/login");
  } catch (error) {
    alert(error.message);
  }
});

const setCollapsed = (on) => {
  document.body.classList.toggle("collapsed", on);
  $("collapse").setAttribute("aria-label", on ? "Expand sidebar" : "Collapse sidebar");
};
setCollapsed(localStorage.getItem("admin-sidebar-collapsed") === "1");
$("collapse").addEventListener("click", () => {
  const on = !document.body.classList.contains("collapsed");
  setCollapsed(on);
  localStorage.setItem("admin-sidebar-collapsed", on ? "1" : "0");
});

let section = route().section;
addEventListener("hashchange", () => {
  if (route().section !== section) {
    section = route().section;
    page = 0;
    $("q").value = "";
    show = "budget";
    $("rows").replaceChildren();
    $("tabs").replaceChildren();
    $("pager").replaceChildren();
    loadList();
  }
  loadDetail();
  scrollTo(0, 0);
});

loadList();
loadDetail();
