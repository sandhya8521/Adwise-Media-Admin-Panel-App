/**
 * SAMPLE DATA FOR UI PREVIEW ONLY.
 * Every company, person, phone number and amount here is invented.
 * Nothing in this file is ever sent to the backend.
 */

// Small seeded generator so the preview looks the same on every reload.
let seed = 20261227;
const rand = () => ((seed = (seed * 48271) % 2147483647) / 2147483647);
const int = (min, max) => Math.floor(rand() * (max - min + 1)) + min;
const pick = (list) => list[int(0, list.length - 1)];
const sum = (rows, key) => rows.reduce((total, row) => total + (row[key] || 0), 0);
const many = (count, build) => Array.from({ length: count }, (_, i) => build(i));

const day = (offset) => {
  const d = new Date();
  d.setDate(d.getDate() + offset);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};
const ago = (max, min = 0) => day(-int(min, max));
const time = () => `${String(int(9, 19)).padStart(2, "0")}:${String(int(0, 59)).padStart(2, "0")}`;
const phone = (i) => `90000 ${String(10000 + i * 37).slice(-5)}`;
const mail = (name) => `${name.toLowerCase().replace(/[^a-z]+/g, ".").replace(/\.$/, "")}@example.com`;

const PEOPLE = ["Aarav Sharma", "Priya Nair", "Rohit Verma", "Sneha Iyer", "Imran Khan", "Kavita Joshi", "Manish Gupta", "Ananya Das", "Vikram Singh", "Neha Kulkarni", "Arjun Reddy", "Pooja Mehta", "Sandeep Yadav", "Ritu Agarwal", "Faizan Ali", "Meera Pillai"];
const BUSINESSES = [
  ["Shree Ganesh Sweets", "Food & Beverage", "Pune"],
  ["Urban Nest Interiors", "Home Services", "Bengaluru"],
  ["Sanjeevani Dental Care", "Healthcare", "Jaipur"],
  ["Royal Orchid Banquets", "Events", "Lucknow"],
  ["Bright Future Academy", "Education", "Patna"],
  ["Kanchan Jewellers", "Retail", "Indore"],
  ["FitZone Gym", "Fitness", "Hyderabad"],
  ["Coastal Stay Resort", "Hospitality", "Goa"],
  ["AutoCare Motors", "Automotive", "Nagpur"],
  ["Green Leaf Organics", "Retail", "Nashik"],
  ["Sai Properties", "Real Estate", "Thane"],
  ["Glow Beauty Studio", "Salon", "Surat"],
  ["TechSeva Computers", "IT Services", "Ranchi"],
  ["Annapurna Caterers", "Food & Beverage", "Bhopal"],
];
export const TEAM = ["Nisha Rao", "Karan Malhotra", "Divya Menon", "Amit Tiwari", "Shruti Sen", "Harsh Patel"];

const PLANS = { Starter: 4999, Growth: 14999, Scale: 29999 };

export const clients = BUSINESSES.map(([business, industry, city], i) => {
  const plan = pick(Object.keys(PLANS));
  return {
    id: `CUS-${1001 + i}`,
    name: PEOPLE[i],
    business,
    industry,
    city,
    phone: phone(i),
    email: mail(PEOPLE[i]),
    plan,
    monthlyFee: PLANS[plan],
    status: i % 7 === 5 ? "Paused" : i % 11 === 10 ? "Churned" : "Active",
    manager: pick(TEAM),
    since: ago(600, 40),
    website: `www.${business.toLowerCase().replace(/[^a-z]/g, "")}.example`,
  };
});

export const accounts = clients.map((c, i) => ({
  id: `ACC-${501 + i}`,
  business: c.business,
  owner: c.name,
  email: c.email,
  role: "Owner",
  users: int(1, 4),
  lastLogin: ago(20),
  status: c.status === "Churned" ? "Disabled" : "Active",
}));

export const businessProfiles = clients.map((c, i) => ({
  id: `BIZ-${801 + i}`,
  business: c.business,
  industry: c.industry,
  city: c.city,
  website: c.website,
  facebookPage: i % 6 === 4 ? "Not linked" : "Linked",
  googleBusiness: i % 4 === 2 ? "Not linked" : "Linked",
  completeness: int(55, 100),
}));

