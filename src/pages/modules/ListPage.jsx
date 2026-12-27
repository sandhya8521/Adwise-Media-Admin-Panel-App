import { useState } from "react";
import { Check, Minus } from "lucide-react";
import { usePreviewMode, useResource } from "../../data/previewMode";
import { adDaily, PERMISSION_ROLES, permissionMatrix } from "../../data/mockData";
import TaskBoard from "./TaskBoard";
import { PageHeader, StatTiles, DataTable } from "../../components/ui";
import { Chart, ChartCard } from "../../components/ui/charts";
import { compactInr, date } from "../../components/ui/format";

const shortDate = (value) => date(value).slice(0, 6);

const ListPage = ({ view }) => {
  const [mode, setMode] = useState("table");
  const preview = usePreviewMode();
  const { rows, loading, isSample, error, retry } = useResource(view.data, view.load);
  // The daily trend is sample-only, so it follows the table's sample state.
  const trend = view.trend && isSample ? adDaily.map((d) => ({ ...d, day: shortDate(d.date) })) : null;

  const chart = view.chart && !loading && rows.length > 0 ? view.chart(rows) : null;

  return (
    <>
      <PageHeader title={view.title} description={view.description} isSample={isSample}>
        {view.board && (
          <div className="flex gap-2">
            {["table", "board"].map((name) => (
              <button key={name} type="button" aria-pressed={mode === name} onClick={() => setMode(name)} className={`btn h-9 px-3 capitalize ${mode === name ? "btn-primary" : "btn-secondary"}`}>
                {name}
              </button>
            ))}
          </div>
        )}
      </PageHeader>
      {view.stats && (rows.length > 0 || loading) && (
        <StatTiles loading={loading} items={loading ? view.stats([]) : view.stats(rows)} />
      )}
      {trend && !loading && (
        <div className="mb-4 grid gap-3 lg:grid-cols-2">
          <ChartCard title="Daily spend" hint="Last 30 days">
            <Chart data={trend} x="day" series={[{ key: view.trend.spend, name: "Spend" }]} format={compactInr} />
          </ChartCard>
          <ChartCard title="Daily leads" hint="Last 30 days">
            <Chart type="bar" data={trend} x="day" series={[{ key: view.trend.leads, name: "Leads" }]} />
          </ChartCard>
        </div>
      )}
      {chart && (
        <div className="mb-4">
          <ChartCard title={chart.title}>
            <Chart type="bar" layout="vertical" data={chart.data} x={chart.x} series={chart.series} />
          </ChartCard>
        </div>
      )}
      {mode === "board" && !loading && rows.length > 0 ? (
        <TaskBoard rows={rows} columns={view.columns} {...view.board} />
      ) : (
      <DataTable rows={rows} columns={view.columns} filters={view.filters} loading={loading} error={error} onRetry={retry} preview={preview} />
      )}
      {view.matrix && isSample && !loading && (
        <div className="card mt-4 overflow-x-auto">
          <div className="border-b border-line p-4">
            <h2 className="text-sm font-semibold text-ink">Permission grid</h2>
            <p className="text-xs text-muted">Sample only. It does not control who can access anything.</p>
          </div>
          <table className="w-full text-sm">
            <thead className="bg-canvas">
              <tr>
                <th className="eyebrow px-4 py-2.5 text-left">Module</th>
                {PERMISSION_ROLES.map((role) => (
                  <th key={role} className="eyebrow px-3 py-2.5 text-center">{role}</th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {permissionMatrix.map(([module, access]) => (
                <tr key={module}>
                  <th scope="row" className="whitespace-nowrap px-4 py-2.5 text-left font-medium text-ink">{module}</th>
                  {access.map((allowed, index) => (
                    <td key={PERMISSION_ROLES[index]} className="px-3 py-2.5 text-center">
                      {allowed ? (
                        <Check size={16} aria-label="Allowed" className="mx-auto text-success" />
                      ) : (
                        <Minus size={16} aria-label="Not allowed" className="mx-auto text-muted" />
                      )}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
};

export default ListPage;
