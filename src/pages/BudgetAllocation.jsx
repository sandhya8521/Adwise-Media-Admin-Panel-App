import { useMemo, useRef, useState } from "react";
import PlatformBudgetAllocationCard from "../components/PlatformBudgetAllocationCard";

const API_BASE_URL = (
  import.meta.env.VITE_API_BASE_URL || "http://localhost:5000"
).replace(/\/+$/, "");

const CONTEXT_API = `${API_BASE_URL}/api/admin/budget-allocation/context`;

const PLATFORM_MASTER = [
  { id: "facebook", label: "Facebook", color: "#1877F2" },
  { id: "instagram", label: "Instagram", color: "#E1306C" },
  { id: "google", label: "Google", color: "#34A853" },
  { id: "whatsapp", label: "WhatsApp", color: "#22C55E" },
];

const getPaymentPlan = (payment) =>
  payment?.plan_key || payment?.package_key || "—";

const getPaymentStatus = (payment) =>
  String(payment?.status || "unknown").toLowerCase();

const isPaymentPaid = (payment) =>
  ["paid", "success", "successful", "completed"].includes(
    getPaymentStatus(payment)
  );

const formatCurrency = (amount, currency = "INR") => {
  const value = Number(amount);

  if (!Number.isFinite(value)) return "—";

  try {
    return new Intl.NumberFormat("en-IN", {
      style: "currency",
      currency: currency || "INR",
      maximumFractionDigits: 2,
    }).format(value);
  } catch {
    return `₹${value.toLocaleString("en-IN")}`;
  }
};

const getErrorMessage = (status, message) => {
  if (status === 401 || status === 403) {
    return "Your session is unauthorized or expired. Please login again.";
  }

  if (status === 404) {
    return message || "No customer found with this mobile number.";
  }

  if (status >= 500) {
    return "Server error. Please try again after some time.";
  }

  return message || "Unable to fetch customer details. Please try again.";
};

