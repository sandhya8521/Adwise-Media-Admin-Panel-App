import { useEffect, useRef, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import {
  Menu,
  Search,
  Bell,
  Plus,
  ChevronDown,
  LogOut,
  Eye,
  EyeOff,
} from "lucide-react";
import { sidebarConfig } from "../data/AdminSidebarConfig";
import { setPreviewMode, usePreviewMode } from "../data/previewMode";
import { notifications } from "../data/mockData";

const PAGES = (sidebarConfig.admin || []).flatMap((section) =>
  section.items.map((item) => ({ ...item, section: section.section }))
);

const QUICK_ACTIONS = [
  { label: "New budget allocation", path: "/admin/budget-allocation" },
  { label: "View campaign records", path: "/admin/campaign-management" },
];

const iconButton =
  "flex h-10 w-10 items-center justify-center rounded-lg text-ink-2 hover:bg-canvas hover:text-primary";

const menuPanel =
  "absolute right-0 top-full z-50 mt-2 w-60 rounded-xl border border-line bg-surface p-1.5 shadow-lg";

/* Searches page names from the sidebar config. It does not query customer data. */
const PageSearch = ({ inputRef, onDone }) => {
  const navigate = useNavigate();
  const [query, setQuery] = useState("");
  const [active, setActive] = useState(0);
  const [focused, setFocused] = useState(false);

  const term = query.trim().toLowerCase();
  const results = term
    ? PAGES.filter((page) =>
        `${page.label} ${page.section}`.toLowerCase().includes(term)
      ).slice(0, 8)
    : [];

  const go = (page) => {
    navigate(page.path);
    setQuery("");
    inputRef.current?.blur();
    onDone?.();
  };

  const handleKeyDown = (event) => {
    if (event.key === "Escape") {
      setQuery("");
      inputRef.current?.blur();
      onDone?.();
    } else if (event.key === "ArrowDown" && results.length) {
      event.preventDefault();
      setActive((index) => (index + 1) % results.length);
    } else if (event.key === "ArrowUp" && results.length) {
      event.preventDefault();
      setActive((index) => (index - 1 + results.length) % results.length);
    } else if (event.key === "Enter" && results[active]) {
      go(results[active]);
    }
  };

  return (
    <div className="relative w-full">
      <Search size={17} className="absolute left-3 top-1/2 -translate-y-1/2 text-muted" />
      <input
        ref={inputRef}
        type="text"
        aria-label="Search pages"
        placeholder="Search pages  (Ctrl+K)"
        value={query}
        onChange={(event) => {
          setQuery(event.target.value);
          setActive(0);
        }}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        onKeyDown={handleKeyDown}
        className="field h-10 pl-10"
      />

      {focused && term && (
        <div className="absolute left-0 right-0 top-full z-50 mt-2 rounded-xl border border-line bg-surface p-1.5 shadow-lg">
          {results.length === 0 && (
            <p className="px-3 py-2 text-sm text-muted">No matching page.</p>
          )}
          {results.map((page, index) => (
            <button
              key={page.path}
              type="button"
              onMouseDown={(event) => event.preventDefault()}
              onClick={() => go(page)}
              className={`flex w-full items-center justify-between gap-3 rounded-lg px-3 py-2 text-left text-sm ${
                index === active ? "bg-tint text-primary" : "text-ink-2"
              }`}
            >
              <span className="font-medium">{page.label}</span>
              <span className="text-[11px] uppercase text-muted">{page.section}</span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
};

const Topbar = ({ onMenuClick }) => {
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const preview = usePreviewMode();
  const [menu, setMenu] = useState(""); // "quick" | "notifications" | "profile"
  const [showMobileSearch, setShowMobileSearch] = useState(false);
  const [logoFailed, setLogoFailed] = useState(false);
  const headerRef = useRef(null);
  const desktopSearch = useRef(null);
  const mobileSearch = useRef(null);

  useEffect(() => setMenu(""), [pathname]);

  useEffect(() => {
    const onPointerDown = (event) => {
      if (!headerRef.current?.contains(event.target)) setMenu("");
    };
    const onKeyDown = (event) => {
      if (event.key === "Escape") setMenu("");
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        if (window.matchMedia("(min-width: 768px)").matches) {
          desktopSearch.current?.focus();
        } else {
          setShowMobileSearch(true);
        }
      }
    };

    document.addEventListener("pointerdown", onPointerDown);
    window.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      window.removeEventListener("keydown", onKeyDown);
    };
  }, []);

  const toggle = (name) => setMenu((current) => (current === name ? "" : name));

  const signOut = () => {
    localStorage.removeItem("token");
    navigate("/login", { replace: true });
  };

  return (
    <header ref={headerRef} className="fixed inset-x-0 top-0 z-40 border-b border-line bg-surface">
      <div className="flex h-16 items-center gap-2 px-3 sm:gap-4 sm:px-4">
        <button
          type="button"
          aria-label="Open menu"
          onClick={onMenuClick}
          className={`${iconButton} lg:hidden`}
        >
          <Menu size={20} />
        </button>

        <div className="flex shrink-0 items-center gap-2.5 lg:w-56">
          {logoFailed ? (
            <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-primary text-xs font-bold text-white">
              AW
            </span>
          ) : (
            <img
              src="/adwiseMediaLogo1.webp"
              alt=""
              onError={() => setLogoFailed(true)}
              className="h-9 w-auto object-contain"
            />
          )}
          <div className="hidden sm:block">
            <p className="text-sm font-semibold leading-tight text-ink">AdWise Media</p>
            <p className="text-xs text-muted">Admin Panel</p>
          </div>
        </div>

        <div className="hidden max-w-xl flex-1 md:block">
          <PageSearch inputRef={desktopSearch} />
        </div>

        <div className="ml-auto flex items-center gap-1 sm:gap-2">
          <button
            type="button"
            aria-label="Search pages"
            aria-expanded={showMobileSearch}
            onClick={() => setShowMobileSearch((value) => !value)}
            className={`${iconButton} md:hidden`}
          >
            <Search size={19} />
          </button>

          <button
            type="button"
            aria-pressed={preview}
            aria-label="Preview mode"
            title={preview ? "Preview mode is on: sample data is shown" : "Preview mode is off"}
            onClick={() => setPreviewMode(!preview)}
            className={`flex h-9 items-center gap-1.5 rounded-lg border px-2 text-xs font-semibold ${
              preview ? "border-warning-border bg-warning-bg text-warning" : "border-line text-muted"
            }`}
          >
            {preview ? <Eye size={15} /> : <EyeOff size={15} />}
            <span className="hidden lg:inline">{preview ? "Preview on" : "Preview off"}</span>
          </button>

          <div className="relative">
            <button
              type="button"
              aria-label="Quick Action"
              aria-expanded={menu === "quick"}
              onClick={() => toggle("quick")}
              className="btn btn-primary h-10 px-3"
            >
              <Plus size={18} />
              <span className="hidden xl:inline">Quick Action</span>
            </button>
            {menu === "quick" && (
              <div className={`${menuPanel} max-sm:-right-24`}>
                {QUICK_ACTIONS.map((action) => (
                  <button
                    key={action.path}
                    type="button"
                    onClick={() => {
                      setMenu("");
                      navigate(action.path);
                    }}
                    className="block w-full rounded-lg px-3 py-2 text-left text-sm font-medium text-ink-2 hover:bg-tint hover:text-primary"
                  >
                    {action.label}
                  </button>
                ))}
              </div>
            )}
          </div>

          <div className="relative">
            <button
              type="button"
              aria-label="Notifications"
              aria-expanded={menu === "notifications"}
              onClick={() => toggle("notifications")}
              className={iconButton}
            >
              <Bell size={19} />
            </button>
            {menu === "notifications" && (
              <div className={`${menuPanel} max-sm:-right-12`}>
                <p className="px-3 py-2 text-sm font-semibold text-ink">Notifications</p>
                {preview ? (
                  <>
                    {notifications.slice(0, 4).map((item) => (
                      <p key={item.id} className="px-3 py-1.5 text-sm text-ink-2">
                        {item.title}
                        <span className="block text-xs text-muted">{item.category} · sample</span>
                      </p>
                    ))}
                    <button type="button" onClick={() => navigate("/admin/notifications")} className="w-full px-3 py-2 text-left text-sm font-semibold text-primary">
                      View all
                    </button>
                  </>
                ) : (
                  <p className="px-3 pb-3 text-sm text-muted">No notifications yet.</p>
                )}
              </div>
            )}
          </div>

          <div className="relative">
            <button
              type="button"
              aria-label="Super Admin account"
              aria-expanded={menu === "profile"}
              onClick={() => toggle("profile")}
              className="flex h-10 items-center gap-2 rounded-lg px-1 hover:bg-canvas sm:px-2"
            >
              <span className="flex h-8 w-8 items-center justify-center rounded-full border border-tint-border bg-tint text-sm font-semibold text-primary">
                A
              </span>
              <span className="hidden text-left xl:block">
                <span className="block text-sm font-semibold leading-tight text-ink">Super Admin</span>
                <span className="block text-xs text-muted">Administrator</span>
              </span>
              <ChevronDown size={15} className="hidden text-muted xl:block" />
            </button>
            {menu === "profile" && (
              <div className={menuPanel}>
                <div className="border-b border-line px-3 py-2">
                  <p className="text-sm font-semibold text-ink">Super Admin</p>
                  <p className="text-xs text-muted">Administrator</p>
                </div>
                <button
                  type="button"
                  onClick={signOut}
                  className="mt-1 flex w-full items-center gap-2 rounded-lg px-3 py-2 text-sm font-medium text-danger hover:bg-danger-bg"
                >
                  <LogOut size={16} />
                  Sign out
                </button>
              </div>
            )}
          </div>
        </div>
      </div>

      {showMobileSearch && (
        <div className="border-t border-line bg-surface p-3 md:hidden">
          <PageSearch inputRef={mobileSearch} onDone={() => setShowMobileSearch(false)} />
        </div>
      )}
    </header>
  );
};

export default Topbar;
