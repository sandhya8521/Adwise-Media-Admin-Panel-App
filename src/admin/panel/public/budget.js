// Budget Allocation: the two-step page of the admin_adwise panel. Loaded before
// admin.js, whose helpers (el, api, money, link, isOpen, $) it uses once it runs.

const AD_PLATFORMS = [
  { id: "facebook", label: "Facebook", color: "#1877F2" },
  { id: "instagram", label: "Instagram", color: "#E1306C" },
  { id: "google", label: "Google", color: "#34A853" },
  { id: "whatsapp", label: "WhatsApp", color: "#22C55E" },
];
const DEFAULT_DAYS = "10";

const round2 = (value) => Math.round(value * 100) / 100;
const isoDate = (date) =>
  [date.getFullYear(), date.getMonth() + 1, date.getDate()].map((n) => String(n).padStart(2, "0")).join("-");

let budgetState;
let budgetRequest = 0;

const freshBudget = () => ({
  step: 1,
  mobile: "",
  busy: false,
  problem: "",
  customer: null,
  payments: [],
  campaigns: [],
  paymentId: "",
  payment: null, // full payment, loaded once a paid one is chosen
  campaignId: "",
  ...freshAllocation(),
});
const freshAllocation = () => ({
  start: isoDate(new Date()),
  days: DEFAULT_DAYS,
  platforms: AD_PLATFORMS.map((p) => ({ ...p, enabled: false, daily: "" })),
  result: null,
});

/** One payment in the form of the search results. */
const asChoice = (p) => ({
  id: p.id,
  amount: Number(p.amount) - p.design_charge,
  status: "paid",
  plan: [p.plan, p.package].filter(Boolean).join(", "),
});

/** Fills step 2 with what was saved before. */
function takePayment(payment) {
  const s = budgetState;
  Object.assign(s, freshAllocation(), { payment, campaigns: payment.campaigns });
  // The search knows only the plan keys; the payment has the names.
  s.payments = s.payments.map((p) => (p.id === payment.id ? asChoice(payment) : p));
  const saved = payment.allocations;
  const has = (id) => s.campaigns.some((c) => c.id === id);
  s.campaignId = has(saved[0]?.campaign_id) ? saved[0].campaign_id : "";
  if (!saved.length) return;
  const [, days, start] = saved[0].remarks?.match(/^Duration: (\d+) days(?: from (\S+))?/) ?? [];
  if (days) s.days = days;
  if (start) s.start = start;
  for (const p of s.platforms) {
    const amount = saved
      .filter((a) => a.platform.toLowerCase() === p.id)
      .reduce((sum, a) => sum + Number(a.amount), 0);
    // Rounded down, so that the days together never cost more than was saved.
    if (amount > 0) Object.assign(p, { enabled: true, daily: String(Math.floor((amount / Number(s.days)) * 100 + 1e-6) / 100) });
  }
}

/** Runs one request; an answer that arrives after a newer request is dropped. */
async function budgetLoad(load, use) {
  const request = ++budgetRequest;
  Object.assign(budgetState, { busy: true, problem: "" });
  renderBudget();
  try {
    const data = await load();
    if (request !== budgetRequest) return;
    use(data);
  } catch (error) {
    if (request !== budgetRequest) return;
    budgetState.problem = error.message;
  }
  budgetState.busy = false;
  renderBudget();
}

/** #budget starts empty, #budget/12 starts with payment 12 chosen. */
function openBudget(id) {
  budgetRequest++;
  budgetState = freshBudget();
  if (!id) return renderBudget();
  return budgetLoad(() => api("payments/" + encodeURIComponent(id)), (payment) => {
    budgetState.customer = { id: payment.user_id, name: payment.customer || payment.business, phone: payment.phone };
    budgetState.mobile = payment.phone.replace(/\D/g, "").slice(-10);
    budgetState.payments = [asChoice(payment)];
    budgetState.paymentId = String(payment.id);
    takePayment(payment);
  });
}

