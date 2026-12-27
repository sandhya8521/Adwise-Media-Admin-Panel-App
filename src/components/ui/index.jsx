import { useEffect, useMemo, useRef, useState } from "react";
import { Search, X, ChevronLeft, ChevronRight, ArrowUp, ArrowDown, Inbox, AlertCircle } from "lucide-react";
import { setPreviewMode } from "../../data/previewMode";
import { formatValue } from "./format";

const PAGE_SIZE = 10;

const TONES = {
  success: "border-success-border bg-success-bg text-success",
  warning: "border-warning-border bg-warning-bg text-warning",
  danger: "border-danger-border bg-danger-bg text-danger",
  info: "border-tint-border bg-tint text-primary",
  neutral: "border-line bg-canvas text-ink-2",
};

const STATUS_TONE = {
  success: ["Active", "Running", "Paid", "Success", "Live", "Done", "Ready", "Connected", "Resolved", "Linked", "Credit"],
  warning: ["Paused", "Due", "Pending", "Warm", "Due today", "Medium", "On leave", "Needs review", "In review", "Review", "Degraded", "Open"],
  danger: ["Overdue", "Failed", "Hot", "Lost", "High", "Down", "Failing", "Cancelled", "Churned", "Disabled", "Not linked"],
  info: ["New", "Upcoming", "In progress", "In development", "Scheduled", "Unread"],
};

export const Badge = ({ value }) => {
  const tone = Object.keys(STATUS_TONE).find((key) => STATUS_TONE[key].includes(value)) || "neutral";
  return (
    <span className={`inline-flex whitespace-nowrap rounded-md border px-2 py-0.5 text-xs font-semibold ${TONES[tone]}`}>
      {value}
    </span>
  );
};

export const PageHeader = ({ title, description, isSample, children }) => (
  <div className="mb-5 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
    <div>
      <div className="flex flex-wrap items-center gap-2">
        <h1 className="text-2xl font-semibold tracking-tight text-ink">{title}</h1>
        {isSample && (
          <span className="rounded-md border border-warning-border bg-warning-bg px-2 py-0.5 text-xs font-semibold text-warning">
            Sample data
          </span>
        )}
      </div>
      {description && <p className="mt-1 text-sm text-muted">{description}</p>}
    </div>
    {children}
  </div>
);

export const StatTiles = ({ items, loading }) => (
  <div className="mb-4 grid grid-cols-2 gap-3 xl:grid-cols-4">
    {items.map((item) => (
      <div key={item.label} className="card p-4">
        <p className="eyebrow">{item.label}</p>
        {loading ? (
          <div className="mt-2 h-8 w-24 animate-pulse rounded bg-line" />
        ) : (
          <p className="mt-1 text-2xl font-semibold tabular-nums text-ink">{item.value}</p>
        )}
        {item.hint && !loading && <p className="mt-1 text-xs text-muted">{item.hint}</p>}
      </div>
    ))}
  </div>
);

export const Skeleton = ({ rows = 6 }) => (
  <div role="status" aria-label="Loading" className="animate-pulse space-y-3 p-4">
    {Array.from({ length: rows }, (_, i) => (
      <div key={i} className="h-8 rounded-lg bg-line" />
    ))}
  </div>
);

export const EmptyState = ({ title = "No data yet", text, error, onRetry, offerPreview }) => (
  <div className="px-4 py-14 text-center">
    <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-xl bg-tint text-primary">
      {error ? <AlertCircle size={20} /> : <Inbox size={20} />}
    </div>
    <p className="mt-3 text-sm font-semibold text-ink">{error ? "Could not load data" : title}</p>
    <p className="mx-auto mt-1 max-w-sm text-sm text-muted">{error || text}</p>
    <div className="mt-4 flex justify-center gap-2">
      {onRetry && (
        <button type="button" onClick={onRetry} className="btn btn-secondary h-9">Retry</button>
      )}
      {offerPreview && (
        <button type="button" onClick={() => setPreviewMode(true)} className="btn btn-primary h-9">Show sample data</button>
      )}
    </div>
  </div>
);

