import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { UserPlus, IndianRupee, Megaphone, ClipboardCheck, LifeBuoy } from "lucide-react";
import * as data from "../../data/mockData";
import { usePreviewMode, useResource, setPreviewMode } from "../../data/previewMode";
import { PageHeader, StatTiles, Skeleton, EmptyState, Badge, Drawer, DetailList, DataTable } from "../../components/ui";
import { Chart, ChartCard } from "../../components/ui/charts";
import { inr, num, pct, compactInr, total, date } from "../../components/ui/format";

/* Stable "sample present" marker so dashboards follow the same preview rules as tables. */
const SAMPLE = [true];
const NO_FILTERS = [];

const Dashboard = ({ title, description, children }) => {
  const preview = usePreviewMode();
  const { rows, loading, isSample } = useResource(SAMPLE);

  return (
    <>
      <PageHeader title={title} description={description} isSample={isSample} />
      {loading ? (
        <div className="card"><Skeleton rows={8} /></div>
      ) : rows.length === 0 ? (
        <div className="card">
          <EmptyState text="This view has no backend connection yet." offerPreview={!preview} />
        </div>
      ) : (
        children
      )}
    </>
  );
};

const active = data.clients.filter((c) => c.status === "Active");
const running = data.campaigns.filter((c) => c.status === "Running");
const collected = total(data.payments.filter((p) => p.status === "Success"), "amount");
const overdue = data.invoices.filter((i) => i.status === "Overdue");
const stages = ["New", "Hot", "Warm", "Cold", "Lost"].map((stage) => ({
  stage,
  leads: data.leads.filter((l) => l.stage === stage).length,
  value: total(data.leads.filter((l) => l.stage === stage), "value"),
}));
const daily = data.adDaily.map((d) => ({ ...d, day: date(d.date).slice(0, 6) }));

const Panel = ({ title, to, children }) => (
  <div className="card min-w-0 p-4">
    <div className="mb-2 flex items-center justify-between">
      <h2 className="text-sm font-semibold text-ink">{title}</h2>
      <Link to={to} className="text-xs font-semibold text-primary">View all</Link>
    </div>
    <ul className="divide-y divide-line">{children}</ul>
  </div>
);

const Row = ({ main, sub, end }) => (
  <li className="flex items-center justify-between gap-3 py-2.5 text-sm">
    <div className="min-w-0">
      <p className="truncate font-medium text-ink">{main}</p>
      <p className="truncate text-xs text-muted">{sub}</p>
    </div>
    {end}
  </li>
);

export const MainDashboard = () => (
  <Dashboard title="Dashboard" description="Today's position across clients, leads and ads.">
    <StatTiles
      items={[
        { label: "Active clients", value: num(active.length) },
        { label: "Monthly recurring", value: compactInr(total(active, "monthlyFee")) },
        { label: "Running campaigns", value: num(running.length) },
        { label: "Hot leads", value: num(stages[1].leads), hint: `${compactInr(stages[1].value)} in pipeline` },
      ]}
    />
    <div className="mb-3 grid gap-3 lg:grid-cols-2">
      <ChartCard title="Ad spend" hint="Last 30 days">
        <Chart data={daily} x="day" format={compactInr} series={[{ key: "metaSpend", name: "Meta" }, { key: "googleSpend", name: "Google" }]} />
      </ChartCard>
      <ChartCard title="Leads by stage">
        <Chart type="bar" layout="vertical" data={stages} x="stage" series={[{ key: "leads", name: "Leads" }]} />
      </ChartCard>
    </div>
    <div className="grid gap-3 lg:grid-cols-2">
      <Panel title="Follow ups needing attention" to="/admin/followups">
        {data.followUps.filter((f) => ["Overdue", "Due today"].includes(f.status)).slice(0, 5).map((f) => (
          <Row key={f.id} main={f.lead} sub={`${f.channel} · ${f.owner}`} end={<Badge value={f.status} />} />
        ))}
      </Panel>
      <Panel title="Overdue invoices" to="/admin/invoices">
        {overdue.slice(0, 5).map((i) => (
          <Row key={i.id} main={i.business} sub={`${i.id} · due ${date(i.dueDate)}`} end={<span className="font-semibold tabular-nums">{inr(i.total)}</span>} />
        ))}
      </Panel>
    </div>
  </Dashboard>
);