function searchCustomer(event) {
  event.preventDefault();
  const { mobile } = budgetState;
  budgetState = { ...freshBudget(), mobile };
  if (!/^[6-9]\d{9}$/.test(mobile)) {
    budgetState.problem = "Please enter a valid 10-digit Indian mobile number.";
    return renderBudget();
  }
  return budgetLoad(() => api("budget/customer?" + new URLSearchParams({ mobile })), (data) => {
    Object.assign(budgetState, { customer: data.user, payments: data.payments, campaigns: data.campaigns });
  });
}

function choosePayment(id) {
  Object.assign(budgetState, { paymentId: id, payment: null, campaignId: "", problem: "" }, freshAllocation());
  budgetRequest++;
  budgetState.busy = false;
  if (budgetState.payments.find((p) => String(p.id) === id)?.status !== "paid") return renderBudget();
  return budgetLoad(() => api("payments/" + id), takePayment);
}

/** Every number and message of step 2, from what is typed now. */
function budgetTotals() {
  const { platforms, payment, days: typedDays, start } = budgetState;
  const paid = Number(payment.amount) - payment.design_charge;
  const days = Number(typedDays);
  const validDays = Number.isInteger(days) && days >= 1 && days <= 365;
  const used = platforms.filter((p) => p.enabled);
  const totalOf = (p) => (validDays ? round2(Math.max(0, Number(p.daily) || 0) * days) : 0);
  const daily = round2(used.reduce((sum, p) => sum + Math.max(0, Number(p.daily) || 0), 0));
  const total = round2(used.reduce((sum, p) => sum + totalOf(p), 0));
  const rest = round2(paid - total);
  let end = "";
  if (start && validDays) {
    const date = new Date(start + "T00:00:00");
    date.setDate(date.getDate() + days - 1);
    end = isoDate(date);
  }
  const errors = [
    !used.length && "Enable at least one advertising platform.",
    !start && "Please select a campaign start date.",
    !validDays && "Campaign duration must be 1 to 365 full days.",
    ...used.map((p) => !(Number(p.daily) > 0) && `${p.label}: enter a daily budget greater than zero.`),
    rest < 0 && "Total campaign allocation cannot exceed the paid amount.",
  ].filter(Boolean);
  return { paid, days, daily, total, rest, end, errors, totalOf };
}

async function saveBudget() {
  const s = budgetState;
  const { days, errors } = budgetTotals();
  if (errors.length || s.busy) return;
  s.busy = true;
  s.result = null;
  renderBudget();
  try {
    const payment = await api(`payments/${s.payment.id}/budget`, {
      campaign: s.campaignId,
      start_date: s.start,
      days,
      daily: Object.fromEntries(s.platforms.filter((p) => p.enabled).map((p) => [p.id, Number(p.daily)])),
    });
    s.payment = payment;
    s.result = { ok: true };
  } catch (error) {
    s.result = { error: error.message };
  }
  s.busy = false;
  if (s === budgetState) renderBudget();
}

function goToStep(step) {
  budgetState.step = step;
  renderBudget();
  scrollTo(0, 0);
}

const budgetField = (label, input) => el("label", { className: "field" }, label, input);
const autoField = (label, value, placeholder) =>
  budgetField(label, el("input", { readOnly: true, value: value ?? "", placeholder }));
const tile = (label, value, className = "") =>
  el("div", { className: "card tile" }, el("p", { className: "eyebrow" }, label), el("b", { className }, value));
const heading = (kicker, title, text) =>
  el("div", { className: "block" }, kicker && el("p", { className: "kicker" }, kicker), el("h2", {}, title), el("p", { className: "lead" }, text));

