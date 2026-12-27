import React, { useMemo, useState, useEffect } from "react";
import {Search, Filter,Wallet,TrendingUp,Pause,Play,
  Eye,X,ChevronDown,ChevronLeft,ChevronRight,Megaphone,Camera, MessageCircle,Globe,
  MoreHorizontal,CircleDollarSign,Clock3,CheckCircle2,AlertCircle,Layers3,} from "lucide-react";
import { usePreviewMode } from "../data/previewMode";
import { allocationRecords } from "../data/mockData";
import { Skeleton, EmptyState } from "../components/ui";

const API_BASE_URL = (
  import.meta.env.VITE_API_BASE_URL || "http://localhost:5000"
).replace(/\/+$/, "");

const PLATFORM_CONFIG = {
  Facebook: {icon: Megaphone, color: "text-primary", bg: "bg-blue-50",},
  Instagram: {icon: Camera, color: "text-pink-600", bg: "bg-pink-50",},
  WhatsApp: {icon: MessageCircle, color: "text-green-600", bg: "bg-green-50",},
  Google: {icon: Globe, color: "text-amber-600", bg: "bg-amber-50",},
};

const formatCurrency = (amount = 0) => new Intl.NumberFormat("en-IN", {
    style: "currency", currency: "INR", maximumFractionDigits: 0,}).format(Number(amount) || 0);

const formatDate = (date) => {
  if (!date) return "—";
  return new Date(`${date}T00:00:00`).toLocaleDateString("en-IN", {
    day: "2-digit", month: "short", year: "numeric",});
};

const getDailyBudget = (platforms = []) =>
  platforms.reduce((total, platform) => total + Number(platform.dailyBudget || 0), 0);

const STATUS_CONFIG = {
  running: {label: "Running", className: "bg-emerald-50 text-emerald-700 border-emerald-100",
    dot: "bg-emerald-500",},
  paused: {label: "Paused", className: "bg-amber-50 text-amber-700 border-amber-100",
    dot: "bg-amber-500",},
  completed: {label: "Completed", className: "bg-slate-100 text-ink-2 border-line",
    dot: "bg-slate-400",},
};

/* ================== MAIN PAGE ================================ */