export const Drawer = ({ open, title, subtitle, onClose, children }) => {
  const closeRef = useRef(null);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  useEffect(() => {
    if (!open) return undefined;
    const opener = document.activeElement;
    const onKeyDown = (event) => event.key === "Escape" && onCloseRef.current();
    document.body.style.overflow = "hidden";
    window.addEventListener("keydown", onKeyDown);
    closeRef.current?.focus();
    return () => {
      document.body.style.overflow = "";
      window.removeEventListener("keydown", onKeyDown);
      opener?.focus?.();
    };
  }, [open]);

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-[60]">
      <div className="absolute inset-0 bg-ink/40" onClick={onClose} />
      <aside role="dialog" aria-modal="true" aria-label={title} className="absolute bottom-0 right-0 top-0 flex w-full max-w-md flex-col bg-surface shadow-2xl">
        <div className="flex items-start justify-between gap-3 border-b border-line p-5">
          <div className="min-w-0">
            <h2 className="section-title break-words">{title}</h2>
            {subtitle && <p className="mt-0.5 text-sm text-muted">{subtitle}</p>}
          </div>
          <button ref={closeRef} type="button" aria-label="Close details" onClick={onClose} className="rounded-lg p-2 text-muted hover:bg-canvas">
            <X size={18} />
          </button>
        </div>
        <div className="flex-1 overflow-y-auto p-5">{children}</div>
      </aside>
    </div>
  );
};

const inferType = (key, value) => {
  if (["amount", "gst", "total", "value", "budget", "spend", "cpc", "cpl", "monthlyFee"].includes(key)) return "inr";
  if (key === "ctr") return "pct";
  if (typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value)) return "date";
  return undefined;
};

export const DetailList = ({ record, columns }) => {
  const known = new Map(columns.map((column) => [column.key, column]));
  const label = (key) => known.get(key)?.label || key.replace(/([A-Z])/g, " $1").replace(/^./, (c) => c.toUpperCase());

  return (
    <dl className="divide-y divide-line">
      {Object.entries(record).map(([key, value]) => (
        <div key={key} className="flex justify-between gap-4 py-2.5 text-sm">
          <dt className="text-muted">{label(key)}</dt>
          <dd className="break-words text-right font-medium tabular-nums text-ink">
            {known.get(key)?.type === "status" ? <Badge value={value} /> : formatValue(value, known.get(key)?.type || inferType(key, value))}
          </dd>
        </div>
      ))}
    </dl>
  );
};

