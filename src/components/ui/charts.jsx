import { ResponsiveContainer, AreaChart, Area, BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, Legend } from "recharts";

/* Two-series pair checked for colour-blind separation: blue, orange. */
export const SERIES = ["#1d4ed8", "#eb6834"];

const axis = { fontSize: 12, fill: "#64748b" };

export const ChartCard = ({ title, hint, children }) => (
  <div className="card min-w-0 p-4">
    <h2 className="text-sm font-semibold text-ink">{title}</h2>
    {hint && <p className="text-xs text-muted">{hint}</p>}
    <div className="mt-3 h-64">{children}</div>
  </div>
);

/** series: [{ key, name }]. One y axis only. Legend appears for two or more series. */
export const Chart = ({ type = "area", data, x, series, format, layout = "horizontal" }) => {
  const Root = type === "area" ? AreaChart : BarChart;
  const vertical = layout === "vertical";

  return (
    <ResponsiveContainer width="100%" height="100%">
      <Root data={data} layout={layout} margin={{ top: 4, right: 12, bottom: 0, left: 0 }}>
        <CartesianGrid stroke="#e2e8f0" vertical={vertical} horizontal={!vertical} />
        {vertical ? (
          <>
            <XAxis type="number" tick={axis} tickLine={false} axisLine={false} tickFormatter={format} />
            <YAxis type="category" dataKey={x} tick={axis} tickLine={false} axisLine={false} width={150} />
          </>
        ) : (
          <>
            <XAxis dataKey={x} tick={axis} tickLine={false} axisLine={{ stroke: "#e2e8f0" }} minTickGap={20} />
            <YAxis tick={axis} tickLine={false} axisLine={false} tickFormatter={format} width={56} />
          </>
        )}
        <Tooltip formatter={(value) => (format ? format(value) : value)} />
        {series.length > 1 && <Legend wrapperStyle={{ fontSize: 12 }} formatter={(value) => <span className="text-ink-2">{value}</span>} />}
        {series.map((item, index) =>
          type === "area" ? (
            <Area key={item.key} dataKey={item.key} name={item.name} stroke={SERIES[index]} strokeWidth={2} fill={SERIES[index]} fillOpacity={0.08} isAnimationActive={false} />
          ) : (
            <Bar key={item.key} dataKey={item.key} name={item.name} fill={SERIES[index]} radius={vertical ? [0, 4, 4, 0] : [4, 4, 0, 0]} maxBarSize={28} isAnimationActive={false} />
          )
        )}
      </Root>
    </ResponsiveContainer>
  );
};
