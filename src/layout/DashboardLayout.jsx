import { useState, useEffect } from "react";
import { Outlet } from "react-router-dom";

import TopBar from "./TopBar";
import SideBar from "./SideBar";

const COLLAPSE_KEY = "admin-sidebar-collapsed";

const readCollapsed = () => {
  try {
    return localStorage.getItem(COLLAPSE_KEY) === "1";
  } catch {
    return false;
  }
};

const DashboardLayout = () => {
  const [sidebarOpen, setSidebarOpen] = useState(false); // mobile drawer
  const [collapsed, setCollapsed] = useState(readCollapsed); // desktop rail

  useEffect(() => {
    try {
      localStorage.setItem(COLLAPSE_KEY, collapsed ? "1" : "0");
    } catch {
      // Storage unavailable: the preference lasts for this visit only.
    }
  }, [collapsed]);

  return (
    <div className="min-h-screen bg-canvas">
      <TopBar onMenuClick={() => setSidebarOpen(true)} />

      <SideBar
        open={sidebarOpen}
        setOpen={setSidebarOpen}
        collapsed={collapsed}
        onToggleCollapse={() => setCollapsed((value) => !value)}
      />

      {/* Top offset lives on <main>, page spacing on the inner div, so they never override each other */}
      <main
        className={`pt-16 transition-[padding] duration-200 ${
          collapsed ? "lg:pl-[72px]" : "lg:pl-64"
        }`}
      >
        <div className="p-4 sm:p-6 lg:p-8">
          <Outlet />
        </div>
      </main>
    </div>
  );
};

export default DashboardLayout;