export default function CampaignRecords() {
  const [campaigns, setCampaigns] = useState([]);
  const [loading, setLoading] = useState(false);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [platformFilter, setPlatformFilter] = useState("all");
  const [selectedCampaign, setSelectedCampaign] = useState(null);
  const [currentPage, setCurrentPage] = useState(1);
  const [actionCampaign, setActionCampaign] = useState(null);

  const [loadError, setLoadError] = useState("");
  const preview = usePreviewMode();
  const isSample = campaigns.some((item) => item.isSample);

  const ITEMS_PER_PAGE = 6;

  /* --------- FETCH REAL CAMPAIGN RECORDS FROM BACKEND ----------- */

  const fetchCampaigns = async () => {
    setLoading(true);
    setLoadError("");
    try {
      const token = localStorage.getItem("token");
      const response = await fetch(`${API_BASE_URL}/api/admin/budget-allocation/records`, {
        headers: {
          Authorization: `Bearer ${token}`,
          Accept: "application/json"
        },
        credentials: "include"
      });

      const result = await response.json();
      if (!response.ok || !result.success) {
        throw new Error(result.message || "Failed to fetch campaigns");
      }

      // Map backend database structure to exact frontend schema format
      const formattedData = result.data.map((item) => {
        const configPlatforms = item.allocation_config?.platforms || {};
        const platformsArray = Object.keys(configPlatforms).map((key) => ({
          name: key === "whatsapp" ? "WhatsApp" : key.charAt(0).toUpperCase() + key.slice(1),
          dailyBudget: configPlatforms[key].daily_budget || 0
        })).filter(p => configPlatforms[p.name.toLowerCase()]?.enabled || p.dailyBudget > 0);

        return {
          id: item.id,
          customer: {
            id: item.user_id,
            name: item.customer_name || "Unknown Customer",
            phone: item.customer_phone ? item.customer_phone.replace("+91", "").replace(/\D/g, "") : ""
          },
          campaign: {
            id: item.campaign_id,
            name: item.campaign_name || "Custom Campaign",
            metaCampaignId: item.meta_campaign_id
          },
          platforms: platformsArray.length > 0 ? platformsArray : [{ name: "Facebook", dailyBudget: item.daily_budget_total || 0 }],
          startDate: item.start_date ? String(item.start_date).slice(0, 10) : "",
          endDate: item.end_date ? String(item.end_date).slice(0, 10) : "",
          totalAllocated: Number(item.total_allocated_amount || 0),
          amountUsed: Number(item.amount_allocated_to_date || 0),
          remainingAmount: Number(item.remaining_amount || 0),
          totalDays: item.total_days || 0,
          elapsedDays: item.days_elapsed || 0,
          status: item.allocation_status || "running",
          currency: item.allocation_config?.currency || "INR",
          createdAt: item.created_at,
          pauseResumeHistory: item.pause_resume_history || []
        };
      });

      // Real records always win; samples only fill an empty result in preview mode.
      setCampaigns(formattedData.length === 0 && preview ? allocationRecords : formattedData);
    } catch (err) {
      console.error("Error fetching campaigns:", err);
      if (preview) setCampaigns(allocationRecords);
      else {
        setCampaigns([]);
        setLoadError(err.message || "Failed to fetch campaigns");
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchCampaigns();
  }, [preview]);

  /* --------- OVERVIEW STATISTICS ----------- */

  const stats = useMemo(() => {
    return {
      total: campaigns.length,
      running: campaigns.filter((item) => item.status === "running").length,
      paused: campaigns.filter((item) => item.status === "paused").length,
      completed: campaigns.filter((item) => item.status === "completed").length,
      allocated: campaigns.reduce(
        (sum, item) => sum + Number(item.totalAllocated || 0),
        0
      ),
      remaining: campaigns.reduce(
        (sum, item) => sum + Number(item.remainingAmount || 0),
        0
      ),
    };
  }, [campaigns]);

  /* ------------------------- SEARCH + FILTER  ------------------------- */

  const filteredCampaigns = useMemo(() => {
    const query = search.trim().toLowerCase();
    return campaigns.filter((item) => {
      const matchesSearch = !query ||
        item.customer.name.toLowerCase().includes(query) ||
        item.customer.phone.includes(query) ||
        item.campaign.name.toLowerCase().includes(query) ||
        String(item.id).toLowerCase().includes(query);

      const matchesStatus = statusFilter === "all" || item.status === statusFilter;

      const matchesPlatform = platformFilter === "all" ||
        item.platforms.some(
          (platform) => platform.name.toLowerCase() === platformFilter.toLowerCase());

      return matchesSearch && matchesStatus && matchesPlatform;
    });
  }, [campaigns, search, statusFilter, platformFilter]);

  const totalPages = Math.max(1, Math.ceil(filteredCampaigns.length / ITEMS_PER_PAGE));

  const paginatedCampaigns = filteredCampaigns.slice(
    (currentPage - 1) * ITEMS_PER_PAGE, currentPage * ITEMS_PER_PAGE);

  /* ------------------------- PAUSE / RESUME API TRIGGER ------------------------- */

  const handleCampaignAction = (campaign) => {
    if (campaign.status === "completed") return;
    setActionCampaign(campaign);
  };

  const confirmCampaignAction = async () => {
    if (!actionCampaign) return;
    const isRunning = actionCampaign.status === "running";
    const endpoint = isRunning ? "pause" : "resume";

    // Sample rows change on screen only. They never reach the backend.
    if (actionCampaign.isSample) {
      setCampaigns((previous) =>
        previous.map((item) =>
          item.id === actionCampaign.id ? { ...item, status: isRunning ? "paused" : "running" } : item
        )
      );
      setActionCampaign(null);
      setSelectedCampaign(null);
      return;
    }

    try {
      const token = localStorage.getItem("token");
      const response = await fetch(`${API_BASE_URL}/api/admin/budget-allocation/${actionCampaign.id}/${endpoint}`, {
        method: "PATCH",
        headers: {
          Authorization: `Bearer ${token}`,
          Accept: "application/json"
        },
        credentials: "include"
      });

      const result = await response.json();
      if (!response.ok || !result.success) {
        throw new Error(result.message || "Failed to update campaign status");
      }

      await fetchCampaigns();
      setActionCampaign(null);
      setSelectedCampaign(null);
    } catch (err) {
      alert("Error: " + err.message);
    }
  };

  const handleSearchChange = (value) => {
    setSearch(value);
    setCurrentPage(1);
  };

  const handleStatusChange = (value) => {
    setStatusFilter(value);
    setCurrentPage(1);
  };

  const handlePlatformChange = (value) => {
    setPlatformFilter(value);
    setCurrentPage(1);
  };

  return (
    <div className="text-ink">      <div className="mx-auto max-w-[1600px] space-y-6">

        <div className="flex flex-col justify-between gap-4 md:flex-row md:items-center">
          <div>
            <div className="mb-2 flex items-center gap-2 text-sm text-muted">
              <span>Admin</span>
              <span>/</span>
              <span className="font-medium text-primary">
                Campaign Records
              </span>
            </div>
            <h1 className="text-2xl font-bold tracking-tight text-ink sm:text-3xl">
              Campaign Records
              {isSample && (
                <span className="ml-2 rounded-md border border-warning-border bg-warning-bg px-2 py-0.5 align-middle text-xs font-semibold text-warning">
                  Sample data
                </span>
              )}
            </h1>
            <p className="mt-1 text-sm text-muted">
              Monitor allocated campaign budgets, schedules and campaign status.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <div className="flex items-center gap-2 rounded-xl border border-line bg-white px-3 py-2.5 text-xs font-medium text-muted shadow-sm">
              <span className="h-2 w-2 rounded-full bg-emerald-500" />
              Admin Overview
            </div>
          </div>
        </div>

{/*============================ STATISTICS ========================================*/}

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-5">
          <StatCard title="Total Campaigns" value={stats.total} icon={Layers3}
            iconClass="bg-blue-50 text-primary" subtitle="All configured campaigns"/>

          <StatCard title="Running" value={stats.running} icon={TrendingUp}
            iconClass="bg-emerald-50 text-emerald-600" subtitle="Currently active"/>

          <StatCard title="Paused" value={stats.paused} icon={Pause}
            iconClass="bg-amber-50 text-amber-600" subtitle="Temporarily stopped"/>

          <StatCard title="Completed" value={stats.completed} icon={CheckCircle2}
            iconClass="bg-slate-100 text-ink-2" subtitle="Schedule completed"/>

          <StatCard title="Total Allocated" value={formatCurrency(stats.allocated)}
            icon={Wallet} iconClass="bg-tint text-primary"
            subtitle={`${formatCurrency(stats.remaining)} remaining`}
            compact
          />
        </div>

{/* =========================== RECORDS SECTION =======================*/}

        <div className="overflow-hidden rounded-xl border border-line bg-white shadow-[0_2px_12px_rgba(15,23,42,0.03)]">

  {/*==============================  TABLE HEADER =================================*/}

          <div className="flex flex-col justify-between gap-3 border-b border-line p-5 lg:flex-row lg:items-center">
            <div>
              <h2 className="text-lg font-bold text-ink">
                All Campaigns
              </h2>
              <p className="mt-1 text-sm text-muted">
                View and manage previously configured campaign allocations.
              </p>
            </div>
            <div className="rounded-lg bg-slate-50 px-3 py-2 text-xs font-medium text-muted">
              {filteredCampaigns.length} records found
            </div>
          </div>

  {/*============================== SEARCH + FILTERS ================================*/}

      <div className="flex flex-col gap-3 border-b border-line p-4 lg:flex-row lg:items-center">
      <div className="relative min-w-0 flex-1">
      <Search size={18} className="absolute left-3 top-1/2 -translate-y-1/2 text-muted"/>
      <input type="text" value={search} onChange={(e) => handleSearchChange(e.target.value)}
      placeholder="Search customer, phone, campaign or ID..."
       className="w-full rounded-xl border border-line bg-slate-50 py-2.5 pl-10 pr-4 text-sm outline-none transition focus:border-blue-400 focus:bg-white focus:ring-4 focus:ring-blue-50"
        />
        </div>

        <div className="flex flex-col gap-3 sm:flex-row">
        <div className="relative">
          <Filter size={15} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted"/>

        <select value={statusFilter} onChange={(e) => handleStatusChange(e.target.value)}
        className="w-full appearance-none rounded-xl border border-line bg-white py-2.5 pl-9 pr-9 text-sm font-medium outline-none focus:border-blue-400 sm:w-40">
        <option value="all">All Status</option>
        <option value="running">Running</option>
        <option value="paused">Paused</option>
        <option value="completed">Completed</option>
        </select>

        <ChevronDown size={15}
       className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-muted"/>
        </div>

        <div className="relative">
        <select value={platformFilter} onChange={(e) => handlePlatformChange(e.target.value)}
         className="w-full appearance-none rounded-xl border border-line bg-white px-3 py-2.5 pr-9 text-sm font-medium outline-none focus:border-blue-400 sm:w-40">
        <option value="all">All Platforms</option>
        <option value="Facebook">Facebook</option>
        <option value="Instagram">Instagram</option>
        <option value="WhatsApp">WhatsApp</option>
        <option value="Google">Google</option>
        </select>

        <ChevronDown size={15}
         className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-muted"/>
          </div>
         </div>
          </div>

{/*===================================== TABLE ==================================*/}

          <div className="overflow-x-auto">
          <table className="w-full min-w-[880px] border-collapse text-left">
          <thead>
          <tr className="bg-slate-50/80 text-[11px] font-semibold uppercase tracking-wider text-muted">
          <th className="px-2.5 py-4">Customer / Campaign</th>
          <th className="px-2.5 py-4">Platforms & Daily Budget</th>
          <th className="px-2.5 py-4">Campaign Duration</th>
          <th className="px-2.5 py-4">Total Allocated</th>
          <th className="px-2.5 py-4">Remaining</th>
          <th className="px-2.5 py-4">Status</th>
          <th className="px-2.5 py-4 text-right">Action</th>
          </tr>
          </thead>

            <tbody className="divide-y divide-line">
            {paginatedCampaigns.map((campaign) => (
            <CampaignTableRow key={campaign.id} campaign={campaign}
              onView={() => setSelectedCampaign(campaign)}
               onAction={() => handleCampaignAction(campaign)}/>
              ))}

              {loading && campaigns.length === 0 && (
                <tr><td colSpan={7}><Skeleton rows={4} /></td></tr>
              )}

              {!loading && loadError && (
                <tr><td colSpan={7}><EmptyState error={loadError} onRetry={fetchCampaigns} offerPreview /></td></tr>
              )}

              {!loading && !loadError && paginatedCampaigns.length === 0 && (
                <tr>
                <td colSpan={7} className="px-5 py-16 text-center">
                <div className="mx-auto flex max-w-sm flex-col items-center">
                <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-xl bg-slate-100 text-muted">
                <Search size={21} />
                </div>
               <p className="font-semibold text-ink"> No campaigns found </p>
                <p className="mt-1 text-sm text-muted"> Try changing your search or filter selection.</p>

                  <button onClick={() => {setSearch(""); setStatusFilter("all"); setPlatformFilter("all"); setCurrentPage(1);}}
                  className="mt-4 text-sm font-semibold text-primary hover:text-primary">
                          Clear all filters
                        </button>
                      </div>
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>

  {/*=============================== PAGINATION =====================================*/}

          <div className="flex flex-col justify-between gap-3 border-t border-line px-5 py-4 sm:flex-row sm:items-center">
            <p className="text-xs text-muted">
              Showing{" "}
              <span className="font-semibold text-ink-2">
                {filteredCampaigns.length === 0 ? 0 : (currentPage - 1) * ITEMS_PER_PAGE + 1}
                {" - "}
                {Math.min(currentPage * ITEMS_PER_PAGE, filteredCampaigns.length)}
              </span>{" "}
              of{" "}
              <span className="font-semibold text-ink-2">
                {filteredCampaigns.length}
              </span>{" "}
              campaigns
            </p>

            <div className="flex items-center gap-2">
              <button disabled={currentPage <= 1} onClick={() => setCurrentPage((page) => Math.max(1, page - 1))}
                className="flex h-9 w-9 items-center justify-center rounded-lg border border-line text-muted transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40"
              >
              <ChevronLeft size={17} />
              </button>

              <span className="min-w-16 text-center text-sm font-semibold text-ink-2"> {currentPage} / {totalPages} </span>
              <button disabled={currentPage >= totalPages} onClick={() => setCurrentPage((page) => Math.min(totalPages, page + 1))}
                className="flex h-9 w-9 items-center justify-center rounded-lg border border-line text-muted transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40"
              >
                <ChevronRight size={17} />
              </button>
            </div>
          </div>
        </div>

        {/*======================= INFORMATION NOTE ==================================*/}

        <div className="flex gap-3 rounded-xl border border-blue-100 bg-blue-50/60 p-4">
          <AlertCircle size={18} className="mt-0.5 shrink-0 text-primary"/>
          <div>
            <p className="text-sm font-semibold text-blue-900"> Budget allocation tracking</p>
            <p className="mt-1 text-xs leading-5 text-blue-800/80">
              Daily budgets shown here represent admin-configured campaign
              allocations. They are not actual platform-reported advertising
              spend.
            </p>
          </div>
        </div>
      </div>

      {/*================================ CAMPAIGN DETAILS MODAL ==========================================*/}

      {selectedCampaign && (
        <CampaignDetailsModal campaign={selectedCampaign} onClose={() => setSelectedCampaign(null)} onAction={() => handleCampaignAction(selectedCampaign)}/>
      )}

      {/*===================================== PAUSE / RESUME CONFIRMATION ================================*/}

      {actionCampaign && (
        <ConfirmationModal campaign={actionCampaign} onCancel={() => setActionCampaign(null)} onConfirm={confirmCampaignAction}/>
      )}
    </div>
  );
}

/* ================================== STAT CARD ========================================== */

function StatCard({title, value, icon: Icon, iconClass, subtitle, compact = false,}) {
  return (
    <div className="rounded-xl border border-line bg-white p-5 shadow-[0_2px_10px_rgba(15,23,42,0.025)] ">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-sm font-medium text-muted">{title}</p>
          <p
            className={`mt-3 truncate font-bold tracking-tight text-ink ${
              compact ? "text-xl" : "text-3xl"
            }`}
          >
            {value}
          </p>
          <p className="mt-2 text-xs text-muted">{subtitle}</p>
        </div>

        <div
          className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl ${iconClass}`}
        >
          <Icon size={20} />
        </div>
      </div>
    </div>
  );
}

/* =========================================================
   CAMPAIGN TABLE ROW
========================================================= */

function CampaignTableRow({ campaign, onView, onAction }) {
  const status = STATUS_CONFIG[campaign.status];
  const dailyBudget = getDailyBudget(campaign.platforms);

  return (
    <tr className="transition hover:bg-slate-50/70">
      <td className="px-2.5 py-4">
        <div className="min-w-[150px]">
          <p className="font-semibold text-ink">
            {campaign.customer.name}
          </p>
          <p className="mt-1 text-xs text-muted">
            +91 {campaign.customer.phone}
          </p>
          <p className="mt-2 max-w-[190px] truncate text-sm font-medium text-primary">
            {campaign.campaign.name}
          </p>
          <p className="mt-1 text-[10px] text-muted">
            ID: {campaign.id}
          </p>
        </div>
      </td>

      <td className="px-2.5 py-4">
        <div className="min-w-[150px] space-y-2">
          <div className="flex flex-wrap gap-1.5">
            {campaign.platforms.map((platform) => {
              const config = PLATFORM_CONFIG[platform.name];
              const Icon = config?.icon || Globe;

              return (
                <span
                  key={platform.name}
                  title={`${platform.name}: ${formatCurrency(
                    platform.dailyBudget
                  )}/day`}
                  className={`inline-flex items-center gap-1 rounded-md px-2 py-1 text-[10px] font-semibold ${config?.bg} ${config?.color}`}
                >
                  <Icon size={11} />
                  {platform.name}
                </span>
              );
            })}
          </div>

          <p className="text-xs text-muted">
            Daily total:{" "}
            <span className="font-bold text-ink">
              {formatCurrency(dailyBudget)}
            </span>
            <span className="text-muted"> / day</span>
          </p>
        </div>
      </td>

      <td className="px-2.5 py-4">
        <div className="min-w-[90px]">
          <p className="text-sm font-medium text-ink">
            {formatDate(campaign.startDate)}
          </p>
          <p className="my-1 text-[10px] text-muted">to</p>
          <p className="text-sm font-medium text-ink">
            {formatDate(campaign.endDate)}
          </p>
          <p className="mt-2 text-[10px] text-muted">
            {campaign.totalDays} scheduled days
          </p>
        </div>
      </td>

      <td className="px-2.5 py-4">
        <p className="whitespace-nowrap text-sm font-bold text-ink">
          {formatCurrency(campaign.totalAllocated)}
        </p>
      </td>

      <td className="px-2.5 py-4">
        <p className="whitespace-nowrap text-sm font-bold text-emerald-700">
          {formatCurrency(campaign.remainingAmount)}
        </p>
        <p className="mt-1 text-[10px] text-muted">
          of {formatCurrency(campaign.totalAllocated)}
        </p>
      </td>

      <td className="px-2.5 py-4">
        <StatusBadge status={campaign.status} />
      </td>

      <td className="px-2.5 py-4">
        <div className="flex items-center justify-end gap-2">
          <button
            onClick={onView}
            title="View campaign details"
            className="flex h-9 w-9 items-center justify-center rounded-lg border border-line text-muted transition hover:border-blue-200 hover:bg-blue-50 hover:text-primary"
          >
            <Eye size={16} />
          </button>

          {campaign.status !== "completed" && (
            <button
              onClick={onAction}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-2 text-xs font-semibold transition ${
                campaign.status === "running"
                  ? "border border-amber-200 bg-amber-50 text-amber-700 hover:bg-amber-100"
                  : "border border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100"
              }`}
            >
              {campaign.status === "running" ? (
                <>
                  <Pause size={13} />
                  Pause
                </>
              ) : (
                <>
                  <Play size={13} />
                  Resume
                </>
              )}
            </button>
          )}

          {campaign.status === "completed" && (
            <span className="px-2 text-xs text-muted">—</span>
          )}
        </div>
      </td>
    </tr>
  );
}