export const subscriptions = clients.map((c, i) => ({
  id: `SUB-${3001 + i}`,
  business: c.business,
  plan: c.plan,
  amount: c.monthlyFee,
  cycle: "Monthly",
  started: c.since,
  renews: day(int(-3, 30)),
  status: c.status === "Churned" ? "Cancelled" : c.status === "Paused" ? "Paused" : "Active",
}));

const STAGES = ["New", "Hot", "Warm", "Cold", "Lost"];
const SOURCES = ["Meta Ads", "Google Ads", "Website", "WhatsApp", "Referral"];
const SERVICES = ["Social media ads", "Google Search ads", "Landing page", "Website development", "Local SEO"];
export const leads = many(60, (i) => {
  const stage = STAGES[[0, 0, 1, 1, 2, 2, 2, 3, 3, 4][i % 10]];
  const name = `${pick(PEOPLE).split(" ")[0]} ${pick(PEOPLE).split(" ")[1]}`;
  return {
    id: `LD-${7001 + i}`,
    name,
    phone: phone(100 + i),
    email: mail(name),
    city: pick(BUSINESSES)[2],
    service: pick(SERVICES),
    source: pick(SOURCES),
    stage,
    value: int(8, 90) * 1000,
    owner: pick(TEAM),
    created: ago(stage === "New" ? 4 : 45),
    lostReason: stage === "Lost" ? pick(["Budget too low", "Chose another agency", "No response"]) : "",
    note: pick(["Asked for a proposal", "Wants a call after 5 PM", "Comparing two agencies", "Needs GST invoice details"]),
  };
});

export const followUps = leads
  .filter((lead) => lead.stage !== "Lost")
  .slice(0, 24)
  .map((lead, i) => {
    const offset = int(-4, 6);
    return {
      id: `FU-${901 + i}`,
      lead: lead.name,
      stage: lead.stage,
      channel: pick(["Call", "WhatsApp", "Email", "Meeting"]),
      due: day(offset),
      time: time(),
      owner: lead.owner,
      status: offset < 0 ? (i % 3 ? "Done" : "Overdue") : offset === 0 ? "Due today" : "Upcoming",
      note: lead.note,
    };
  });

const OBJECTIVES = ["Leads", "Traffic", "Messages", "Awareness"];
const OFFERS = ["Festive Offer", "New Year Sale", "Admissions Open", "Weekend Deals", "Grand Opening", "Free Consultation"];
export const campaigns = many(22, (i) => {
  const client = clients[i % clients.length];
  const platform = i % 3 === 2 ? "Google" : "Meta";
  const status = i % 8 === 6 ? "Paused" : i % 9 === 8 ? "Completed" : "Running";
  const budget = int(10, 80) * 1000;
  const spend = Math.round(budget * (status === "Completed" ? 0.98 : 0.25 + rand() * 0.6));
  const clicks = Math.round(spend / (platform === "Google" ? int(14, 28) : int(6, 16)));
  const impressions = clicks * int(35, 110);
  const conversions = Math.max(1, Math.round(clicks * (0.03 + rand() * 0.07)));
  return {
    id: `CMP-${2001 + i}`,
    name: `${client.business} - ${pick(OFFERS)}`,
    client: client.business,
    platform,
    objective: platform === "Google" ? pick(["Leads", "Traffic"]) : pick(OBJECTIVES),
    status,
    budget,
    spend,
    impressions,
    clicks,
    leads: conversions,
    ctr: (clicks / impressions) * 100,
    cpc: spend / clicks,
    cpl: spend / conversions,
    start: ago(60, 10),
    end: day(status === "Completed" ? -int(1, 8) : int(3, 40)),
  };
});

/** Last 30 days of ad spend and leads by platform. */
export const adDaily = many(30, (i) => {
  const metaSpend = int(14, 24) * 1000 + i * 180;
  const googleSpend = int(7, 14) * 1000 + i * 90;
  return {
    date: day(i - 29),
    metaSpend,
    googleSpend,
    metaLeads: Math.round(metaSpend / int(160, 230)),
    googleLeads: Math.round(googleSpend / int(230, 320)),
  };
});

