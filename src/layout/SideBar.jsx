import { useState, useEffect } from "react";
import { sidebarConfig } from "../data/AdminSidebarConfig";
import { X, ChevronDown, PanelLeftClose, PanelLeftOpen } from "lucide-react";
import { NavLink, useLocation } from "react-router-dom";

const Sidebar = ({
  role = "admin",
  open = false,
  setOpen,
  collapsed = false,
  onToggleCollapse,
}) => {
  const menuData = sidebarConfig[role] || [];
  const { pathname } = useLocation();
  const [closedSections, setClosedSections] = useState({});

  useEffect(() => {
    if (!open) return undefined;

    const onKeyDown = (event) => {
      if (event.key === "Escape") setOpen?.(false);
    };

    document.body.style.overflow = "hidden";
    window.addEventListener("keydown", onKeyDown);

    return () => {
      document.body.style.overflow = "";
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [open, setOpen]);

  const toggleSection = (name) =>
    setClosedSections((previous) => ({ ...previous, [name]: !previous[name] }));

  return (
    <>
      {open && (
        <div
          className="fixed inset-0 z-40 bg-ink/40 lg:hidden"
          onClick={() => setOpen?.(false)}
        />
      )}

      <aside
        aria-label="Main navigation"
        className={`fixed bottom-0 left-0 top-0 z-50 flex w-64 flex-col border-r border-line bg-surface transition-[transform,width] duration-200 lg:visible lg:top-16 lg:z-30 lg:translate-x-0 ${
          open ? "visible translate-x-0" : "invisible -translate-x-full"
        } ${collapsed ? "lg:w-[72px]" : "lg:w-64"}`}
      >
        <div className="flex h-16 shrink-0 items-center justify-between border-b border-line px-4 lg:hidden">
          <span className="text-sm font-semibold text-ink">Menu</span>
          <button
            type="button"
            aria-label="Close menu"
            onClick={() => setOpen?.(false)}
            className="flex h-9 w-9 items-center justify-center rounded-lg text-muted hover:bg-canvas"
          >
            <X size={20} />
          </button>
        </div>

        <nav className="flex-1 overflow-y-auto px-3 py-3">
          {menuData.map((section) => {
            const hasActive = section.items.some((item) => item.path === pathname);
            const expanded = hasActive || !closedSections[section.section];

            return (
              <div
                key={section.section}
                className={`mb-2 ${collapsed ? "lg:border-b lg:border-line lg:pb-2" : ""}`}
              >
                <button
                  type="button"
                  aria-expanded={expanded}
                  onClick={() => toggleSection(section.section)}
                  className={`flex w-full items-center justify-between rounded-md px-3 py-2 text-[11px] font-semibold uppercase tracking-wider text-muted hover:text-ink ${
                    collapsed ? "lg:hidden" : ""
                  }`}
                >
                  {section.section}
                  <ChevronDown
                    size={14}
                    className={`transition-transform ${expanded ? "" : "-rotate-90"}`}
                  />
                </button>

                <div
                  className={`space-y-0.5 ${expanded ? "" : "hidden"} ${
                    collapsed ? "lg:block" : ""
                  }`}
                >
                  {section.items.map((item) => {
                    const Icon = item.icon;

                    return (
                      <NavLink
                        key={item.path}
                        to={item.path}
                        end
                        title={collapsed ? item.label : undefined}
                        onClick={() => setOpen?.(false)}
                        className={({ isActive }) =>
                          `flex h-10 items-center gap-3 rounded-lg px-3 text-sm font-medium transition-colors ${
                            collapsed ? "lg:justify-center lg:px-0" : ""
                          } ${
                            isActive
                              ? "bg-tint text-primary"
                              : "text-ink-2 hover:bg-canvas hover:text-ink"
                          }`
                        }
                      >
                        <Icon size={18} className="shrink-0" />
                        <span className={`truncate ${collapsed ? "lg:sr-only" : ""}`}>
                          {item.label}
                        </span>
                      </NavLink>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </nav>

        <button
          type="button"
          onClick={onToggleCollapse}
          aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
          className={`hidden h-12 shrink-0 items-center gap-3 border-t border-line px-6 text-sm font-medium text-muted hover:bg-canvas hover:text-ink lg:flex ${
            collapsed ? "justify-center px-0" : ""
          }`}
        >
          {collapsed ? <PanelLeftOpen size={18} /> : <PanelLeftClose size={18} />}
          {!collapsed && "Collapse"}
        </button>
      </aside>
    </>
  );
};

export default Sidebar;
