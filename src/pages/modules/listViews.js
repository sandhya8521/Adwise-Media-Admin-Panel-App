/* One entry per table-style route. Columns: [key, label, type] */
import * as data from "../../data/mockData";
import { inr, num, pct, compactInr, total } from "../../components/ui/format";

const cols = (...list) => list.map(([key, label, type]) => ({ key, label, type }));
const count = (rows, key, value) => rows.filter((row) => row[key] === value).length;
const stat = (label, value, hint) => ({ label, value, hint });
const ratio = (part, whole) => pct(whole ? (part / whole) * 100 : 0);
const tally = (rows, key) => [...new Set(rows.map((row) => row[key]))].map((value) => ({ [key]: value, count: count(rows, key, value) }));
const countStats = (key, values) => (rows) => [stat("Total", num(rows.length)), ...values.map((value) => stat(value, num(count(rows, key, value))))];
const countChart = (title, key, name) => (rows) => ({ title, data: tally(rows, key), x: key, series: [{ key: "count", name }] });
const daysUntil = (value) => Math.ceil((new Date(`${value}T00:00:00`) - new Date().setHours(0, 0, 0, 0)) / 86400000);

/* ---------- CRM ---------- */
const leadColumns = cols(["name", "Lead"], ["phone", "Mobile"], ["service", "Service"], ["source", "Source"], ["value", "Value", "inr"], ["owner", "Owner"], ["stage", "Stage", "status"], ["created", "Created", "date"]);

const leadView = (title, description, stage) => ({
  title,
  description,
  data: stage ? data.leads.filter((lead) => lead.stage === stage) : data.leads,
  columns: leadColumns,
  filters: stage ? ["source", "service", "owner"] : ["stage", "source", "owner"],
  stats: (rows) => [
    stat("Leads", num(rows.length)),
    stat("Pipeline value", compactInr(total(rows, "value"))),
    stat("Average value", compactInr(rows.length ? Math.round(total(rows, "value") / rows.length) : 0)),
    stat("From Meta & Google", num(rows.filter((row) => row.source.endsWith("Ads")).length)),
  ],
});

/* ---------- Ads ---------- */
const campaignColumns = cols(["name", "Campaign"], ["platform", "Platform"], ["objective", "Objective"], ["status", "Status", "status"], ["budget", "Budget", "inr"], ["spend", "Spend", "inr"], ["leads", "Leads", "number"], ["cpl", "Cost / lead", "inr"]);

const adStats = (rows) => [
  stat("Spend", compactInr(total(rows, "spend")), `of ${compactInr(total(rows, "budget"))} budget`),
  stat("Leads", num(total(rows, "leads"))),
  stat("Cost per lead", inr(total(rows, "leads") ? total(rows, "spend") / total(rows, "leads") : 0)),
  stat("Click-through rate", ratio(total(rows, "clicks"), total(rows, "impressions"))),
];

const platformView = (platform, title, key) => ({
  title,
  description: `${platform} campaigns, spend and results.`,
  data: data.campaigns.filter((campaign) => campaign.platform === platform),
  columns: cols(["name", "Campaign"], ["status", "Status", "status"], ["spend", "Spend", "inr"], ["impressions", "Impressions", "number"], ["clicks", "Clicks", "number"], ["ctr", "CTR", "pct"], ["leads", "Leads", "number"], ["cpl", "Cost / lead", "inr"]),
  filters: ["status", "objective"],
  stats: adStats,
  trend: { spend: `${key}Spend`, leads: `${key}Leads` },
});