const monthlyRecurring = sum(clients.filter((c) => c.status === "Active"), "monthlyFee");

export const revenueMonthly = many(12, (i) => {
  const d = new Date();
  d.setDate(1);
  d.setMonth(d.getMonth() - (11 - i));
  return {
    month: d.toLocaleDateString("en-IN", { month: "short", year: "2-digit" }),
    // Grows towards the current monthly recurring total of the sample clients.
    revenue: Math.round((monthlyRecurring * (0.55 + (0.45 * i) / 11)) / 1000) * 1000,
    newClients: int(1, 4),
  };
});

export const invoices = many(30, (i) => {
  const client = clients[i % clients.length];
  const amount = client.monthlyFee;
  const gst = Math.round(amount * 0.18);
  const issuedDaysAgo = i * 3 + 1;
  const status = issuedDaysAgo < 15 ? (i % 2 ? "Paid" : "Due") : i % 7 === 6 ? "Overdue" : "Paid";
  return {
    id: `INV-${String(2600 + 30 - i)}`,
    business: client.business,
    plan: client.plan,
    issued: day(-issuedDaysAgo),
    dueDate: day(-issuedDaysAgo + 14),
    amount,
    gst,
    total: amount + gst,
    status,
  };
});

export const payments = invoices
  .filter((inv) => inv.status === "Paid")
  .map((inv, i) => ({
    id: `PAY-${5001 + i}`,
    invoice: inv.id,
    business: inv.business,
    method: pick(["UPI", "Net banking", "Card", "Bank transfer"]),
    date: inv.issued,
    amount: inv.total,
    status: "Success",
  }))
  .concat(
    many(3, (i) => ({
      id: `PAY-${5901 + i}`,
      invoice: invoices.filter((x) => x.status !== "Paid")[i]?.id || "-",
      business: invoices.filter((x) => x.status !== "Paid")[i]?.business || clients[i].business,
      method: "UPI",
      date: ago(6),
      amount: invoices.filter((x) => x.status !== "Paid")[i]?.total || 4999,
      status: i ? "Failed" : "Pending",
    }))
  );

export const transactions = payments
  .filter((p) => p.status === "Success")
  .map((p, i) => ({
    id: `TXN-${90001 + i}`,
    date: p.date,
    type: "Credit",
    description: `Payment ${p.id} from ${p.business}`,
    reference: p.invoice,
    amount: p.amount,
  }))
  .concat(
    many(12, (i) => ({
      id: `TXN-${95001 + i}`,
      date: ago(60),
      type: "Debit",
      description: `${i % 3 === 2 ? "Google" : "Meta"} ad spend for ${clients[i].business}`,
      reference: campaigns[i].id,
      amount: int(3, 18) * 1000,
    }))
  )
  .sort((a, b) => b.date.localeCompare(a.date));

/** Campaign Records preview rows, in the same shape that page builds from the API. */
export const allocationRecords = campaigns.slice(0, 9).map((c, i) => {
  const totalDays = [10, 15, 30][i % 3];
  const elapsedDays = c.status === "Completed" ? totalDays : int(1, totalDays - 1);
  const platforms = [
    { name: "Facebook", dailyBudget: int(3, 9) * 100 },
    { name: i % 2 ? "Instagram" : "WhatsApp", dailyBudget: int(2, 6) * 100 },
  ];
  const totalAllocated = sum(platforms, "dailyBudget") * totalDays;
  const amountUsed = sum(platforms, "dailyBudget") * elapsedDays;
  return {
    id: `SAMPLE-${101 + i}`,
    isSample: true,
    customer: { id: clients[i].id, name: clients[i].name, phone: clients[i].phone.replace(/\s/g, "") },
    campaign: { id: c.id, name: c.name, metaCampaignId: `SAMPLE-META-${i + 1}` },
    platforms,
    startDate: day(-elapsedDays),
    endDate: day(totalDays - elapsedDays - 1),
    totalAllocated,
    amountUsed,
    remainingAmount: totalAllocated - amountUsed,
    totalDays,
    elapsedDays,
    status: c.status.toLowerCase(),
    currency: "INR",
    createdAt: day(-elapsedDays),
    pauseResumeHistory: c.status === "Paused" ? [{ event: "paused", performed_by: "Admin", timestamp: `${day(-1)}T11:20:00` }] : [],
  };
});

