import express from "express";
import { fileURLToPath } from "url";
import {
  endAdminSession,
  hasAdminSession,
  isAdminLogin,
  startAdminSession,
} from "../../middlewares/adminSession.js";
import { passwordAttemptLimiter } from "../../middlewares/passwordAuth.js";
import { getDesignFile } from "../../services/DesignRequestService.js";
import { createBudgetAllocationService, getBudgetAllocationContextService } from "../budgetAllocation/service.js";
import { InputError, addPackage, listPlans, saveDesignCharge, savePackage, savePlan } from "./plans.js";
import { getPayment, listPayments, setDesignDone } from "./service.js";
import { getUser, listUsers } from "./users.js";

const router = express.Router();
const isId = (value) => /^\d{1,9}$/.test(value);
const fail = (res, status, message) => res.status(status).json({ success: false, message });

const handle = (action) => async (req, res) => {
  try {
    if (req.params.id !== undefined && !isId(req.params.id)) return fail(res, 404, "Not found.");
    await action(req, res);
  } catch (error) {
    if (error instanceof InputError) return fail(res, 400, error.message);
    console.error("[ADMIN_PANEL_ERROR]", error);
    fail(res, 500, "Something went wrong. Please try again.");
  }
};

// The panel is off until a password is set.
router.use((req, res, next) =>
  process.env.ADMIN_PASSWORD ? next() : res.status(404).json({ message: "Route not found" })
);

// The browser adds the login cookie by itself. A form on another site cannot
// send JSON, so only JSON may change anything.
router.use((req, res, next) =>
  req.method === "GET" || req.method === "HEAD" || req.is("json")
    ? next()
    : fail(res, 415, "JSON only.")
);
router.use(express.json({ limit: "20kb" }));

const publicFolder = fileURLToPath(new URL("./public", import.meta.url));
const sendPage = (res, name) => res.set("Cache-Control", "no-store").sendFile(name, { root: publicFolder });

router.get("/login", (req, res) =>
  hasAdminSession(req) ? res.redirect("/admin") : sendPage(res, "login.html")
);
router.get(["/login.css", "/login.js"], (req, res) => res.sendFile(req.path.slice(1), { root: publicFolder }));
router.post("/api/login", passwordAttemptLimiter(), (req, res) => {
  if (!isAdminLogin(req.body?.username, req.body?.password)) return fail(res, 401, "Wrong username or password.");
  startAdminSession(req, res);
  res.json({ success: true });
});
router.post("/api/logout", (req, res) => {
  endAdminSession(req, res);
  res.json({ success: true });
});

// Everything below needs the login.
router.use((req, res, next) => {
  if (hasAdminSession(req)) return next();
  return req.path.startsWith("/api/") ? fail(res, 401, "Please sign in again.") : res.redirect("/admin/login");
});

const search = ({ q = "", page = "0" }) => ({
  q: String(q).trim().slice(0, 60),
  page: isId(page) ? Number(page) : 0,
});

router.get("/api/payments", handle(async (req, res) => {
  res.json(await listPayments({ show: String(req.query.show), ...search(req.query) }));
}));

router.get("/api/users", handle(async (req, res) => {
  res.json(await listUsers(search(req.query)));
}));

router.get("/api/users/:id", handle(async (req, res) => {
  const user = await getUser(req.params.id);
  return user ? res.json(user) : fail(res, 404, "User not found.");
}));

/** Every plan change answers with all plans, as the app will now see them. */
const changePlans = (action) =>
  handle(async (req, res) => {
    const key = await action(req);
    if (key === null) return fail(res, 404, "Plan not found.");
    res.json({ key, ...(await listPlans()) });
  });

router.get("/api/plans", changePlans(() => undefined));
router.post("/api/plans", changePlans((req) => savePlan(null, req.body)));
router.post("/api/plans/:key", changePlans((req) => savePlan(req.params.key, req.body)));
router.post("/api/plans/:key/packages", changePlans((req) => addPackage(req.params.key, req.body)));
router.post("/api/packages/:key", changePlans((req) => savePackage(req.params.key, req.body)));
router.post("/api/design-charge", changePlans((req) => saveDesignCharge(req.body?.value)));

router.get("/api/payments/:id", handle(async (req, res) => {
  const payment = await getPayment(req.params.id);
  return payment ? res.json(payment) : fail(res, 404, "Payment not found.");
}));

/** Step 1 of Budget Allocation: a customer's payments and campaigns. */
router.get("/api/budget/customer", handle(async (req, res) => {
  const mobile = String(req.query.mobile ?? "");
  if (!/^\d{10}$/.test(mobile)) return fail(res, 400, "Enter a 10-digit mobile number.");
  const found = await getBudgetAllocationContextService(mobile);
  if (!found) return fail(res, 404, "No customer found with this mobile number.");
  res.json({
    user: found.user,
    payments: found.payments.map((p) => ({
      id: p.id,
      amount: Number(p.amount),
      status: String(p.status || "unknown").toLowerCase(),
      plan: [p.plan_key, p.package_key].filter(Boolean).join(", "),
    })),
    campaigns: found.campaigns.map((c) => ({
      id: c.meta_campaign_id,
      name: c.campaign_name,
      status: c.status,
      page_id: c.page_id,
      page_name: c.page_name,
    })),
  });
}));

const isDate = (value) => {
  const date = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
};

/** Step 2: a daily budget for each platform, for the same days. */
router.post("/api/payments/:id/budget", handle(async (req, res) => {
  const payment = await getPayment(req.params.id);
  if (!payment) return fail(res, 404, "Payment not found.");

  const days = Number(req.body?.days);
  if (!Number.isInteger(days) || days < 1 || days > 365) return fail(res, 400, "Enter 1 to 365 days.");
  const startDate = req.body?.start_date;
  if (!isDate(startDate)) return fail(res, 400, "Choose a start date.");
  const names = ["facebook", "instagram", "whatsapp", "google"];
  const platforms = names
    .map((id) => ({
      id,
      budget: Math.round((Number(req.body?.daily?.[id]) || 0) * days * 100) / 100,
      enabled: true,
      duration: days,
      start_date: startDate,
    }))
    .filter((p) => p.budget !== 0);
  const total = Math.round(platforms.reduce((sum, p) => sum + p.budget, 0) * 100) / 100;
  const adBudget = Number(payment.amount) - payment.design_charge;
  if (platforms.some((p) => !(p.budget > 0)) || !(total > 0 && total <= adBudget)) {
    return fail(res, 400, `Enter a budget above ₹0 and up to ₹${adBudget} in total.`);
  }
  const campaign = req.body?.campaign;
  if (!payment.campaigns.some((c) => c.id === campaign)) {
    return fail(res, 400, "Choose one of this customer's campaigns.");
  }
  await createBudgetAllocationService({
    payment_id: payment.id,
    user_id: payment.user_id,
    platforms,
    meta_campaign_id: campaign,
    replace: true,
  });
  res.status(201).json(await getPayment(payment.id));
}));

router.post("/api/designs/:id/done", handle(async (req, res) => {
  const saved = await setDesignDone(req.params.id, req.body?.done === true);
  return saved ? res.json({ success: true }) : fail(res, 404, "Design not found.");
}));

router.get("/api/files/:id", handle(async (req, res) => {
  const file = await getDesignFile(req.params.id);
  if (!file) return fail(res, 404, "Image not found.");
  res.set("Cache-Control", "private, max-age=3600").type(file.mime).send(file.data);
}));

router.get("/", (req, res) => sendPage(res, "index.html"));
router.use(express.static(publicFolder, { index: false, redirect: false }));

export default router;