/** Search, filters, sorting, pagination and a row drawer over an array of records. */
export const DataTable = ({ rows, columns, filters = [], loading, error, onRetry, preview }) => {
  const [query, setQuery] = useState("");
  const [selected, setSelected] = useState({});
  const [sort, setSort] = useState(null);
  const [page, setPage] = useState(1);
  const [active, setActive] = useState(null);

  const options = useMemo(
    () => Object.fromEntries(filters.map((key) => [key, [...new Set(rows.map((row) => row[key]))].sort()])),
    [rows, filters]
  );

  const visible = useMemo(() => {
    const term = query.trim().toLowerCase();
    const result = rows.filter(
      (row) =>
        (!term || Object.values(row).some((value) => String(value).toLowerCase().includes(term))) &&
        filters.every((key) => !selected[key] || String(row[key]) === selected[key])
    );
    if (sort) {
      result.sort((a, b) => {
        const [x, y] = [a[sort.key], b[sort.key]];
        const order = typeof x === "number" ? x - y : String(x).localeCompare(String(y));
        return sort.desc ? -order : order;
      });
    }
    return result;
  }, [rows, query, selected, sort, filters]);

  const pages = Math.max(1, Math.ceil(visible.length / PAGE_SIZE));
  const current = Math.min(page, pages);
  const shown = visible.slice((current - 1) * PAGE_SIZE, current * PAGE_SIZE);
  const filtering = query || Object.values(selected).some(Boolean);
  const label = (key) => columns.find((column) => column.key === key)?.label || key.replace(/([A-Z])/g, " $1").replace(/^./, (c) => c.toUpperCase());

  const clear = () => {
    setQuery("");
    setSelected({});
    setPage(1);
  };

  return (
    <div className="card overflow-hidden">
      <div className="flex flex-col gap-2 border-b border-line p-3 lg:flex-row lg:items-center">
        <div className="relative min-w-0 flex-1">
          <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-muted" />
          <input
            type="search"
            aria-label="Search records"
            placeholder="Search records..."
            value={query}
            onChange={(event) => {
              setQuery(event.target.value);
              setPage(1);
            }}
            className="field h-10 pl-9"
          />
        </div>
        <div className="flex flex-wrap gap-2">
          {filters.map((key) => (
            <select
              key={key}
              aria-label={`Filter by ${label(key)}`}
              value={selected[key] || ""}
              onChange={(event) => {
                setSelected((previous) => ({ ...previous, [key]: event.target.value }));
                setPage(1);
              }}
              className="field h-10 w-auto"
            >
              <option value="">All: {label(key)}</option>
              {options[key].map((value) => (
                <option key={value} value={String(value)}>{value}</option>
              ))}
            </select>
          ))}
          {filtering && (
            <button type="button" onClick={clear} className="btn btn-secondary h-10">Clear</button>
          )}
        </div>
      </div>

      {loading ? (
        <Skeleton />
      ) : rows.length === 0 ? (
        <EmptyState text="This view has no backend connection yet." error={error} onRetry={error ? onRetry : undefined} offerPreview={!preview} />
      ) : visible.length === 0 ? (
        <div className="px-4 py-14 text-center">
          <p className="text-sm font-semibold text-ink">No matching records</p>
          <button type="button" onClick={clear} className="mt-2 text-sm font-semibold text-primary">Clear search and filters</button>
        </div>
      ) : (
        <>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-canvas">
                <tr>
                  {columns.map((column) => {
                    const numeric = ["inr", "number", "pct"].includes(column.type);
                    const sorted = sort?.key === column.key;
                    return (
                      <th key={column.key} aria-sort={sorted ? (sort.desc ? "descending" : "ascending") : undefined} className={`px-2.5 py-2.5 align-bottom ${numeric ? "text-right" : ""}`}>
                        <button type="button" onClick={() => setSort({ key: column.key, desc: sorted && !sort.desc })} className="eyebrow inline-flex items-center gap-1">
                          {column.label}
                          {sorted && (sort.desc ? <ArrowDown size={12} /> : <ArrowUp size={12} />)}
                        </button>
                      </th>
                    );
                  })}
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {shown.map((row) => (
                  <tr key={row.id} onClick={() => setActive(row)} className="cursor-pointer hover:bg-tint">
                    {columns.map((column, index) => (
                      <td key={column.key} className={`px-2.5 py-3 ${["inr", "number", "pct"].includes(column.type) ? "whitespace-nowrap text-right tabular-nums" : ["date", "status"].includes(column.type) ? "whitespace-nowrap" : ""}`}>
                        {column.type === "status" ? (
                          <Badge value={row[column.key]} />
                        ) : index === 0 ? (
                          <button type="button" className="font-semibold text-ink hover:text-primary">{formatValue(row[column.key], column.type)}</button>
                        ) : (
                          formatValue(row[column.key], column.type)
                        )}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="flex items-center justify-between border-t border-line px-4 py-3 text-xs text-muted">
            <span className="tabular-nums">
              {(current - 1) * PAGE_SIZE + 1}–{Math.min(current * PAGE_SIZE, visible.length)} of {visible.length}
            </span>
            <div className="flex items-center gap-2">
              <button type="button" aria-label="Previous page" disabled={current <= 1} onClick={() => setPage(current - 1)} className="btn btn-secondary h-8 px-2"><ChevronLeft size={16} /></button>
              <span className="font-semibold tabular-nums text-ink-2">{current} / {pages}</span>
              <button type="button" aria-label="Next page" disabled={current >= pages} onClick={() => setPage(current + 1)} className="btn btn-secondary h-8 px-2"><ChevronRight size={16} /></button>
            </div>
          </div>
        </>
      )}

      <Drawer open={Boolean(active)} title={active ? String(active[columns[0].key]) : ""} subtitle={active && active.id !== active[columns[0].key] ? active.id : undefined} onClose={() => setActive(null)}>
        {active && <DetailList record={active} columns={columns} />}
      </Drawer>
    </div>
  );
};