export const websites = clients.slice(0, 10).map((c, i) => ({
  id: `WEB-${401 + i}`,
  business: c.business,
  domain: c.website,
  type: pick(["Landing page", "Business site", "E-commerce", "Hotel website"]),
  hosting: pick(["Vercel", "Hostinger"]),
  sslExpiry: day(int(-2, 200)),
  status: i === 7 ? "In development" : i === 4 ? "Down" : "Live",
}));

export const mobileApps = clients.slice(0, 6).map((c, i) => ({
  id: `APP-${601 + i}`,
  business: c.business,
  app: `${c.business.split(" ")[0]} App`,
  platform: pick(["Android", "Android + iOS"]),
  version: `1.${int(0, 6)}.${int(0, 9)}`,
  installs: int(120, 4800),
  status: i === 2 ? "In review" : i === 5 ? "In development" : "Live",
}));

export const employees = TEAM.map((name, i) => ({
  id: `EMP-${11 + i}`,
  name,
  role: ["Account Manager", "Performance Marketer", "Designer", "Developer", "Content Writer", "Sales Executive"][i],
  email: mail(name),
  joined: ago(900, 90),
  openTasks: int(2, 9),
  status: i === 4 ? "On leave" : "Active",
}));

export const tasks = many(24, (i) => ({
  id: `TSK-${301 + i}`,
  title: pick(["Design festive creatives", "Review ad copy", "Send weekly report", "Fix lead form", "Set up conversion tracking", "Call for renewal"]),
  client: pick(clients).business,
  assignee: pick(TEAM),
  priority: pick(["High", "Medium", "Low"]),
  due: day(int(-3, 10)),
  status: pick(["To do", "In progress", "Review", "Done"]),
}));

export const performance = employees.map((e) => ({
  id: e.id,
  name: e.name,
  role: e.role,
  tasksDone: int(18, 60),
  onTime: int(72, 99),
  leadsClosed: int(0, 14),
  rating: (3.5 + rand() * 1.4).toFixed(1),
}));

export const aiLogs = many(28, (i) => ({
  id: `AI-${4001 + i}`,
  date: ago(10),
  time: time(),
  agent: pick(["Ad copy writer", "Lead scorer", "Report summariser", "Reply assistant"]),
  target: pick(clients).business,
  tokens: int(400, 5200),
  duration: `${(1 + rand() * 8).toFixed(1)}s`,
  status: i % 9 === 8 ? "Failed" : i % 7 === 6 ? "Needs review" : "Success",
}));

export const automations = [
  ["New Meta lead to WhatsApp welcome", "Lead created"],
  ["Follow-up reminder to owner", "Follow-up due"],
  ["Invoice reminder", "Invoice overdue"],
  ["Weekly client report", "Every Monday"],
  ["Low budget alert", "Balance below 20%"],
  ["Renewal nudge", "7 days before renewal"],
].map(([name, trigger], i) => ({
  id: `AUT-${71 + i}`,
  name,
  trigger,
  runs: int(20, 640),
  lastRun: ago(3),
  status: i === 3 ? "Paused" : i === 2 ? "Failing" : "Active",
}));

export const reports = ["Monthly revenue", "Ad spend by client", "Lead conversion", "GST summary", "Team productivity", "Client retention"].map((name, i) => ({
  id: `RPT-${21 + i}`,
  name,
  period: i % 2 ? "Last 30 days" : "Last month",
  generated: ago(12),
  owner: pick(TEAM),
  status: i === 5 ? "Scheduled" : "Ready",
}));