/* =========================================================
   STATUS BADGE
========================================================= */

function StatusBadge({ status }) {
  const config = STATUS_CONFIG[status] || STATUS_CONFIG.completed;

  return (
    <span
      className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border px-2.5 py-1.5 text-[11px] font-semibold ${config.className}`}
    >
      <span className={`h-1.5 w-1.5 rounded-full ${config.dot}`} />
      {config.label}
    </span>
  );
}

/* =========================================================
   CAMPAIGN DETAILS MODAL
========================================================= */

function CampaignDetailsModal({ campaign, onClose, onAction }) {
  const dailyBudget = getDailyBudget(campaign.platforms);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/40 p-4 backdrop-blur-sm"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-xl bg-white shadow-2xl">
        <div className="sticky top-0 z-10 flex items-start justify-between border-b border-line bg-white p-5">
          <div>
            <div className="mb-2 flex items-center gap-2">
              <span className="text-xs font-semibold uppercase tracking-wider text-primary">
                Campaign details
              </span>
              <StatusBadge status={campaign.status} />
            </div>

            <h2 className="text-lg font-bold text-ink">
              {campaign.campaign.name}
            </h2>
            <p className="mt-1 text-xs text-muted">
              Record ID: {campaign.id}
            </p>
          </div>

          <button
            onClick={onClose}
            className="flex h-9 w-9 items-center justify-center rounded-lg text-muted transition hover:bg-slate-100 hover:text-ink-2"
          >
            <X size={19} />
          </button>
        </div>

        <div className="space-y-6 p-5">
          {/* CUSTOMER */}

          <section>
            <h3 className="mb-3 text-sm font-bold text-ink">
              Customer information
            </h3>

            <div className="grid grid-cols-1 gap-3 rounded-xl border border-line bg-slate-50 p-4 sm:grid-cols-2">
              <InfoItem label="Customer name" value={campaign.customer.name} />
              <InfoItem
                label="Mobile number"
                value={`+91 ${campaign.customer.phone}`}
              />
              <InfoItem label="Customer ID" value={campaign.customer.id} />
              <InfoItem
                label="Campaign ID"
                value={campaign.campaign.id}
              />
            </div>
          </section>

          {/* BUDGET SUMMARY */}

          <section>
            <h3 className="mb-3 text-sm font-bold text-ink">
              Budget summary
            </h3>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <BudgetInfo
                label="Total allocated"
                value={formatCurrency(campaign.totalAllocated)}
                className="text-ink"
              />
              <BudgetInfo
                label="Amount used"
                value={formatCurrency(campaign.amountUsed)}
                className="text-primary"
              />
              <BudgetInfo
                label="Remaining amount"
                value={formatCurrency(campaign.remainingAmount)}
                className="text-emerald-700"
              />
            </div>
          </section>

          {/* PLATFORM BREAKDOWN */}

          <section>
            <div className="mb-3 flex items-center justify-between">
              <h3 className="text-sm font-bold text-ink">
                Platform-wise daily budget
              </h3>
              <span className="text-xs font-bold text-primary">
                {formatCurrency(dailyBudget)} / day
              </span>
            </div>

            <div className="space-y-2">
              {campaign.platforms.map((platform) => {
                const config = PLATFORM_CONFIG[platform.name];
                const Icon = config?.icon || Globe;

                return (
                  <div
                    key={platform.name}
                    className="flex items-center justify-between rounded-xl border border-line p-3"
                  >
                    <div className="flex items-center gap-3">
                      <div
                        className={`flex h-9 w-9 items-center justify-center rounded-lg ${config?.bg}`}
                      >
                        <Icon size={17} className={config?.color} />
                      </div>

                      <div>
                        <p className="text-sm font-semibold text-ink">
                          {platform.name}
                        </p>
                        <p className="text-[11px] text-muted">
                          Configured daily allocation
                        </p>
                      </div>
                    </div>

                    <p className="text-sm font-bold text-ink">
                      {formatCurrency(platform.dailyBudget)}
                      <span className="ml-1 text-[10px] font-normal text-muted">
                        / day
                      </span>
                    </p>
                  </div>
                );
              })}
            </div>
          </section>

          {/* SCHEDULE */}

          <section>
            <h3 className="mb-3 text-sm font-bold text-ink">
              Campaign schedule
            </h3>

            <div className="grid grid-cols-2 gap-3">
              <InfoItem
                label="Start date"
                value={formatDate(campaign.startDate)}
              />
              <InfoItem
                label="End date"
                value={formatDate(campaign.endDate)}
              />
              <InfoItem
                label="Total duration"
                value={`${campaign.totalDays} days`}
              />
              <InfoItem
                label="Elapsed days"
                value={`${campaign.elapsedDays} days`}
              />
            </div>
          </section>

          {/* ================= PAUSE / RESUME HISTORY TIMELINE ================= */}
          <section>
            <div className="mb-3 flex items-center justify-between">
              <h3 className="text-sm font-bold text-ink">
                Pause & Resume History
              </h3>
              <span className="text-[11px] font-medium text-muted">
                Latest updates on top
              </span>
            </div>

            <div className="max-h-52 overflow-y-auto space-y-2 rounded-xl border border-line bg-slate-50 p-4">
              {Array.isArray(campaign.pauseResumeHistory) && campaign.pauseResumeHistory.length > 0 ? (
                campaign.pauseResumeHistory.slice().reverse().map((log, index) => {
                  const isPaused = log.event === "paused";
                  return (
                    <div key={index} className="flex items-center justify-between rounded-lg border border-line/60 bg-white p-3 shadow-sm">
                      <div className="flex items-center gap-3">
                        <div className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${
                          isPaused ? "bg-amber-50 text-amber-600" : "bg-emerald-50 text-emerald-600"
                        }`}>
                          {isPaused ? <Pause size={14} /> : <Play size={14} />}
                        </div>
                        <div>
                          <div className="flex items-center gap-2">
                            <p className="text-xs font-bold uppercase tracking-wider text-ink">
                              {isPaused ? "Campaign Paused" : "Campaign Resumed"}
                            </p>
                            <span className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                              isPaused ? "bg-amber-100 text-amber-700" : "bg-emerald-100 text-emerald-700"
                            }`}>
                              {log.performed_by || "Admin"}
                            </span>
                          </div>
                          <p className="mt-0.5 text-[11px] text-muted">
                            {log.timestamp ? new Date(log.timestamp).toLocaleString("en-IN", {
                              day: "2-digit", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit"
                            }) : "—"}
                            {log.paused_seconds ? ` • Paused for ${Math.round(log.paused_seconds)}s` : ""}
                          </p>
                        </div>
                      </div>
                    </div>
                  );
                })
              ) : (
                <p className="py-4 text-center text-xs text-muted">
                  No pause or resume actions recorded yet.
                </p>
              )}
            </div>
          </section>

          <div className="flex flex-col justify-between gap-3 border-t border-line pt-4 sm:flex-row sm:items-center">
            <p className="max-w-sm text-xs leading-5 text-muted">
              Pausing or resuming will apply to the complete campaign, not an
              individual platform.
            </p>

            {campaign.status !== "completed" && (
              <button
                onClick={onAction}
                className={`inline-flex items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-sm font-semibold ${
                  campaign.status === "running"
                    ? "bg-amber-50 text-amber-700 hover:bg-amber-100"
                    : "bg-emerald-600 text-white hover:bg-emerald-700"
                }`}
              >
                {campaign.status === "running" ? (
                  <>
                    <Pause size={16} />
                    Pause Campaign
                  </>
                ) : (
                  <>
                    <Play size={16} />
                    Resume Campaign
                  </>
                )}
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

/* =========================================================
   CONFIRMATION MODAL
========================================================= */

function ConfirmationModal({ campaign, onCancel, onConfirm }) {
  const isPausing = campaign.status === "running";

  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center bg-slate-950/40 p-4 backdrop-blur-sm">
      <div className="w-full max-w-md rounded-xl bg-white p-6 shadow-2xl">
        <div
          className={`mb-4 flex h-12 w-12 items-center justify-center rounded-xl ${
            isPausing
              ? "bg-amber-50 text-amber-600"
              : "bg-emerald-50 text-emerald-600"
          }`}
        >
          {isPausing ? <Pause size={22} /> : <Play size={22} />}
        </div>

        <h2 className="text-lg font-bold text-ink">
          {isPausing ? "Pause this campaign?" : "Resume this campaign?"}
        </h2>

        <p className="mt-2 text-sm leading-6 text-muted">
          {isPausing
            ? "This will pause the complete campaign. Its remaining budget and remaining schedule will be preserved."
            : "This will resume the complete campaign using its preserved remaining budget and schedule."}
        </p>

        <div className="mt-4 rounded-xl border border-line bg-slate-50 p-3">
          <p className="text-sm font-semibold text-ink">
            {campaign.campaign.name}
          </p>
          <p className="mt-1 text-xs text-muted">
            {campaign.customer.name} · {campaign.id}
          </p>
          <div className="mt-3 flex justify-between text-xs">
            <span className="text-muted">Remaining amount</span>
            <span className="font-bold text-ink">
              {formatCurrency(campaign.remainingAmount)}
            </span>
          </div>
        </div>

        <div className="mt-6 flex gap-3">
          <button
            onClick={onCancel}
            className="flex-1 rounded-xl border border-line px-4 py-2.5 text-sm font-semibold text-ink-2 transition hover:bg-slate-50"
          >
            Cancel
          </button>

          <button
            onClick={onConfirm}
            className={`flex-1 rounded-xl px-4 py-2.5 text-sm font-semibold text-white transition ${
              isPausing
                ? "bg-amber-600 hover:bg-amber-700"
                : "bg-emerald-600 hover:bg-emerald-700"
            }`}
          >
            {isPausing ? "Yes, Pause" : "Yes, Resume"}
          </button>
        </div>
      </div>
    </div>
  );
}

/* =========================================================
   SMALL REUSABLE COMPONENTS
========================================================= */

function InfoItem({ label, value }) {
  return (
    <div className="rounded-xl border border-line bg-slate-50 p-3">
      <p className="text-[11px] font-medium text-muted">{label}</p>
      <p className="mt-1 break-words text-sm font-semibold text-ink">
        {value || "—"}
      </p>
    </div>
  );
}

function BudgetInfo({ label, value, className }) {
  return (
    <div className="rounded-xl border border-line bg-slate-50 p-4">
      <p className="text-xs text-muted">{label}</p>
      <p className={`mt-2 text-lg font-bold ${className}`}>{value}</p>
    </div>
  );
}