export const listViews = {
  "leads/new": leadView("New Leads", "Leads waiting for first contact.", "New"),
  "leads/hot": leadView("Hot Leads", "Ready to buy. Follow up today.", "Hot"),
  "leads/warm": leadView("Warm Leads", "Interested, still deciding.", "Warm"),
  "leads/cold": leadView("Cold Leads", "Low intent for now.", "Cold"),
  "leads/lost": {
    ...leadView("Lost Leads", "Closed without a sale.", "Lost"),
    columns: [...leadColumns.filter((c) => c.key !== "stage"), ...cols(["lostReason", "Reason"])],
    filters: ["lostReason", "source", "owner"],
  },
  followups: {
    title: "Follow Ups",
    description: "Scheduled calls, messages and meetings.",
    data: data.followUps,
    columns: cols(["lead", "Lead"], ["stage", "Stage", "status"], ["channel", "Channel"], ["due", "Due", "date"], ["time", "Time"], ["owner", "Owner"], ["status", "Status", "status"]),
    filters: ["status", "channel", "owner"],
    stats: (rows) => ["Overdue", "Due today", "Upcoming", "Done"].map((s) => stat(s, num(count(rows, "status", s)))),
  },

  customers: {
    title: "All Customers",
    description: "Every client the agency works with.",
    data: data.clients,
    columns: cols(["business", "Business"], ["name", "Contact"], ["city", "City"], ["plan", "Plan"], ["monthlyFee", "Monthly fee", "inr"], ["manager", "Manager"], ["status", "Status", "status"]),
    filters: ["status", "plan", "city"],
    stats: (rows) => [
      stat("Customers", num(rows.length)),
      stat("Active", num(count(rows, "status", "Active"))),
      stat("Monthly recurring", compactInr(total(rows.filter((r) => r.status === "Active"), "monthlyFee"))),
      stat("Paused or churned", num(rows.length - count(rows, "status", "Active"))),
    ],
  },
  "customer-accounts": {
    title: "Customer Accounts",
    description: "Login accounts for customers.",
    data: data.accounts,
    columns: cols(["business", "Business"], ["owner", "Owner"], ["email", "Email"], ["users", "Users", "number"], ["lastLogin", "Last login", "date"], ["status", "Status", "status"]),
    filters: ["status"],
  },
  "business-profiles": {
    title: "Business Profiles",
    description: "Business details and linked pages.",
    data: data.businessProfiles,
    columns: cols(["business", "Business"], ["industry", "Industry"], ["city", "City"], ["facebookPage", "Facebook page", "status"], ["googleBusiness", "Google profile", "status"], ["completeness", "Profile %", "number"]),
    filters: ["industry", "city"],
  },
  subscriptions: {
    title: "Subscriptions",
    description: "Plans and renewals.",
    data: data.subscriptions,
    columns: cols(["business", "Business"], ["plan", "Plan"], ["amount", "Amount", "inr"], ["cycle", "Cycle"], ["renews", "Renews", "date"], ["status", "Status", "status"]),
    filters: ["status", "plan"],
    stats: (rows) => [
      stat("Active", num(count(rows, "status", "Active"))),
      stat("Monthly recurring", compactInr(total(rows.filter((r) => r.status === "Active"), "amount"))),
      stat("Paused", num(count(rows, "status", "Paused"))),
      stat("Cancelled", num(count(rows, "status", "Cancelled"))),
    ],
  },

  payments: {
    title: "Payments",
    description: "Money received from customers.",
    data: data.payments,
    columns: cols(["id", "Payment"], ["business", "Business"], ["invoice", "Invoice"], ["method", "Method"], ["date", "Date", "date"], ["amount", "Amount", "inr"], ["status", "Status", "status"]),
    filters: ["status", "method"],
    stats: (rows) => [
      stat("Collected", compactInr(total(rows.filter((r) => r.status === "Success"), "amount"))),
      stat("Successful", num(count(rows, "status", "Success"))),
      stat("Pending", num(count(rows, "status", "Pending"))),
      stat("Failed", num(count(rows, "status", "Failed"))),
    ],
  },
  invoices: {
    title: "Invoices",
    description: "Invoices with 18% GST.",
    data: data.invoices,
    columns: cols(["id", "Invoice"], ["business", "Business"], ["issued", "Issued", "date"], ["dueDate", "Due date", "date"], ["amount", "Amount", "inr"], ["gst", "GST", "inr"], ["total", "Total", "inr"], ["status", "Status", "status"]),
    filters: ["status", "plan"],
    stats: (rows) => ["Paid", "Due", "Overdue"].map((s) => stat(s, compactInr(total(rows.filter((r) => r.status === s), "total")), `${count(rows, "status", s)} invoices`)).concat(stat("GST billed", compactInr(total(rows, "gst")))),
  },
  transactions: {
    title: "Transactions",
    description: "Ledger of receipts and ad spend.",
    data: data.transactions,
    columns: cols(["id", "Transaction"], ["date", "Date", "date"], ["description", "Description"], ["reference", "Reference"], ["type", "Type", "status"], ["amount", "Amount", "inr"]),
    filters: ["type"],
    stats: (rows) => {
      const credit = total(rows.filter((r) => r.type === "Credit"), "amount");
      const debit = total(rows.filter((r) => r.type === "Debit"), "amount");
      return [stat("Credits", compactInr(credit)), stat("Debits", compactInr(debit)), stat("Net", compactInr(credit - debit)), stat("Entries", num(rows.length))];
    },
  },

  campaigns: {
    title: "Campaign Manager",
    description: "All Meta and Google campaigns.",
    data: data.campaigns,
    columns: campaignColumns,
    filters: ["platform", "status", "objective"],
    stats: adStats,
  },
  "meta-ads": platformView("Meta", "Meta Ads", "meta"),
  "google-ads": platformView("Google", "Google Ads", "google"),

  websites: {
    title: "Websites",
    stats: (rows) => [
      stat("Websites", num(rows.length)),
      stat("Live", num(count(rows, "status", "Live"))),
      stat("Down", num(count(rows, "status", "Down"))),
      stat("SSL due in 30 days", num(rows.filter((r) => daysUntil(r.sslExpiry) <= 30).length), "includes expired"),
    ],
    chart: countChart("Websites by type", "type", "Websites"),
    description: "Client websites, hosting and SSL.",
    data: data.websites,
    columns: cols(["domain", "Domain"], ["business", "Business"], ["type", "Type"], ["hosting", "Hosting"], ["sslExpiry", "SSL expiry", "date"], ["status", "Status", "status"]),
    filters: ["status", "type", "hosting"],
  },
  "mobile-apps": {
    title: "Mobile Apps",
    stats: (rows) => [
      stat("Apps", num(rows.length)),
      stat("Live", num(count(rows, "status", "Live"))),
      stat("In review or development", num(rows.length - count(rows, "status", "Live"))),
      stat("Total installs", num(total(rows, "installs"))),
    ],
    chart: (rows) => ({ title: "Installs by app", data: rows, x: "app", series: [{ key: "installs", name: "Installs" }] }),
    description: "Client apps and releases.",
    data: data.mobileApps,
    columns: cols(["app", "App"], ["business", "Business"], ["platform", "Platform"], ["version", "Version"], ["installs", "Installs", "number"], ["status", "Status", "status"]),
    filters: ["status", "platform"],
  },
  employees: {
    title: "Employee Dashboard",
    chart: (rows) => ({ title: "Open tasks by person", data: rows, x: "name", series: [{ key: "openTasks", name: "Open tasks" }] }),
    description: "Team members and workload.",
    data: data.employees,
    columns: cols(["name", "Name"], ["role", "Role"], ["email", "Email"], ["joined", "Joined", "date"], ["openTasks", "Open tasks", "number"], ["status", "Status", "status"]),
    filters: ["role", "status"],
    stats: (rows) => [stat("Team", num(rows.length)), stat("Active", num(count(rows, "status", "Active"))), stat("On leave", num(count(rows, "status", "On leave"))), stat("Open tasks", num(total(rows, "openTasks")))],
  },
  tasks: {
    title: "Task Management",
    board: { column: "status", order: ["To do", "In progress", "Review", "Done"] },
    description: "Work assigned to the team.",
    data: data.tasks,
    columns: cols(["title", "Task"], ["client", "Client"], ["assignee", "Assignee"], ["priority", "Priority", "status"], ["due", "Due", "date"], ["status", "Status", "status"]),
    filters: ["status", "priority", "assignee"],
    stats: (rows) => ["To do", "In progress", "Review", "Done"].map((s) => stat(s, num(count(rows, "status", s)))),
  },
  performance: {
    title: "Performance",
    stats: (rows) => [
      stat("Tasks done", num(total(rows, "tasksDone"))),
      stat("Average on time", pct(rows.length ? total(rows, "onTime") / rows.length : 0)),
      stat("Leads closed", num(total(rows, "leadsClosed"))),
      stat("Average rating", rows.length ? (total(rows, "rating") / rows.length).toFixed(1) : "0.0", "out of 5"),
    ],
    chart: (rows) => ({ title: "Tasks done by person", data: rows, x: "name", series: [{ key: "tasksDone", name: "Tasks done" }] }),
    description: "Delivery and sales by team member.",
    data: data.performance,
    columns: cols(["name", "Name"], ["role", "Role"], ["tasksDone", "Tasks done", "number"], ["onTime", "On time %", "number"], ["leadsClosed", "Leads closed", "number"], ["rating", "Rating"]),
    filters: ["role"],
  },
  ai: {
    title: "AI Dashboard",
    chart: countChart("Runs by agent", "agent", "Runs"),
    description: "AI agent runs and failures.",
    data: data.aiLogs,
    columns: cols(["agent", "Agent"], ["target", "Client"], ["date", "Date", "date"], ["time", "Time"], ["tokens", "Tokens", "number"], ["duration", "Duration"], ["status", "Status", "status"]),
    filters: ["agent", "status"],
    stats: (rows) => [stat("Runs", num(rows.length)), stat("Success rate", ratio(count(rows, "status", "Success"), rows.length)), stat("Needs review", num(count(rows, "status", "Needs review"))), stat("Tokens used", num(total(rows, "tokens")))],
  },
  automation: {
    title: "Automation",
    stats: (rows) => [
      stat("Automations", num(rows.length)),
      stat("Active", num(count(rows, "status", "Active"))),
      stat("Paused or failing", num(rows.length - count(rows, "status", "Active"))),
      stat("Total runs", num(total(rows, "runs"))),
    ],
    chart: (rows) => ({ title: "Runs by automation", data: rows, x: "name", series: [{ key: "runs", name: "Runs" }] }),
    description: "Rules that run on a trigger.",
    data: data.automations,
    columns: cols(["name", "Automation"], ["trigger", "Trigger"], ["runs", "Runs", "number"], ["lastRun", "Last run", "date"], ["status", "Status", "status"]),
    filters: ["status"],
  },
  reports: {
    title: "Business Reports",
    stats: countStats("status", ["Ready", "Scheduled"]),
    description: "Generated and scheduled reports.",
    data: data.reports,
    columns: cols(["name", "Report"], ["period", "Period"], ["generated", "Generated", "date"], ["owner", "Owner"], ["status", "Status", "status"]),
    filters: ["status", "period"],
  },
  notifications: {
    title: "Notifications",
    stats: countStats("status", ["Unread", "Read"]),
    description: "Alerts across the panel.",
    data: data.notifications,
    columns: cols(["title", "Notification"], ["category", "Category"], ["date", "Date", "date"], ["time", "Time"], ["status", "Status", "status"]),
    filters: ["category", "status"],
  },
  support: {
    title: "Support Center",
    chart: countChart("Tickets by priority", "priority", "Tickets"),
    description: "Customer tickets.",
    data: data.tickets,
    columns: cols(["subject", "Subject"], ["business", "Business"], ["priority", "Priority", "status"], ["assignee", "Assignee"], ["opened", "Opened", "date"], ["status", "Status", "status"]),
    filters: ["status", "priority"],
    stats: (rows) => ["Open", "In progress", "Resolved"].map((s) => stat(s, num(count(rows, "status", s)))).concat(stat("High priority", num(count(rows, "priority", "High")))),
  },
  roles: {
    title: "Roles & Permissions",
    matrix: true,
    description: "Who can access what. Read only.",
    data: data.roles,
    columns: cols(["role", "Role"], ["access", "Access"], ["users", "Users", "number"], ["updated", "Updated", "date"], ["status", "Status", "status"]),
  },
  apis: {
    title: "API Management",
    stats: (rows) => [
      stat("Services", num(rows.length)),
      stat("Connected", num(count(rows, "status", "Connected"))),
      stat("Degraded", num(count(rows, "status", "Degraded"))),
      stat("Requests", num(total(rows, "requests"))),
    ],
    chart: (rows) => ({ title: "Error rate by service (%)", data: rows, x: "name", series: [{ key: "errorRate", name: "Error %" }] }),
    description: "Connected services and error rates. No keys are shown.",
    data: data.apiIntegrations,
    columns: cols(["name", "Service"], ["category", "Category"], ["requests", "Requests", "number"], ["errorRate", "Error %", "pct"], ["lastSync", "Last sync", "date"], ["status", "Status", "status"]),
    filters: ["category", "status"],
  },
  database: {
    title: "Database Logs",
    stats: countStats("action", ["INSERT", "UPDATE", "DELETE"]),
    chart: countChart("Entries by action", "action", "Entries"),
    description: "Audit trail of database changes.",
    data: data.auditLogs,
    columns: cols(["id", "Entry"], ["date", "Date", "date"], ["time", "Time"], ["actor", "Actor"], ["action", "Action"], ["table", "Table"], ["record", "Record"], ["status", "Status", "status"]),
    filters: ["action", "table", "status"],
  },
};