export const notifications = [
  ["Invoice overdue", "Billing"], ["New hot lead assigned", "CRM"], ["Campaign budget 80% used", "Campaigns"],
  ["SSL certificate expiring", "Websites"], ["Automation failed", "Automation"], ["Payment received", "Billing"],
  ["Follow-up due today", "CRM"], ["New client onboarded", "Customers"],
].map(([title, category], i) => ({
  id: `NTF-${i + 1}`,
  title,
  category,
  date: ago(i),
  time: time(),
  status: i < 3 ? "Unread" : "Read",
}));

export const tickets = many(14, (i) => ({
  id: `SUP-${1201 + i}`,
  subject: pick(["Ad not delivering", "Change phone number on website", "Invoice correction", "Lead form not working", "Report request"]),
  business: pick(clients).business,
  priority: pick(["High", "Medium", "Low"]),
  assignee: pick(TEAM),
  opened: ago(20),
  status: pick(["Open", "In progress", "Resolved"]),
}));

export const roles = [
  ["Super Admin", 1, "Everything"], ["Admin", 2, "All modules except API keys"], ["Account Manager", 3, "Clients, leads, campaigns"],
  ["Marketer", 4, "Campaigns and analytics"], ["Accounts", 1, "Billing and reports"], ["Support", 2, "Tickets and customers"],
].map(([role, users, access], i) => ({ id: `ROL-${i + 1}`, role, users, access, updated: ago(120, 5), status: "Active" }));

export const apiIntegrations = [
  ["Meta Marketing API", "Ads"], ["Google Ads API", "Ads"], ["WhatsApp Business API", "Messaging"],
  ["Payment gateway", "Billing"], ["Email service", "Messaging"], ["SMS service", "Messaging"],
].map(([name, category], i) => ({
  id: `API-${i + 1}`,
  name,
  category,
  requests: int(900, 24000),
  errorRate: Number((rand() * (i === 5 ? 9 : 1.2)).toFixed(2)),
  lastSync: ago(2),
  status: i === 5 ? "Degraded" : "Connected",
}));

export const auditLogs = many(40, (i) => ({
  id: `LOG-${88001 + i}`,
  date: ago(14),
  time: time(),
  actor: i % 6 === 5 ? "system" : pick(TEAM),
  action: pick(["INSERT", "UPDATE", "UPDATE", "DELETE", "LOGIN"]),
  table: pick(["users", "payments", "campaigns", "budget_allocations", "leads"]),
  record: `#${int(100, 999)}`,
  status: i % 13 === 12 ? "Failed" : "Success",
})).sort((a, b) => `${b.date}${b.time}`.localeCompare(`${a.date}${a.time}`));

export const liveActivity = many(30, (i) => {
  const client = pick(clients).business;
  const lead = pick(leads).name;
  const [type, text] = pick([
    ["Lead", `New lead ${lead} from ${pick(SOURCES)}`],
    ["Payment", `Payment received from ${client}`],
    ["Campaign", `Campaign updated for ${client}`],
    ["Follow-up", `Follow-up completed with ${lead}`],
    ["Support", `Ticket opened by ${client}`],
  ]);
  return { id: `EVT-${i + 1}`, type, text, actor: pick(TEAM), minutesAgo: i * 7 + int(1, 6) };
});

/** Sample role grid for display. It does not enforce anything. */
export const PERMISSION_ROLES = ["Super Admin", "Admin", "Account Manager", "Marketer", "Accounts", "Support"];
export const permissionMatrix = [
  ["Overview", [1, 1, 1, 1, 0, 0]],
  ["CRM & Leads", [1, 1, 1, 0, 0, 0]],
  ["Customers", [1, 1, 1, 0, 0, 1]],
  ["Budget & Billing", [1, 1, 0, 0, 1, 0]],
  ["Marketing", [1, 1, 1, 1, 0, 0]],
  ["Websites & Apps", [1, 1, 0, 0, 0, 0]],
  ["Employees", [1, 1, 0, 0, 0, 0]],
  ["AI & Automation", [1, 1, 0, 0, 0, 0]],
  ["Reports", [1, 1, 0, 0, 1, 0]],
  ["Support", [1, 1, 0, 0, 0, 1]],
  ["System settings", [1, 1, 0, 0, 0, 0]],
  ["API keys", [1, 0, 0, 0, 0, 0]],
];