function budgetStep1() {
  const s = budgetState;
  const choice = s.payments.find((p) => String(p.id) === s.paymentId);
  const campaign = s.campaigns.find((c) => c.id === s.campaignId);
  const unpaid = choice && choice.status !== "paid";
  const ready = Boolean(s.payment && campaign && !s.busy);

  const mobile = el("input", {
    id: "budget-mobile", type: "tel", inputMode: "numeric", autocomplete: "off", value: s.mobile,
    placeholder: "Search Mobile Number...",
    oninput: () => {
      // A pasted +91 number keeps its last ten digits.
      const digits = mobile.value.replace(/\D/g, "");
      const typed = digits.length > 10 ? digits.slice(-10) : digits;
      const stale = s.customer || s.problem || s.busy;
      s.mobile = mobile.value = typed;
      if (stale) {
        // Another number: the old customer must not stay on screen.
        budgetRequest++;
        budgetState = { ...freshBudget(), mobile: typed };
        renderBudget();
      }
    },
  });
  const payment = el("select", {
    id: "budget-payment", disabled: !s.payments.length, onchange: () => choosePayment(payment.value),
  },
  el("option", { value: "" }, !s.customer ? "Search Customer First" : s.payments.length ? "Select Payment" : "No Payment Available"),
  s.payments.map((p) => el("option", { value: p.id }, `${p.id} - ${money(p.amount)} - ${p.status.toUpperCase()}`)));
  payment.value = s.paymentId;
  const campaigns = el("select", {
    id: "budget-campaign", disabled: !s.payment || !s.campaigns.length,
    onchange: () => { s.campaignId = campaigns.value; renderBudget(); },
  },
  el("option", { value: "" }, !s.customer ? "Search Customer First" : !s.campaigns.length ? "No Campaign Available" : s.payment ? "Select Campaign" : "Select Payment First"),
  s.campaigns.map((c) => el("option", { value: c.id }, c.name || "Unnamed Campaign")));
  campaigns.value = s.campaignId;

  const note = (kind, text) => el("p", { className: "note " + kind, role: kind === "bad" ? "alert" : "status" }, text);
  return [
    heading("Step 1", "Customer & Campaign Selection",
      "Search customer payment and map it with the correct Meta campaign before allocating advertising budget."),
    el("form", { onsubmit: searchCustomer },
      el("div", { className: "cols-3" },
        el("div", { className: "card pad" },
          el("h2", {}, "Customer Information"),
          el("p", { className: "lead" }, "Search customer using registered mobile number."),
          budgetField("Customer Mobile Number", mobile),
          autoField("Customer Name", s.customer && (s.customer.name || "No name yet"), "Auto Filled"),
          el("div", { className: "pair" },
            autoField("User ID", s.customer?.id, "Not Available"),
            autoField("Customer Phone", s.customer?.phone, "Not Available"))),
        el("div", { className: "card pad" },
          el("h2", {}, "Payment Information"),
          el("p", { className: "lead" }, "Customer payments load automatically after search."),
          budgetField("Payment ID", payment),
          el("div", { className: "pair" },
            autoField("Amount For Ads", choice && money(choice.amount), "Select Payment"),
            autoField("Status", choice?.status.toUpperCase(), "Select Payment")),
          autoField("Package Name", choice?.plan, "Select Payment")),
        el("div", { className: "card pad" },
          el("h2", {}, "Campaign Information"),
          el("p", { className: "lead" }, "Select a campaign mapped with this customer."),
          budgetField("Campaign Name", campaigns),
          autoField("Facebook Page Name", campaign && (campaign.page_name || "—"), "Select Campaign"),
          autoField("Facebook Page ID", campaign && (campaign.page_id || "—"), "Select Campaign"),
          autoField("Meta Campaign ID", campaign?.id, "Select Campaign"))),
      el("div", { className: "actions" },
        el("button", { id: "budget-search", className: "btn main", disabled: s.busy }, s.busy ? "Loading..." : "Search Customer"),
        el("button", { id: "budget-clear", type: "button", className: "btn", onclick: () => {
          if (location.hash === "#budget") openBudget();
          else location.hash = "budget";
        } }, "Clear"))),
    s.problem && note("bad", s.problem),
    s.customer && !s.payments.length && note("warn", "No payment records are available for this customer."),
    s.customer && !s.campaigns.length && note("warn", "No campaigns are mapped with this customer. A budget needs a campaign."),
    unpaid && note("warn", "This payment is not marked as paid. Select a paid payment to continue."),
    s.payment?.allocations.length > 0 && note("", `This payment already has a budget: ${s.payment.allocations
      .map((a) => `${a.platform} ${money(a.amount)}`).join(", ")}. Saving again replaces it.`),
    choice && campaign && [
      heading("", "Summary", "What you are about to allocate."),
      el("div", { className: "tiles" },
        tile("Amount for ads", money(choice.amount)),
        tile("Package", choice.plan || "—", "small"),
        tile("Campaign", campaign.name || "Unnamed Campaign", "small"),
        tile("Campaign status", (campaign.status || "unknown").toUpperCase(), "small")),
    ],
    el("div", { className: "actions" },
      el("button", { id: "budget-next", type: "button", className: "btn main", disabled: !ready, onclick: () => goToStep(2) }, "Next →")),
  ];
}