const industries = Object.values(
  data.clients.reduce((map, c) => {
    map[c.industry] ||= { id: c.industry, industry: c.industry, clients: 0, monthly: 0 };
    map[c.industry].clients += 1;
    if (c.status === "Active") map[c.industry].monthly += c.monthlyFee;
    return map;
  }, {})
);
const industryColumns = [
  { key: "industry", label: "Industry" },
  { key: "clients", label: "Clients", type: "number" },
  { key: "monthly", label: "Monthly recurring", type: "inr" },
];

export const BusinessOverview = () => {
  const last = data.revenueMonthly.at(-1);
  const previous = data.revenueMonthly.at(-2);

  return (
    <Dashboard title="Business Overview" description="Revenue, growth and client mix.">
      <StatTiles
        items={[
          { label: "Revenue this month", value: compactInr(last.revenue), hint: `${pct(((last.revenue - previous.revenue) / previous.revenue) * 100)} vs last month` },
          { label: "Revenue, 12 months", value: compactInr(total(data.revenueMonthly, "revenue")) },
          { label: "Collected (listed invoices)", value: compactInr(collected) },
          { label: "New clients, 12 months", value: num(total(data.revenueMonthly, "newClients")) },
        ]}
      />
      <div className="mb-3 grid gap-3 lg:grid-cols-2">
        <ChartCard title="Monthly revenue">
          <Chart data={data.revenueMonthly} x="month" format={compactInr} series={[{ key: "revenue", name: "Revenue" }]} />
        </ChartCard>
        <ChartCard title="New clients per month">
          <Chart type="bar" data={data.revenueMonthly} x="month" series={[{ key: "newClients", name: "New clients" }]} />
        </ChartCard>
      </div>
      <DataTable rows={industries} columns={industryColumns} filters={NO_FILTERS} preview />
    </Dashboard>
  );
};

const ICONS = { Lead: UserPlus, Payment: IndianRupee, Campaign: Megaphone, "Follow-up": ClipboardCheck, Support: LifeBuoy };
const since = (minutes) => (minutes < 60 ? `${minutes} min ago` : `${Math.floor(minutes / 60)} h ago`);

export const LiveActivity = () => {
  const [type, setType] = useState("All");
  const [selected, setSelected] = useState(null);
  const events = data.liveActivity.filter((e) => type === "All" || e.type === type);

  return (
    <Dashboard title="Live Activity" description="Recent events. Sample feed, not a live connection.">
      <div className="mb-3 flex flex-wrap gap-2">
        {["All", ...Object.keys(ICONS)].map((name) => (
          <button key={name} type="button" aria-pressed={type === name} onClick={() => setType(name)} className={`btn h-9 px-3 ${type === name ? "btn-primary" : "btn-secondary"}`}>
            {name}
          </button>
        ))}
      </div>
      <ul className="card divide-y divide-line">
        {events.length === 0 && <li><EmptyState title="No events of this type" /></li>}
        {events.map((event) => {
          const Icon = ICONS[event.type];
          return (
            <li key={event.id}>
              <button type="button" onClick={() => setSelected(event)} className="flex w-full items-center gap-3 px-4 py-3 text-left hover:bg-tint">
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-tint text-primary"><Icon size={17} /></span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-medium text-ink">{event.text}</span>
                  <span className="block text-xs text-muted">{event.actor}</span>
                </span>
                <span className="shrink-0 text-xs tabular-nums text-muted">{since(event.minutesAgo)}</span>
              </button>
            </li>
          );
        })}
      </ul>
      <Drawer open={Boolean(selected)} title={selected?.type || ""} subtitle={selected?.id} onClose={() => setSelected(null)}>
        {selected && <DetailList record={selected} columns={[]} />}
      </Drawer>
    </Dashboard>
  );
};

const leadColumns = [
  { key: "name", label: "Lead" },
  { key: "service", label: "Service" },
  { key: "source", label: "Source" },
  { key: "value", label: "Value", type: "inr" },
  { key: "stage", label: "Stage", type: "status" },
  { key: "owner", label: "Owner" },
];
const leadFilters = ["stage", "source", "owner"];
const sources = [...new Set(data.leads.map((l) => l.source))].map((source) => ({
  source,
  leads: data.leads.filter((l) => l.source === source).length,
}));

export const LeadDashboard = () => (
  <Dashboard title="Lead Dashboard" description="Pipeline by stage and source.">
    <div className="mb-3 grid grid-cols-2 gap-3 md:grid-cols-5">
      {stages.map((s) => (
        <Link key={s.stage} to={`/admin/leads/${s.stage.toLowerCase()}`} className="card p-4 hover:border-primary">
          <Badge value={s.stage} />
          <p className="mt-2 text-2xl font-semibold tabular-nums">{num(s.leads)}</p>
          <p className="text-xs tabular-nums text-muted">{compactInr(s.value)}</p>
        </Link>
      ))}
    </div>
    <div className="mb-3">
      <ChartCard title="Leads by source">
        <Chart type="bar" layout="vertical" data={sources} x="source" series={[{ key: "leads", name: "Leads" }]} />
      </ChartCard>
    </div>
    <DataTable rows={data.leads} columns={leadColumns} filters={leadFilters} preview />
  </Dashboard>
);

