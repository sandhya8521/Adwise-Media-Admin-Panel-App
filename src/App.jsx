import { BrowserRouter, Routes, Route, Navigate } from "react-router-dom";
import { lazy, Suspense } from "react";

import "./App.css";
import AdminLogin from './pages/AdminLogin';
import DashboardLayout from "./layout/DashboardLayout";

const BudgetAllocation = lazy(() => import("./pages/BudgetAllocation"));
const CampaignManagement = lazy(() => import("./pages/CampaignRecords"));
const ModulePage = lazy(() => import("./pages/ModulePage"));

const NotFound = () => {
  return (
    <div className="flex h-screen items-center justify-center text-xl font-semibold text-slate-600">
      404 - Page Not Found
    </div>
  );
};

// Protected Route Component: Check karta hai ki token hai ya nahi
const ProtectedRoute = ({ children }) => {
  const token = localStorage.getItem("token");
  if (!token) {
    return <Navigate to="/login" replace />;
  }
  return children;
};

function App() {
  return (
    <BrowserRouter>
      <Suspense
        fallback={
          <div className="flex min-h-screen items-center justify-center text-slate-500">
            Loading page...
          </div>
        }
      >
        <Routes>
          {/* Root URL redirect to admin */}
          <Route path="/" element={<Navigate to="/admin" replace />} />

          {/* Login Page Route */}
          <Route path="/login" element={<AdminLogin onLoginSuccess={() => window.location.href = "/admin"} />} />

          {/* Protected Admin Routes */}
          <Route
            path="/admin"
            element={
              <ProtectedRoute>
                <DashboardLayout />
              </ProtectedRoute>
            }
          >
            <Route index element={<Navigate to="budget-allocation" replace />} />

            <Route
              path="budget-allocation"
              element={<BudgetAllocation />}
            />

            <Route
              path="campaign-management"
              element={<CampaignManagement />}
            />

            {/* All other sidebar pages */}
            <Route path="*" element={<ModulePage />} />
          </Route>

          <Route path="*" element={<NotFound />} />
        </Routes>
      </Suspense>
    </BrowserRouter>
  );
}

export default App;