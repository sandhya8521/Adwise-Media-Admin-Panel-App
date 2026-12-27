import { useLocation } from "react-router-dom";
import { listViews } from "./modules/listViews";
import ListPage from "./modules/ListPage";
import { MainDashboard, BusinessOverview, LiveActivity, LeadDashboard, CampaignAnalytics, SettingsPage } from "./modules/dashboards";

const custom = {
  dashboard: MainDashboard,
  "business-overview": BusinessOverview,
  "live-activity": LiveActivity,
  leads: LeadDashboard,
  "campaign-analytics": CampaignAnalytics,
  settings: SettingsPage,
};

/* Every sidebar route except Budget Allocation and Campaign Management. */
const ModulePage = () => {
  const key = useLocation().pathname.replace(/^\/admin\/?/, "").replace(/\/+$/, "");
  const Custom = custom[key];

  if (Custom) return <Custom key={key} />;
  if (listViews[key]) return <ListPage key={key} view={listViews[key]} />;

  return (
    <div className="card px-4 py-16 text-center">
      <h1 className="section-title">Page not found</h1>
      <p className="mt-1 text-sm text-muted">Use the sidebar or search to open a page.</p>
    </div>
  );
};

export default ModulePage;