const byClient = data.campaigns
  .map((c) => ({ id: c.id, name: c.name, platform: c.platform, spend: c.spend, leads: c.leads, ctr: c.ctr, cpc: c.cpc, cpl: c.cpl }))
  .sort((a, b) => a.cpl - b.cpl);
const analyticsColumns = [
  { key: "name", label: "Campaign" },
  { key: "platform", label: "Platform" },
  { key: "spend", label: "Spend", type: "inr" },
  { key: "leads", label: "Leads", type: "number" },
  { key: "ctr", label: "CTR", type: "pct" },
  { key: "cpc", label: "CPC", type: "inr" },
  { key: "cpl", label: "Cost / lead", type: "inr" },
];
const platformFilter = ["platform"];

export const CampaignAnalytics = () => {
  const [range, setRange] = useState(30);
  const slice = useMemo(() => daily.slice(-range), [range]);
  const spend = total(slice, "metaSpend") + total(slice, "googleSpend");
  const leads = total(slice, "metaLeads") + total(slice, "googleLeads");

  return (
    <Dashboard title="Campaign Analytics" description="Compare Meta and Google results.">
      <div className="mb-3 flex gap-2">
        {[7, 14, 30].map((days) => (
          <button key={days} type="button" aria-pressed={range === days} onClick={() => setRange(days)} className={`btn h-9 px-3 ${range === days ? "btn-primary" : "btn-secondary"}`}>
            Last {days} days
          </button>
        ))}
      </div>
      <StatTiles
        items={[
          { label: "Spend", value: compactInr(spend) },
          { label: "Leads", value: num(leads) },
          { label: "Cost per lead", value: inr(leads ? spend / leads : 0) },
          { label: "Meta share of spend", value: pct(spend ? (total(slice, "metaSpend") / spend) * 100 : 0) },
        ]}
      />
      <div className="mb-3 grid gap-3 lg:grid-cols-2">
        <ChartCard title="Spend by platform">
          <Chart data={slice} x="day" format={compactInr} series={[{ key: "metaSpend", name: "Meta" }, { key: "googleSpend", name: "Google" }]} />
        </ChartCard>
        <ChartCard title="Leads by platform">
          <Chart type="bar" data={slice} x="day" series={[{ key: "metaLeads", name: "Meta" }, { key: "googleLeads", name: "Google" }]} />
        </ChartCard>
      </div>
      <p className="mb-2 text-sm text-muted">Campaign totals to date, lowest cost per lead first. The date buttons do not filter this table.</p>
      <DataTable rows={byClient} columns={analyticsColumns} filters={platformFilter} preview />
    </Dashboard>
  );
};

export const SettingsPage = () => {
  const preview = usePreviewMode();

  return (
    <>
      <PageHeader title="Settings" description="Panel preferences." />
      <div className="grid max-w-3xl gap-3">
        <div className="card flex items-center justify-between gap-4 p-5">
          <div>
            <h2 className="text-sm font-semibold text-ink">Preview mode</h2>
            <p className="mt-1 text-sm text-muted">Show invented sample data where there is no real data. Saved in this browser only.</p>
          </div>
          <button type="button" role="switch" aria-checked={preview} aria-label="Preview mode" onClick={() => setPreviewMode(!preview)} className={`btn h-9 ${preview ? "btn-primary" : "btn-secondary"}`}>
            {preview ? "On" : "Off"}
          </button>
        </div>
        <div className="card p-5">
          <h2 className="text-sm font-semibold text-ink">Agency profile</h2>
          <p className="mt-1 text-sm text-muted">Read only until a settings API is connected.</p>
          <div className="mt-3 grid gap-3 sm:grid-cols-2">
            {[["Agency name", "AdWise Media"], ["Currency", "INR (₹)"], ["Time zone", "Asia/Kolkata"], ["GST rate", "18%"]].map(([label, value]) => (
              <label key={label} className="block">
                <span className="field-label">{label}</span>
                <input readOnly value={value} className="field-readonly" />
              </label>
            ))}
          </div>
        </div>
      </div>
    </>
  );
};
