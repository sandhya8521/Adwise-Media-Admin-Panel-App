
import { memo, useMemo } from "react";
import {
  IndianRupee,
  CheckCircle2,
  AlertCircle,
  Power,
} from "lucide-react";

const formatCurrency = (value = 0, currency = "INR") => {
  const amount = Number(value);

  if (!Number.isFinite(amount)) return "—";

  try {
    return new Intl.NumberFormat("en-IN", {
      style: "currency",
      currency,
      maximumFractionDigits: 2,
    }).format(amount);
  } catch {
    return `₹${amount.toLocaleString("en-IN")}`;
  }
};

const PlatformBudgetAllocationCard = memo(
  ({
    platform = "",
    color = "#6366F1",
    enabled = false,
    budget = "",
    paidAmount = 0,
    campaignDuration = 0,
    dailyTotal = 0,
    campaignTotal = 0,
    remainingAmount = 0,
    currency = "INR",
    loading = false,
    error = "",
    onToggle,
    onBudgetChange,
  }) => {
    const safeBudget = Number(budget) || 0;
    const safePaid = Number(paidAmount) || 0;
    const safeDuration = Number(campaignDuration) || 0;

    const platformTotal = safeBudget * safeDuration;

    const progress = useMemo(() => {
      if (safePaid <= 0) return 0;

      return Math.min((platformTotal / safePaid) * 100, 100);
    }, [platformTotal, safePaid]);

    const disabled = !enabled || loading;
    const invalidBudget = enabled && safeBudget <= 0;

    return (
      <div
        className={`relative rounded-xl border bg-surface p-5 tabular-nums transition-colors ${
          enabled
            ? "border-primary ring-1 ring-primary/20"
            : "border-line hover:border-tint-border"
        }`}
      >
        {/* Header */}
        <div className="flex items-start justify-between gap-4">
          <div className="flex items-center gap-4">
            <div
              className="flex h-11 w-11 items-center justify-center rounded-lg text-ink"
              style={{ backgroundColor: `${color}1F`, boxShadow: `inset 0 0 0 1px ${color}` }}
            >
              <span className="text-base font-bold">
                {platform.charAt(0)}
              </span>
            </div>

            <div>
              <h3 className="text-base font-semibold text-ink">
                {platform}
              </h3>

              <p className="text-sm text-muted">
                Daily advertising budget
              </p>
            </div>
          </div>

          <button
            type="button"
            aria-label={`${enabled ? "Disable" : "Enable"} ${platform}`}
            aria-pressed={enabled}
            disabled={loading}
            onClick={() => onToggle?.(!enabled)}
            className={`flex h-9 items-center gap-2 rounded-lg border px-3 text-xs font-semibold transition-colors ${
              enabled
                ? "border-success-border bg-success-bg text-success"
                : "border-line bg-canvas text-ink-2"
            } disabled:cursor-not-allowed disabled:opacity-50`}
          >
            <Power size={14} />
            {enabled ? "Enabled" : "Disabled"}
          </button>
        </div>

        {/* Budget Input */}
        <div className="mt-5">
          <label className="field-label">
            Daily Budget
          </label>

          <div
            className={`flex h-12 items-center rounded-lg border px-3 transition-colors ${
              invalidBudget
                ? "border-danger bg-danger-bg"
                : enabled
                ? "border-field focus-within:border-primary focus-within:ring-3 focus-within:ring-primary/15"
                : "border-line bg-canvas"
            }`}
          >
            <IndianRupee size={18} className="text-muted" />

            <input
              type="number"
              min="0"
              step="0.01"
              inputMode="decimal"
              disabled={disabled}
              value={budget}
              onChange={(event) =>
                onBudgetChange?.(event.target.value)
              }
              placeholder="Enter daily budget"
              className="ml-3 w-full bg-transparent text-lg font-semibold text-ink outline-none placeholder:text-muted disabled:cursor-not-allowed"
            />
          </div>

          <p className="mt-2 text-xs text-muted">
            Amount allocated per day on {platform}
          </p>
        </div>

        {/* Calculation */}
        <div className="mt-4 grid grid-cols-2 gap-3">
          <div className="rounded-lg border border-line bg-canvas p-3">
            <p className="eyebrow">
              Daily Budget
            </p>

            <h4 className="mt-1 text-lg font-semibold text-ink">
              {formatCurrency(safeBudget, currency)}
            </h4>
          </div>

          <div className="rounded-lg border border-line bg-canvas p-3">
            <p className="eyebrow">
              Campaign Total
            </p>

            <h4 className="mt-1 text-lg font-semibold text-primary">
              {formatCurrency(platformTotal, currency)}
            </h4>
          </div>
        </div>

        {/* Progress */}
        <div className="mt-4">
          <div className="mb-2 flex items-center justify-between">
            <span className="text-sm font-semibold text-ink-2">
              Payment utilization
            </span>

            <span className="text-sm font-bold text-ink-2">
              {progress.toFixed(1)}%
            </span>
          </div>

          <div className="h-2 overflow-hidden rounded-full bg-line">
            <div
              className="h-full rounded-full transition-all duration-300"
              style={{
                width: `${progress}%`,
                backgroundColor: color,
              }}
            />
          </div>
        </div>

        {/* Platform status */}
        {enabled && safeBudget > 0 && safeDuration > 0 && (
          <div className="mt-4 flex items-start gap-3 rounded-lg border border-success-border bg-success-bg p-3">
            <CheckCircle2
              size={19}
              className="mt-0.5 shrink-0 text-success"
            />

            <div>
              <p className="font-semibold text-success">
                Platform allocation configured
              </p>

              <p className="mt-1 text-xs text-success">
                {formatCurrency(safeBudget, currency)} per day for{" "}
                {safeDuration} days ={" "}
                {formatCurrency(platformTotal, currency)}
              </p>
            </div>
          </div>
        )}

        {invalidBudget && (
          <div className="mt-4 flex items-start gap-2 rounded-lg border border-warning-border bg-warning-bg p-3 text-sm text-warning">
            <AlertCircle size={18} className="shrink-0" />
            Enter a daily budget greater than zero.
          </div>
        )}

        {!!error && (
          <div className="mt-4 rounded-lg border border-danger-border bg-danger-bg p-3 text-sm text-danger">
            {error}
          </div>
        )}

        {loading && (
          <div className="mt-5 h-2 animate-pulse rounded bg-line" />
        )}
      </div>
    );
  }
);

PlatformBudgetAllocationCard.displayName =
  "PlatformBudgetAllocationCard";

export default PlatformBudgetAllocationCard;
