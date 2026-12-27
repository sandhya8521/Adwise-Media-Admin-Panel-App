const inrFormat = new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 0 });
const numberFormat = new Intl.NumberFormat("en-IN");

export const inr = (value) => inrFormat.format(Number(value) || 0);
export const num = (value) => numberFormat.format(Number(value) || 0);
export const pct = (value, digits = 1) => `${(Number(value) || 0).toFixed(digits)}%`;
export const compactInr = (value) =>
  value >= 100000 ? `₹${(value / 100000).toFixed(2)}L` : value >= 1000 ? `₹${(value / 1000).toFixed(0)}K` : `₹${value}`;
export const date = (value) =>
  value ? new Date(`${value}T00:00:00`).toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" }) : "—";
export const total = (rows, key) => rows.reduce((sum, row) => sum + (Number(row[key]) || 0), 0);

export const formatValue = (value, type) => {
  if (value === "" || value === undefined || value === null) return "—";
  if (type === "inr") return inr(value);
  if (type === "number") return num(value);
  if (type === "pct") return pct(value, 2);
  if (type === "date") return date(value);
  return value;
};