function budgetStep2() {
  const s = budgetState;
  const campaign = s.campaigns.find((c) => c.id === s.campaignId);
  const updates = []; // each shows the new totals in one place

  const live = (node, show) => { updates.push((t) => show(node, t)); return node; };
  const text = (show, props = {}) => live(el("b", props), (node, t) => { node.textContent = show(t); });
  const meter = (label, percent, color) => {
    const value = el("span");
    const bar = el("i");
    if (color) bar.style.background = color;
    updates.push((t) => {
      const share = t.paid > 0 ? (percent(t) / t.paid) * 100 : 0;
      value.textContent = share.toFixed(1) + "%";
      bar.style.width = Math.min(share, 100) + "%";
      if (!color) bar.style.background = share > 100 ? "var(--danger)" : "";
    });
    return [el("div", { className: "meter-top" }, el("span", {}, label), value), el("div", { className: "meter" }, bar)];
  };
  const typed = (target, key, props) => {
    const input = el("input", { value: target[key], disabled: s.busy, ...props });
    input.oninput = () => { target[key] = input.value; s.result = null; update(); };
    return input;
  };

  const cards = s.platforms.map((p) => {
    const badge = el("span", { className: "badge" }, p.label[0]);
    badge.style.borderColor = p.color;
    badge.style.background = p.color + "1F";
    return el("div", { className: "card platform" + (p.enabled ? " on" : "") },
      el("header", {}, badge,
        el("div", {}, el("h3", {}, p.label), el("p", { className: "lead" }, "Daily advertising budget")),
        el("button", {
          id: "budget-toggle-" + p.id, type: "button", className: "toggle", disabled: s.busy,
          "aria-pressed": p.enabled, "aria-label": `${p.enabled ? "Disable" : "Enable"} ${p.label}`,
          onclick: () => { p.enabled = !p.enabled; s.result = null; renderBudget(); },
        }, p.enabled ? "Enabled" : "Disabled")),
      budgetField("Daily Budget", el("div", { className: "rupee" }, typed(p, "daily", {
        id: "budget-daily-" + p.id, type: "number", min: 0, step: 0.01, inputMode: "decimal",
        placeholder: "Enter daily budget", disabled: s.busy || !p.enabled,
      }))),
      el("div", { className: "sums" },
        el("div", {}, el("p", { className: "eyebrow" }, "Daily budget"), text(() => money(p.enabled ? Number(p.daily) || 0 : 0))),
        el("div", {}, el("p", { className: "eyebrow" }, "Campaign total"), text((t) => money(p.enabled ? t.totalOf(p) : 0)))),
      meter("Payment utilization", (t) => (p.enabled ? t.totalOf(p) : 0), p.color));
  });

  const liveTile = (label, show, className) =>
    el("div", { className: "card tile" }, el("p", { className: "eyebrow" }, label), text(show, { className }));
  const problems = live(el("div", { className: "note warn" }), (node, t) => {
    node.hidden = !t.errors.length;
    node.replaceChildren("Complete the following before saving:", el("ul", {}, t.errors.map((e) => el("li", {}, e))));
  });
  const result = live(el("p", { role: "status" }), (node) => {
    node.hidden = !s.result;
    node.className = "note " + (s.result?.ok ? "ok" : "bad");
    node.replaceChildren(...(s.result?.ok
      ? ["Budget allocation saved. The app shows it now. ", el("a", { href: link("payments", s.payment.id) }, "Open the payment")]
      : [s.result?.error ?? ""]));
  });
  const save = live(el("button", { id: "budget-save", type: "button", className: "btn main", onclick: saveBudget },
    s.busy ? "Saving..." : "Save Allocation"), (node, t) => { node.disabled = s.busy || t.errors.length > 0; });
  const end = live(el("input", { readOnly: true, placeholder: "Automatically calculated" }), (node, t) => {
    node.value = t.end && day(t.end + "T00:00:00");
  });

  const update = () => {
    const totals = budgetTotals();
    updates.forEach((show) => show(totals));
  };
  const nodes = [
    heading("Step 2", "Platform Budget Allocation", "Configure daily budgets for each platform under one campaign."),
    el("div", { className: "cols-2" },
      el("div", { className: "card tile" }, el("p", { className: "eyebrow" }, "Selected customer"),
        el("b", { className: "small" }, s.customer.name || "No name yet"), el("p", { className: "lead" }, s.customer.phone)),
      el("div", { className: "card tile" }, el("p", { className: "eyebrow" }, "Selected campaign"),
        el("b", { className: "small" }, campaign.name || "Unnamed Campaign"), el("p", { className: "lead" }, "Meta Campaign ID: " + campaign.id))),
    el("div", { className: "card pad schedule block" },
      el("h2", {}, "Campaign Schedule"),
      el("p", { className: "lead" }, "One common duration applies to all enabled platforms."),
      el("div", { className: "cols-3" },
        budgetField("Campaign Start Date", typed(s, "start", { id: "budget-start", type: "date" })),
        budgetField("Campaign Duration (days)", typed(s, "days", { id: "budget-days", type: "number", min: 1, max: 365, step: 1, placeholder: "Enter days" })),
        budgetField("Calculated End Date", end))),
    heading("", "Platform Configuration", "Enable the platforms you want to allocate budget to."),
    el("div", { className: "cols-2" }, cards),
    heading("", "Allocation Summary", "The customer sees the total campaign allocation as the budget in the app."),
    el("div", { className: "tiles" },
      liveTile("Paid for ads", (t) => money(t.paid)),
      liveTile("Daily allocation", (t) => money(t.daily), "blue"),
      liveTile("Total campaign allocation", (t) => money(t.total), "blue"),
      live(liveTile("Unallocated balance", (t) => (t.rest < 0 ? "-" : "") + money(Math.abs(t.rest))),
        (node, t) => { node.lastChild.className = t.rest < 0 ? "bad" : "ok"; })),
    el("div", { className: "card pad" }, meter("Payment Allocation Progress", (t) => t.total)),
    problems,
    result,
    el("div", { className: "actions apart" },
      el("button", { id: "budget-back", type: "button", className: "btn", disabled: s.busy, onclick: () => goToStep(1) }, "← Back to Step 1"),
      save),
  ];
  update();
  return nodes;
}

function renderBudget() {
  const { step } = budgetState;
  const focused = document.activeElement?.id;
  $("budget").replaceChildren(...[
    el("div", { className: "banner" },
      el("div", {},
        el("p", { className: "kicker" }, "Finance & Budget Management"),
        el("h1", {}, "Budget Allocation Management"),
        el("p", { className: "lead" }, "Set the advertising budget the customer sees in the app, for each platform.")),
      el("ol", { className: "steps" }, ["Selection", "Allocation"].map((label, i) =>
        el("li", step === i + 1 ? { "aria-current": "step" } : {}, `${i + 1} ${label}`)))),
    step === 1 ? budgetStep1() : budgetStep2(),
  ].flat(Infinity).filter(Boolean));
  // Drawing again must not throw the keyboard user out of the field.
  if (focused?.startsWith("budget-")) $(focused)?.focus();
}