const BudgetAllocation = () => {
  const [step, setStep] = useState(1);

  // Step 1 states
  const [mobile, setMobile] = useState("");
  const [customerData, setCustomerData] = useState(null);
  const [payments, setPayments] = useState([]);
  const [campaigns, setCampaigns] = useState([]);

  const [selectedPayment, setSelectedPayment] = useState("");
  const [selectedCampaign, setSelectedCampaign] = useState("");

  const [loading, setLoading] = useState(false);
  const [searchCompleted, setSearchCompleted] = useState(false);
  const [error, setError] = useState("");
  const [validationMessage, setValidationMessage] = useState("");

  const requestController = useRef(null);

  // Selected records are always derived from the latest API data.
  const selectedPaymentData = useMemo(
    () => payments.find((payment) => String(payment.id) === selectedPayment) || null,
    [payments, selectedPayment]
  );

  const selectedCampaignData = useMemo(
    () =>
      campaigns.find(
        (campaign) =>
          String(campaign.meta_campaign_id) === selectedCampaign
      ) || null,
    [campaigns, selectedCampaign]
  );

  const paymentIsPaid = isPaymentPaid(selectedPaymentData);

  const canContinue =
    Boolean(customerData) &&
    Boolean(selectedPaymentData) &&
    paymentIsPaid &&
    Boolean(selectedCampaignData) &&
    !loading;

  // Keep the input restricted to Indian 10-digit mobile numbers.
  const handleMobileChange = (event) => {
    const digits = event.target.value.replace(/\D/g, "").slice(0, 10);

    setMobile(digits);

    // If the searched number changes, old customer data must not remain.
    if (customerData || searchCompleted || error) {
      resetSearchResults();
    }

    setValidationMessage("");
  };

  const resetSearchResults = () => {
    if (requestController.current) {
      requestController.current.abort();
      requestController.current = null;
    }

    setCustomerData(null);
    setPayments([]);
    setCampaigns([]);
    setSelectedPayment("");
    setSelectedCampaign("");
    setSearchCompleted(false);
    setError("");
    setValidationMessage("");
    setLoading(false);
  };

  const handleSearch = async (event) => {
    event?.preventDefault();

    if (loading) return;

    if (!/^[6-9]\d{9}$/.test(mobile)) {
      resetSearchResults();
      setValidationMessage(
        "Please enter a valid 10-digit Indian mobile number."
      );
      return;
    }

    resetSearchResults();
    setLoading(true);

    const controller = new AbortController();
    requestController.current = controller;

    try {
      const token = localStorage.getItem("token");

      const response = await fetch(
        `${CONTEXT_API}?mobile=${encodeURIComponent(mobile)}`,
        {
          method: "GET",
          headers: {
            Accept: "application/json",
            ...(token ? { Authorization: `Bearer ${token}` } : {}),
          },
          credentials: "include",
          signal: controller.signal,
        }
      );

      const responseData = await response.json().catch(() => ({}));

      if (!response.ok) {
        throw new Error(
          getErrorMessage(response.status, responseData?.message)
        );
      }

      if (!responseData?.success || !responseData?.data) {
        throw new Error(
          responseData?.message || "Invalid response received from server."
        );
      }

      const { user, payments: customerPayments, campaigns: customerCampaigns } =
        responseData.data;

      if (!user) {
        throw new Error("Customer details were not found.");
      }

      const safePayments = Array.isArray(customerPayments)
        ? customerPayments
        : [];

      const safeCampaigns = Array.isArray(customerCampaigns)
        ? customerCampaigns
        : [];

      setCustomerData(user);
      setPayments(safePayments);
      setCampaigns(safeCampaigns);
      setSearchCompleted(true);

      // Backend already returns payments in descending created_at order.
      // Do not sort them here because the backend order is authoritative.

    } catch (err) {
      if (err.name === "AbortError") return;

      setCustomerData(null);
      setPayments([]);
      setCampaigns([]);
      setSelectedPayment("");
      setSelectedCampaign("");
      setSearchCompleted(true);

      setError(
        err instanceof TypeError
          ? "Unable to connect to the server. Please check your internet connection or API server."
          : err.message || "Something went wrong. Please try again."
      );
    } finally {
      if (requestController.current === controller) {
        requestController.current = null;
        setLoading(false);
      }
    }
  };

  const handlePaymentChange = (event) => {
    setSelectedPayment(event.target.value);
    setValidationMessage("");
  };

  const handleCampaignChange = (event) => {
    setSelectedCampaign(event.target.value);
    setValidationMessage("");
  };

  const handleClear = () => {
    resetSearchResults();
    setMobile("");
  };

  const handleNext = () => {
    if (!customerData) {
      setValidationMessage("Please search and select a customer first.");
      return;
    }

    if (!selectedPaymentData) {
      setValidationMessage("Please select a payment before continuing.");
      return;
    }

    if (!paymentIsPaid) {
      setValidationMessage(
        "The selected payment is not marked as paid. Please select a paid payment."
      );
      return;
    }

    if (!selectedCampaignData) {
      setValidationMessage("Please select a campaign before continuing.");
      return;
    }

    setValidationMessage("");
    setStep(2);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const handleBackToStep1 = () => {
    setStep(1);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const selectedCurrency = selectedPaymentData?.currency || "INR";
  const paymentAmount = selectedPaymentData?.amount;

  const selectedCampaignStatus = selectedCampaignData?.status || "—";

  const campaignPlatform =
    selectedCampaignData?.platform ||
    selectedCampaignData?.platform_name ||
    "—";

  const campaignPageName =
    selectedCampaignData?.page_name ||
    selectedCampaignData?.facebook_page_name ||
    "—";

  const campaignPageId =
    selectedCampaignData?.page_id ||
    selectedCampaignData?.facebook_page_id ||
    "—";

  const statusClass = (status) => {
    const normalized = String(status || "").toLowerCase();

    if (["paid", "success", "successful", "completed", "active"].includes(normalized)) {
      return "text-green-700 bg-green-50 border-green-200";
    }

    if (["pending", "processing", "in_progress"].includes(normalized)) {
      return "text-amber-700 bg-amber-50 border-amber-200";
    }

    return "text-slate-600 bg-slate-100 border-slate-200";
  };

  // Existing Step 2 state
 
  // ===================== STEP 2 STATE =====================

  const paidAmount = Number(selectedPaymentData?.amount || 0);
  const currency = selectedPaymentData?.currency || "INR";

  const [platforms, setPlatforms] = useState(() =>
    PLATFORM_MASTER.map((platform) => ({
      id: platform.id,
      name: platform.label,
      color: platform.color,
      enabled: false,
      budget: "",
    }))
  );

  // One common duration and start date for the entire campaign.
  const getLocalDate = () => {
    const date = new Date();
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, "0");
    const day = String(date.getDate()).padStart(2, "0");

    return `${year}-${month}-${day}`;
  };

  const [campaignStartDate, setCampaignStartDate] = useState(getLocalDate);
  const [campaignDuration, setCampaignDuration] = useState("10");

  const [allocationSaveState, setAllocationSaveState] = useState({
    loading: false,
    message: "",
    type: "",
  });

  const updatePlatform = (platformId, changes) => {
    setPlatforms((previous) =>
      previous.map((platform) =>
        platform.id === platformId
          ? { ...platform, ...changes }
          : platform
      )
    );

    setAllocationSaveState({
      loading: false,
      message: "",
      type: "",
    });
  };

  const enabledPlatforms = useMemo(
    () => platforms.filter((platform) => platform.enabled),
    [platforms]
  );

  const safeDuration = Number(campaignDuration);

  const dailyTotal = useMemo(
    () =>
      enabledPlatforms.reduce(
        (total, platform) => total + Math.max(0, Number(platform.budget) || 0),
        0
      ),
    [enabledPlatforms]
  );

  const totalAllocated = Number(
    (dailyTotal * (Number.isInteger(safeDuration) ? safeDuration : 0)).toFixed(2)
  );

  const remainingAmount = Number(
    (paidAmount - totalAllocated).toFixed(2)
  );

  const allocationExceeded = remainingAmount < -0.001;

  const campaignEndDate = useMemo(() => {
    if (!campaignStartDate || !Number.isInteger(safeDuration) || safeDuration < 1) {
      return "";
    }

    const date = new Date(`${campaignStartDate}T00:00:00`);
    date.setDate(date.getDate() + safeDuration - 1);

    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, "0");
    const day = String(date.getDate()).padStart(2, "0");

    return `${year}-${month}-${day}`;
  }, [campaignStartDate, safeDuration]);

  const allocationErrors = useMemo(() => {
    const errors = [];

    if (!selectedPaymentData || !paymentIsPaid) {
      errors.push("A valid paid payment is required.");
    }

    if (!selectedCampaignData) {
      errors.push("Please select a campaign in Step 1.");
    }

    if (enabledPlatforms.length === 0) {
      errors.push("Enable at least one advertising platform.");
    }

    if (!campaignStartDate) {
      errors.push("Please select a campaign start date.");
    }

    if (!Number.isInteger(safeDuration) || safeDuration < 1) {
      errors.push("Campaign duration must be at least 1 full day.");
    }

    enabledPlatforms.forEach((platform) => {
      const budget = Number(platform.budget);

      if (!Number.isFinite(budget) || budget <= 0) {
        errors.push(`${platform.name}: enter a daily budget greater than zero.`);
      }
    });

    if (paidAmount <= 0) {
      errors.push("Selected payment amount must be greater than zero.");
    }

    if (allocationExceeded) {
      errors.push("Total campaign allocation cannot exceed the paid amount.");
    }

    if (totalAllocated <= 0) {
      errors.push("Total campaign allocation must be greater than zero.");
    }

    return errors;
  }, [
    selectedPaymentData,
    paymentIsPaid,
    selectedCampaignData,
    enabledPlatforms,
    campaignStartDate,
    safeDuration,
    paidAmount,
    allocationExceeded,
    totalAllocated,
  ]);

  const allocationValid = allocationErrors.length === 0;

  const allocationPayload = useMemo(
    () => ({
      user_id: customerData?.id,
      payment_id: selectedPayment,
      meta_campaign_id: selectedCampaign,

      currency,

      start_date: campaignStartDate,
      end_date: campaignEndDate,
      total_days: safeDuration,

      daily_budget_total: Number(dailyTotal.toFixed(2)),
      total_allocated_amount: totalAllocated,
      remaining_amount: remainingAmount,

      allocation_status: "running",
      timezone: "Asia/Kolkata",

      allocation_config: {
        currency,

        platforms: Object.fromEntries(
          PLATFORM_MASTER.map((master) => {
            const platform = platforms.find(
              (item) => item.id === master.id
            );

            return [
              master.id,
              {
                enabled: Boolean(platform?.enabled),
                daily_budget: platform?.enabled
                  ? Number(platform.budget) || 0
                  : 0,
              },
            ];
          })
        ),
      },
    }),
    [
      customerData,
      selectedPayment,
      selectedCampaign,
      currency,
      campaignStartDate,
      campaignEndDate,
      safeDuration,
      dailyTotal,
      totalAllocated,
      remainingAmount,
      platforms,
    ]
  );

  const handlePrepareAllocation = async () => {
  setAllocationSaveState({
    loading: false,
    message: "",
    type: "",
  });

  if (!allocationValid) {
    setAllocationSaveState({
      loading: false,
      message: allocationErrors[0],
      type: "error",
    });
    return;
  }

  const token = localStorage.getItem("token");

  if (!token) {
    setAllocationSaveState({
      loading: false,
      message: "Authentication token not found. Please login again.",
      type: "error",
    });
    return;
  }

  try {
    setAllocationSaveState({
      loading: true,
      message: "Saving budget allocation...",
      type: "",
    });

    const response = await fetch(
      `${API_BASE_URL}/api/admin/budget-allocation`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        credentials: "include",
        body: JSON.stringify(allocationPayload),
      }
    );

    const result = await response.json().catch(() => ({}));

    if (!response.ok || result.success !== true) {
      throw new Error(
        result.message || "Failed to save budget allocation"
      );
    }

    setAllocationSaveState({
      loading: false,
      message: result.message || "Budget allocation saved successfully.",
      type: "success",
    });

    console.log("SAVED BUDGET ALLOCATION:", result.data);

  } catch (error) {
    console.error("BUDGET_ALLOCATION_SAVE_ERROR:", error);

    setAllocationSaveState({
      loading: false,
      message: error.message || "Unable to save budget allocation.",
      type: "error",
    });
  }
};

  return (
    <div className="mx-auto max-w-7xl tabular-nums">
      {/* PAGE HEADER */}
      <div className="mb-6 flex flex-col gap-4 rounded-xl border border-tint-border bg-tint p-5 md:flex-row md:items-center md:justify-between">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wide text-primary">
            Finance &amp; Budget Management
          </p>
          <h1 className="mt-1 text-2xl font-semibold tracking-tight text-ink">
            Budget Allocation Management
          </h1>
          <p className="mt-1 max-w-2xl text-sm text-ink-2">
            Manage customer advertising budgets with secure allocation,
            platform mapping, and real-time financial monitoring.
          </p>
        </div>

        <ol className="flex shrink-0 gap-2 text-sm font-medium">
          {["Selection", "Allocation"].map((label, index) => (
            <li
              key={label}
              aria-current={step === index + 1 ? "step" : undefined}
              className={`flex items-center gap-2 rounded-lg border px-3 py-2 ${
                step === index + 1
                  ? "border-primary bg-surface text-primary"
                  : "border-tint-border text-ink-2"
              }`}
            >
              <span className="tabular-nums">{index + 1}</span>
              {label}
            </li>
          ))}
        </ol>
      </div>

      {/* STEP 1 */}
      {step === 1 && (
        <>
          <div className="mb-5">
            <span className="text-xs font-semibold uppercase tracking-wide text-primary">
              STEP 1
            </span>

            <h2 className="section-title mt-1">
              Customer & Campaign Selection
            </h2>

            <p className="mt-1 text-sm text-muted">
              Search customer payment and map it with the correct Meta
              campaign before allocating advertising budget.
            </p>
          </div>

          <form onSubmit={handleSearch}>
            <div className="grid grid-cols-1 gap-4 xl:grid-cols-3">
              {/* CUSTOMER INFORMATION */}
              <div className="card space-y-5 p-5">
                <div>
                  <h3 className="section-title">
                    Customer Information
                  </h3>
                  <p className="mt-1 text-sm text-muted">
                    Search customer using registered mobile number.
                  </p>
                </div>

                <div>
                  <label className="field-label">
                    Customer Mobile Number
                  </label>

                  <div className="relative">
                    <input
                      type="tel"
                      inputMode="numeric"
                      autoComplete="tel"
                      maxLength={10}
                      placeholder="Search Mobile Number..."
                      value={mobile}
                      onChange={handleMobileChange}
                      disabled={loading}
                      className="field pl-11"
                    />

                    <svg
                      className="absolute left-4 top-3 h-5 w-5 text-muted"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2"
                      viewBox="0 0 24 24"
                    >
                      <path d="m21 21-5-5" />
                      <circle cx="10" cy="10" r="7" />
                    </svg>
                  </div>

                  <p className="mt-2 text-xs text-muted">
                    Enter the customer's registered 10-digit mobile number.
                  </p>
                </div>

                <div>
                  <label className="field-label">
                    Customer Name
                  </label>
                  <input
                    readOnly
                    value={customerData?.name || ""}
                    placeholder="Auto Filled"
                    className="field-readonly"
                  />
                </div>

                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className="mb-1.5 block text-xs font-medium text-muted">
                      User ID
                    </label>
                    <input
                      readOnly
                      value={customerData?.id || ""}
                      placeholder="Not Available"
                      className="field-readonly"
                    />
                  </div>

                  <div>
                    <label className="mb-1.5 block text-xs font-medium text-muted">
                      Customer Phone
                    </label>
                    <input
                      readOnly
                      value={customerData?.phone || ""}
                      placeholder="Not Available"
                      className="field-readonly"
                    />
                  </div>
                </div>
              </div>

              {/* PAYMENT INFORMATION */}
              <div className="card space-y-5 p-5">
                <div>
                  <h3 className="section-title">
                    Payment Information
                  </h3>
                  <p className="mt-1 text-sm text-muted">
                    Customer payments load automatically after search.
                  </p>
                </div>

                <div>
                  <label className="field-label">
                    Payment ID
                  </label>

                  <select
                    value={selectedPayment}
                    onChange={handlePaymentChange}
                    disabled={!customerData || loading || payments.length === 0}
                    className="field"
                  >
                    <option value="">
                      {!customerData
                        ? "Search Customer First"
                        : payments.length === 0
                        ? "No Payment Available"
                        : "Select Payment"}
                    </option>

                    {payments.map((payment) => (
                      <option key={payment.id} value={String(payment.id)}>
                        {payment.id} -{" "}
                        {formatCurrency(payment.amount, payment.currency)}
                        {" - "}
                        {String(payment.status || "Unknown").toUpperCase()}
                      </option>
                    ))}
                  </select>

                  {customerData && payments.length > 0 && (
                    <p className="mt-2 text-xs text-muted">
                      {payments.length} payment record(s) found. Latest
                      payments are displayed first.
                    </p>
                  )}
                </div>

                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className="field-label">
                      Paid Amount
                    </label>
                    <input
                      readOnly
                      value={
                        selectedPaymentData
                          ? formatCurrency(
                              selectedPaymentData.amount,
                              selectedCurrency
                            )
                          : ""
                      }
                      placeholder="Select Payment"
                      className="field-readonly"
                    />
                  </div>

                  <div>
                    <label className="field-label">
                      Status
                    </label>
                    <input
                      readOnly
                      value={
                        selectedPaymentData
                          ? String(selectedPaymentData.status || "Unknown").toUpperCase()
                          : ""
                      }
                      placeholder="Select Payment"
                      className={`h-11 w-full rounded-lg border px-3 text-sm font-semibold ${
                        selectedPaymentData
                          ? statusClass(selectedPaymentData.status)
                          : "border-line bg-canvas"
                      }`}
                    />
                  </div>
                </div>

                <div>
                  <label className="field-label">
                    Package Name
                  </label>
                  <input
                    readOnly
                    value={
                      selectedPaymentData
                        ? getPaymentPlan(selectedPaymentData)
                        : ""
                    }
                    placeholder="Select Payment"
                    className="field-readonly"
                  />
                </div>

                {selectedPaymentData && !paymentIsPaid && (
                  <div className="rounded-xl border border-warning-border bg-warning-bg px-4 py-3">
                    <p className="text-sm font-medium text-warning">
                      This payment is not marked as paid. Select a paid
                      payment to continue.
                    </p>
                  </div>
                )}
              </div>

              {/* CAMPAIGN INFORMATION */}
              <div className="card space-y-5 p-5">
                <div>
                  <h3 className="section-title">
                    Campaign Information
                  </h3>
                  <p className="mt-1 text-sm text-muted">
                    Select a campaign mapped with this customer.
                  </p>
                </div>

                <div>
                  <label className="field-label">
                    Campaign Name
                  </label>

                  <select
                    value={selectedCampaign}
                    onChange={handleCampaignChange}
                    disabled={!customerData || loading || campaigns.length === 0}
                    className="field"
                  >
                    <option value="">
                      {!customerData
                        ? "Search Customer First"
                        : campaigns.length === 0
                        ? "No Campaign Available"
                        : "Select Campaign"}
                    </option>

                    {campaigns.map((campaign) => (
                      <option
                        key={campaign.id || campaign.meta_campaign_id}
                        value={String(campaign.meta_campaign_id)}
                      >
                        {campaign.campaign_name || "Unnamed Campaign"}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="field-label">
                    Facebook Page Name
                  </label>
                  <input
                    readOnly
                    value={selectedCampaignData ? campaignPageName : ""}
                    placeholder="Select Campaign"
                    className="field-readonly"
                  />
                </div>

                <div>
                  <label className="field-label">
                    Facebook Page ID
                  </label>
                  <input
                    readOnly
                    value={selectedCampaignData ? campaignPageId : ""}
                    placeholder="Select Campaign"
                    className="field-readonly"
                  />
                </div>

                <div>
                  <label className="field-label">
                    Meta Campaign ID
                  </label>
                  <input
                    readOnly
                    value={
                      selectedCampaignData?.meta_campaign_id || ""
                    }
                    placeholder="Select Campaign"
                    className="field-readonly"
                  />
                </div>
              </div>
            </div>

            {/* ACTION BUTTONS */}
            <div className="mt-5 flex flex-wrap items-center justify-end gap-3">
              <button
                type="submit"
                disabled={loading || mobile.length !== 10}
                className="btn btn-primary"
              >
                {loading && (
                  <span className="h-4 w-4 animate-spin rounded-full border-2 border-white/40 border-t-white" />
                )}
                {loading ? "Searching..." : "Search Customer"}
              </button>

              <button
                type="button"
                onClick={handleClear}
                disabled={loading && !mobile}
                className="btn btn-secondary"
              >
                Clear
              </button>
            </div>
          </form>

          {/* SEARCH ERROR */}
          {error && (
            <div
              role="alert"
              className="mt-8 flex items-start justify-between gap-4 rounded-xl border border-danger-border bg-danger-bg px-6 py-4"
            >
              <div>
                <p className="font-semibold text-danger">
                  Customer Search Failed
                </p>
                <p className="mt-1 text-sm text-danger">{error}</p>
              </div>

              <button
                type="button"
                onClick={handleSearch}
                disabled={loading || mobile.length !== 10}
                className="shrink-0 rounded-lg border border-red-300 px-4 py-2 text-sm font-semibold text-danger hover:bg-red-100 disabled:opacity-50"
              >
                Retry
              </button>
            </div>
          )}

          {/* VALIDATION MESSAGE */}
          {validationMessage && (
            <div
              role="alert"
              className="mt-6 rounded-xl border border-warning-border bg-warning-bg px-5 py-4"
            >
              <p className="text-sm font-medium text-warning">
                {validationMessage}
              </p>
            </div>
          )}

          {/* CUSTOMER SEARCH SUCCESS */}
          {customerData && searchCompleted && !error && (
            <div
              role="status"
              className="mt-8 flex items-center justify-between rounded-xl border border-success-border bg-success-bg px-6 py-4"
            >
              <div>
                <p className="font-semibold text-success">
                  Customer Found Successfully
                </p>
                <p className="mt-1 text-xs text-success">
                  Customer details loaded. Select a payment and campaign
                  to continue.
                </p>
              </div>

              <div className="flex h-10 w-10 items-center justify-center rounded-full bg-success font-bold text-white">
                ✓
              </div>
            </div>
          )}

          {/* PAYMENT EMPTY STATE */}
          {customerData && payments.length === 0 && !loading && (
            <div className="mt-6 rounded-xl border border-dashed border-warning-border bg-warning-bg px-6 py-10 text-center">
              <h3 className="text-lg font-bold text-warning">
                No Payment Found
              </h3>
              <p className="mt-2 text-sm text-warning">
                No payment records are available for this customer.
              </p>
            </div>
          )}

          {/* CAMPAIGN EMPTY STATE */}
          {customerData && campaigns.length === 0 && !loading && (
            <div className="mt-6 rounded-xl border border-dashed border-warning-border bg-warning-bg px-6 py-10 text-center">
              <h3 className="text-lg font-bold text-warning">
                No Campaign Found
              </h3>
              <p className="mt-2 text-sm text-warning">
                No campaigns are mapped with this customer.
              </p>
            </div>
          )}

          {/* PAYMENT SUMMARY */}
          {selectedPaymentData && (
            <div className="mt-8">
              <h3 className="mb-5 section-title">
                Payment Summary
              </h3>

              <div className="grid gap-5 md:grid-cols-4">
                <div className="card p-4">
                  <p className="eyebrow">Amount</p>
                  <h4 className="mt-2 text-2xl font-bold text-ink">
                    {formatCurrency(
                      selectedPaymentData.amount,
                      selectedCurrency
                    )}
                  </h4>
                </div>

                <div className="card p-4">
                  <p className="eyebrow">Status</p>
                  <h4 className="mt-2 font-bold text-ink">
                    {String(selectedPaymentData.status || "Unknown").toUpperCase()}
                  </h4>
                </div>

                <div className="card p-4">
                  <p className="eyebrow">Package</p>
                  <h4 className="mt-2 font-bold text-ink">
                    {getPaymentPlan(selectedPaymentData)}
                  </h4>
                </div>

                <div className="card p-4">
                  <p className="eyebrow">Currency</p>
                  <h4 className="mt-2 font-bold text-ink">
                    {selectedCurrency}
                  </h4>
                </div>
              </div>
            </div>
          )}

          {/* CAMPAIGN SUMMARY */}
          {selectedCampaignData && (
            <div className="mt-10">
              <h3 className="mb-5 section-title">
                Campaign Summary
              </h3>

              <div className="grid gap-5 md:grid-cols-4">
                <div className="card p-4">
                  <p className="eyebrow">
                    Campaign
                  </p>
                  <h4 className="mt-2 font-bold text-ink">
                    {selectedCampaignData.campaign_name || "—"}
                  </h4>
                </div>

                <div className="card p-4">
                  <p className="eyebrow">
                    Facebook Page
                  </p>
                  <h4 className="mt-2 font-bold text-ink">
                    {campaignPageName}
                  </h4>
                </div>

                <div className="card p-4">
                  <p className="eyebrow">
                    Platform
                  </p>
                  <h4 className="mt-2 font-bold text-ink">
                    {campaignPlatform}
                  </h4>
                </div>

                <div className="card p-4">
                  <p className="eyebrow">
                    Campaign Status
                  </p>
                  <h4 className="mt-2 font-bold text-ink">
                    {String(selectedCampaignStatus).toUpperCase()}
                  </h4>
                </div>
              </div>
            </div>
          )}

          {/* INITIAL / NOT SEARCHED EMPTY STATE */}
          {!customerData && !loading && !error && !searchCompleted && (
            <div className="mt-6 rounded-xl border border-dashed border-tint-border bg-tint px-4 py-12 text-center">
              <h3 className="text-xl font-bold text-ink-2">
                Search Customer to Get Started
              </h3>
              <p className="mt-3 text-muted">
                Enter the registered mobile number to load customer
                payments and campaigns.
              </p>
            </div>
          )}

          {/* SEARCH LOADER */}
          {loading && (
            <div
              aria-live="polite"
              className="mt-8 animate-pulse space-y-5"
            >
              <div className="h-12 rounded-xl bg-slate-200" />
              <div className="grid gap-5 md:grid-cols-3">
                <div className="h-28 rounded-xl bg-slate-200" />
                <div className="h-28 rounded-xl bg-slate-200" />
                <div className="h-28 rounded-xl bg-slate-200" />
              </div>
              <p className="text-center text-sm font-medium text-muted">
                Searching customer and loading payment and campaign details...
              </p>
            </div>
          )}

          {/* STEP 1 VALIDATION */}
          {customerData && !loading && (
            <div className="card mt-4 px-5 py-4">
              {!selectedPaymentData || !selectedCampaignData ? (
                <p className="text-sm font-medium text-ink-2">
                  Please select a payment and campaign before continuing.
                </p>
              ) : !paymentIsPaid ? (
                <p className="text-sm font-medium text-warning">
                  Selected payment is not paid. Please choose a paid payment.
                </p>
              ) : (
                <p className="text-sm font-medium text-success">
                  Customer, payment and campaign selected successfully.
                  You can continue to budget allocation.
                </p>
              )}
            </div>
          )}

          {/* NEXT BUTTON */}
          <div className="mt-6 flex justify-end">
            <button
              type="button"
              onClick={handleNext}
              disabled={!canContinue}
              className="btn btn-primary"
            >
              Next →
            </button>
          </div>
        </>
      )}
{/* ============================= STEP 2 =============================== */}

{step === 2 && (
  <>
    {/* STEP 2 HEADER */}
    <div>
      <div className="mb-5">
        <span className="text-xs font-semibold uppercase tracking-wide text-primary">
          STEP 2
        </span>

        <h2 className="section-title mt-1">
          Platform Budget Allocation
        </h2>

        <p className="mt-1 text-sm text-muted">
          Configure daily budgets for each platform under one campaign.
        </p>
      </div>

      {/* SELECTED PAYMENT & CAMPAIGN */}
      <div className="mb-6 grid grid-cols-1 gap-4 lg:grid-cols-2">
        <div className="card p-4">
          <p className="eyebrow">
            Selected Customer
          </p>

          <h3 className="mt-2 font-bold text-ink">
            {customerData?.name || "—"}
          </h3>

          <p className="mt-1 text-sm text-muted">
            {customerData?.phone || "—"}
          </p>
        </div>

        <div className="card p-4">
          <p className="eyebrow">
            Selected Campaign
          </p>

          <h3 className="mt-2 font-bold text-ink">
            {selectedCampaignData?.campaign_name || "—"}
          </h3>

          <p className="mt-1 text-sm text-muted">
            Meta Campaign ID: {selectedCampaign || "—"}
          </p>
        </div>
      </div>

      {/* CAMPAIGN SCHEDULE */}
      <div className="card mb-6 p-5">
        <div className="mb-6">
          <h3 className="text-lg font-bold text-ink">
            Campaign Schedule
          </h3>

          <p className="mt-1 text-sm text-muted">
            One common duration applies to all enabled platforms.
          </p>
        </div>

        <div className="grid grid-cols-1 gap-5 md:grid-cols-3">
          <div>
            <label className="field-label">
              Campaign Start Date
            </label>

            <input
              type="date"
              min={getLocalDate()}
              value={campaignStartDate}
              onChange={(event) => {
                setCampaignStartDate(event.target.value);
                setAllocationSaveState({
                  loading: false,
                  message: "",
                  type: "",
                });
              }}
              className="field"
            />
          </div>

          <div>
            <label className="field-label">
              Campaign Duration
            </label>

            <input
              type="number"
              min="1"
              step="1"
              value={campaignDuration}
              onChange={(event) => {
                setCampaignDuration(event.target.value);
                setAllocationSaveState({
                  loading: false,
                  message: "",
                  type: "",
                });
              }}
              placeholder="Enter days"
              className="field"
            />
          </div>

          <div>
            <label className="field-label">
              Calculated End Date
            </label>

            <input
              readOnly
              value={campaignEndDate}
              placeholder="Automatically calculated"
              className="field-readonly"
            />
          </div>
        </div>

        <p className="mt-4 text-xs text-muted">
          Example: 10 days starting on 5 November means the campaign ends on 14 November.
        </p>
      </div>

      {/* PLATFORM CARDS */}
      <div className="mb-5">
        <h3 className="text-lg font-bold text-ink">
          Platform Configuration
        </h3>

        <p className="mt-1 text-sm text-muted">
          Enable the platforms you want to allocate budget to.
        </p>
      </div>

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
        {platforms.map((platform) => (
          <PlatformBudgetAllocationCard
            key={platform.id}
            platform={platform.name}
            color={platform.color}
            enabled={platform.enabled}
            budget={platform.budget}
            paidAmount={paidAmount}
            campaignDuration={safeDuration}
            dailyTotal={dailyTotal}
            campaignTotal={totalAllocated}
            remainingAmount={remainingAmount}
            currency={currency}
            loading={allocationSaveState.loading}
            error=""
            onToggle={(value) =>
              updatePlatform(platform.id, { enabled: value })
            }
            onBudgetChange={(value) =>
              updatePlatform(platform.id, { budget: value })
            }
          />
        ))}
      </div>
    </div>

    {/* ALLOCATION SUMMARY */}
    <div className="mt-8">
      <h3 className="mb-5 text-lg font-bold text-ink">
        Allocation Summary
      </h3>

      <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 xl:grid-cols-4">
        <div className="card p-4">
          <p className="eyebrow">
            Total Paid
          </p>

          <h3 className="mt-2 text-2xl font-bold text-ink">
            {formatCurrency(paidAmount, currency)}
          </h3>
        </div>

        <div className="card p-4">
          <p className="eyebrow">
            Daily Allocation
          </p>

          <h3 className="mt-2 text-2xl font-bold text-primary">
            {formatCurrency(dailyTotal, currency)}
          </h3>
        </div>

        <div className="card p-4">
          <p className="eyebrow">
            Total Campaign Allocation
          </p>

          <h3 className="mt-2 text-2xl font-bold text-primary">
            {formatCurrency(totalAllocated, currency)}
          </h3>
        </div>

        <div className="card p-4">
          <p className="eyebrow">
            Unallocated Balance
          </p>

          <h3
            className={`mt-2 text-2xl font-bold ${
              allocationExceeded ? "text-danger" : "text-success"
            }`}
          >
            {formatCurrency(remainingAmount, currency)}
          </h3>
        </div>
      </div>
    </div>

    {/* PROGRESS */}
    <div className="card mt-4 p-5">
      <div className="mb-3 flex items-center justify-between">
        <span className="text-sm font-semibold text-ink-2">
          Payment Allocation Progress
        </span>

        <span className="text-sm font-bold text-ink-2">
          {paidAmount > 0
            ? Math.min((totalAllocated / paidAmount) * 100, 100).toFixed(1)
            : "0.0"}%
        </span>
      </div>

      <div className="h-3 overflow-hidden rounded-full bg-slate-200">
        <div
          className={`h-full rounded-full transition-all duration-300 ${
            allocationExceeded
              ? "bg-red-500"
              : "bg-primary"
          }`}
          style={{
            width: `${
              paidAmount > 0
                ? Math.min((totalAllocated / paidAmount) * 100, 100)
                : 0
            }%`,
          }}
        />
      </div>
    </div>

    {/* VALIDATION */}
    {allocationErrors.length > 0 && (
      <div className="mt-6 rounded-2xl border border-warning-border bg-warning-bg p-5">
        <h4 className="font-bold text-warning">
          Complete the following before saving:
        </h4>

        <ul className="mt-3 list-disc space-y-1 pl-5 text-sm text-warning">
          {allocationErrors.map((message, index) => (
            <li key={index}>{message}</li>
          ))}
        </ul>
      </div>
    )}

    {allocationSaveState.message && (
      <div
        role="status"
        className={`mt-6 rounded-2xl border p-5 text-sm ${
          allocationSaveState.type === "success"
            ? "border-success-border bg-success-bg text-success"
            : "border-danger-border bg-danger-bg text-danger"
        }`}
      >
        {allocationSaveState.message}
      </div>
    )}

    {/* ACTION BUTTONS */}
    <div className="mt-6 flex flex-wrap justify-between gap-3">
      <button
        type="button"
        onClick={handleBackToStep1}
        className="btn btn-secondary"
      >
        ← Back to Step 1
      </button>

      <button
        type="button"
        disabled={!allocationValid || allocationSaveState.loading}
        onClick={handlePrepareAllocation}
        className={`btn text-white ${
          allocationValid
            ? "bg-primary hover:bg-primary-hover"
            : "cursor-not-allowed bg-slate-500"
        }`}
      >
        {allocationSaveState.loading
          ? "Processing..."
          : "Validate Allocation →"}
      </button>
    </div>
  </>
)}

       </div>
   
    )
}

export default BudgetAllocation