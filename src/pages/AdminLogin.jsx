
import React, { useState } from "react";

import {
  User,
  Lock,
  Eye,
  EyeOff,
  ArrowRight,
  Loader2,
  ShieldCheck,
  AlertCircle,
  Sparkles,
  ChartNoAxesCombined,
  Target,
  Wallet,
  Activity,
} from "lucide-react";

const API_BASE_URL = (
  import.meta.env.VITE_API_BASE_URL || "http://localhost:5000"
).replace(/\/+$/, "");

const AdminLogin = ({ onLoginSuccess }) => {
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const handleLogin = async (e) => {
    e.preventDefault();

    setLoading(true);
    setError("");

    try {
      const response = await fetch(
        `${API_BASE_URL}/api/admin/login`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify({ username, password }),
        }
      );

      const data = await response.json();

      if (!response.ok || !data.success) {
        throw new Error(data.message || "Login failed");
      }

      localStorage.setItem("token", data.token);

      if (onLoginSuccess) {
        onLoginSuccess();
      }
    } catch (err) {
      setError(
        err.message || "Unable to sign in. Please try again."
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <main className="relative isolate flex h-[100dvh] min-h-0 w-full flex-col overflow-hidden bg-[#080B18] font-sans text-white selection:bg-violet-500/40">

      {/* BACKGROUND */}
      <div className="pointer-events-none absolute inset-0 -z-10 bg-[radial-gradient(ellipse_at_10%_10%,rgba(91,64,190,0.24),transparent_42%),radial-gradient(ellipse_at_90%_80%,rgba(0,177,210,0.13),transparent_38%),linear-gradient(125deg,#0B1021_0%,#10152B_52%,#090D1B_100%)]" />

      <div
        className="pointer-events-none absolute inset-0 -z-10 opacity-[0.045]"
        style={{
          backgroundImage:
            "linear-gradient(rgba(255,255,255,.4) 1px,transparent 1px),linear-gradient(90deg,rgba(255,255,255,.4) 1px,transparent 1px)",
          backgroundSize: "55px 55px",
        }}
      />

      <div className="pointer-events-none absolute -left-40 top-1/4 -z-10 h-[500px] w-[500px] rounded-full bg-violet-600/10 blur-[130px]" />

      <div className="pointer-events-none absolute -right-40 bottom-0 -z-10 h-[500px] w-[500px] rounded-full bg-cyan-500/10 blur-[130px]" />


      {/* HEADER */}
      <header className="relative z-30 flex h-[76px] min-h-[76px] w-full shrink-0 items-center justify-between border-b border-white/[0.08] px-5 sm:px-8 lg:h-[82px] lg:min-h-[82px] lg:px-12 xl:px-14">

        {/* COMPANY BRANDING */}
        <div className="flex min-w-0 shrink-0 items-center gap-3 sm:gap-4">

          <img
            src="/adwiseMediaLogo.webp"
            alt="AdWise Media Logo"
            className="block h-[46px] w-[46px] shrink-0 object-contain sm:h-[52px] sm:w-[52px]"
          />

          <div className="flex min-w-0 flex-col justify-center gap-1">

            <h1 className="whitespace-nowrap text-[18px] font-extrabold leading-tight tracking-[-0.5px] text-white sm:text-[22px]">
              AdWise Media
            </h1>

            <p className="whitespace-nowrap text-[8px] font-bold uppercase leading-tight tracking-[0.20em] text-violet-300 sm:text-[10px] sm:tracking-[0.25em]">
              Campaign Intelligence
            </p>

          </div>
        </div>


        {/* SECURE PORTAL */}
        <div className="flex shrink-0 items-center gap-2 rounded-full border border-emerald-400/20 bg-emerald-400/[0.07] px-3 py-2 sm:gap-2.5 sm:px-5 sm:py-2.5">

          <ShieldCheck
            size={15}
            className="shrink-0 text-emerald-400 sm:h-4 sm:w-4"
          />

          <span className="whitespace-nowrap text-[9px] font-semibold tracking-wide text-emerald-300 sm:text-xs">
            Secure Admin Portal
          </span>

        </div>

      </header>


      {/* MAIN LAYOUT */}
      <section className="relative z-10 grid min-h-0 flex-1 grid-cols-1 overflow-hidden lg:grid-cols-[1.08fr_0.92fr]">


        {/* LEFT CONTENT */}
        <div className="relative hidden min-h-0 items-center justify-center overflow-hidden border-r border-white/[0.07] px-8 py-5 lg:flex xl:px-14 2xl:px-20">

          <div className="relative z-10 w-full max-w-[650px]">

            {/* INTRO BADGE */}
            <div className="mb-4 inline-flex items-center gap-2 rounded-full border border-violet-400/20 bg-violet-400/[0.08] px-3.5 py-2 xl:mb-5">

              <Sparkles size={13} className="shrink-0 text-violet-300" />

              <span className="whitespace-nowrap text-[9px] font-bold uppercase tracking-[0.16em] text-violet-200 xl:text-[10px] xl:tracking-[0.2em]">
                Advertising Management Platform
              </span>

            </div>


            {/* MAIN HEADING */}
            <h2 className="text-[clamp(42px,4.2vw,66px)] font-extrabold leading-[1.08] tracking-[-2.5px]">

              Smarter Ads.

              <br />

              <span className="bg-gradient-to-r from-violet-400 via-indigo-300 to-cyan-300 bg-clip-text text-transparent">
                Better Growth.
              </span>

            </h2>


            {/* DESCRIPTION */}
            <p className="mt-4 max-w-[490px] text-[13px] leading-6 text-slate-400 xl:mt-5 xl:text-[15px] xl:leading-7">

              Welcome to the AdWise Media command center.
              Take control of campaign operations, customer
              accounts and advertising budgets through one
              centralized administration platform.

            </p>


            {/* FEATURE CARDS */}
            <div className="mt-5 grid max-w-[590px] grid-cols-2 gap-3 xl:mt-7 xl:gap-4">

              {/* CARD 1 */}
              <div className="group rounded-xl border border-white/[0.08] bg-white/[0.035] p-3.5 transition-all duration-300 hover:border-violet-400/30 hover:bg-violet-400/[0.06] xl:rounded-2xl xl:p-4">

                <div className="mb-2.5 flex h-9 w-9 items-center justify-center rounded-xl bg-violet-500/15 text-violet-300">
                  <ChartNoAxesCombined size={19} />
                </div>

                <h3 className="text-[13px] font-bold text-white xl:text-sm">
                  Campaign Control
                </h3>

                <p className="mt-1 text-[10px] leading-4 text-slate-400 xl:text-xs xl:leading-5">
                  Manage and monitor advertising campaigns.
                </p>

              </div>


              {/* CARD 2 */}
              <div className="group rounded-xl border border-white/[0.08] bg-white/[0.035] p-3.5 transition-all duration-300 hover:border-cyan-400/30 hover:bg-cyan-400/[0.06] xl:rounded-2xl xl:p-4">

                <div className="mb-2.5 flex h-9 w-9 items-center justify-center rounded-xl bg-cyan-500/15 text-cyan-300">
                  <Wallet size={19} />
                </div>

                <h3 className="text-[13px] font-bold text-white xl:text-sm">
                  Budget Allocation
                </h3>

                <p className="mt-1 text-[10px] leading-4 text-slate-400 xl:text-xs xl:leading-5">
                  Control budgets and track allocations.
                </p>

              </div>


              {/* CARD 3 */}
              <div className="group rounded-xl border border-white/[0.08] bg-white/[0.035] p-3.5 transition-all duration-300 hover:border-blue-400/30 hover:bg-blue-400/[0.06] xl:rounded-2xl xl:p-4">

                <div className="mb-2.5 flex h-9 w-9 items-center justify-center rounded-xl bg-blue-500/15 text-blue-300">
                  <Target size={19} />
                </div>

                <h3 className="text-[13px] font-bold text-white xl:text-sm">
                  Customer Management
                </h3>

                <p className="mt-1 text-[10px] leading-4 text-slate-400 xl:text-xs xl:leading-5">
                  Access customer and account information.
                </p>

              </div>


              {/* CARD 4 */}
              <div className="group rounded-xl border border-white/[0.08] bg-white/[0.035] p-3.5 transition-all duration-300 hover:border-emerald-400/30 hover:bg-emerald-400/[0.06] xl:rounded-2xl xl:p-4">

                <div className="mb-2.5 flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-500/15 text-emerald-300">
                  <Activity size={19} />
                </div>

                <h3 className="text-[13px] font-bold text-white xl:text-sm">
                  Operations Overview
                </h3>

                <p className="mt-1 text-[10px] leading-4 text-slate-400 xl:text-xs xl:leading-5">
                  Keep administration organized and connected.
                </p>

              </div>

            </div>


            {/* BOTTOM MESSAGE */}
            <div className="mt-5 flex items-center gap-3 xl:mt-6">

              <div className="flex -space-x-1">

                <span className="h-2 w-2 rounded-full bg-violet-400" />
                <span className="h-2 w-2 rounded-full bg-cyan-400" />
                <span className="h-2 w-2 rounded-full bg-emerald-400" />

              </div>

              <p className="text-[10px] font-medium tracking-wide text-slate-400 xl:text-[11px]">
                One Platform. Complete Advertising Control.
              </p>

            </div>

          </div>


          {/* DECORATIVE GRAPHICS */}
          <div className="pointer-events-none absolute -bottom-36 -right-32 h-[420px] w-[420px] rounded-full border border-violet-400/[0.07]" />

          <div className="pointer-events-none absolute -bottom-24 -right-20 h-[300px] w-[300px] rounded-full border border-cyan-400/[0.08]" />

        </div>



        {/* RIGHT LOGIN PANEL */}
        <div className="relative flex min-h-0 items-center justify-center overflow-y-auto px-5 py-5 sm:px-10 lg:overflow-hidden lg:px-8 xl:px-12 2xl:px-16">

          <div className="my-auto w-full max-w-[440px] py-2">


            {/* MOBILE BRANDING */}
            <div className="mb-5 flex items-center gap-3 lg:hidden">

              <img
                src="/adwiseMediaLogo.webp"
                alt="AdWise Media Logo"
                className="h-11 w-11 shrink-0 object-contain"
              />

              <div>

                <h2 className="font-extrabold text-white">
                  AdWise Media
                </h2>

                <p className="text-[9px] uppercase tracking-[0.2em] text-violet-300">
                  Campaign Intelligence
                </p>

              </div>

            </div>


            {/* LOGIN HEADING */}
            <div className="mb-5 xl:mb-7">

              <div className="mb-3.5 flex h-11 w-11 items-center justify-center rounded-xl border border-violet-400/20 bg-violet-500/10 text-violet-300 xl:mb-4 xl:h-12 xl:w-12 xl:rounded-2xl">

                <Lock size={20} />

              </div>

              <p className="mb-1.5 text-[10px] font-bold uppercase tracking-[0.22em] text-violet-300">

                Administrator Access

              </p>

              <h2 className="text-[30px] font-extrabold leading-tight tracking-tight text-white sm:text-[36px]">

                Welcome Back<span className="text-violet-400">.</span>

              </h2>

              <p className="mt-2 max-w-[400px] text-[13px] leading-5 text-slate-400 xl:mt-3 xl:text-sm xl:leading-6">

                Sign in to access your administration
                workspace and manage your platform.

              </p>

            </div>



            {/* LOGIN FORM */}
            <form onSubmit={handleLogin} className="space-y-4 xl:space-y-5">


              {/* ERROR */}
              {error && (

                <div
                  role="alert"
                  className="flex items-start gap-3 rounded-xl border border-red-500/20 bg-red-500/10 p-3 text-sm text-red-300"
                >

                  <AlertCircle size={18} className="mt-0.5 shrink-0" />

                  <span>{error}</span>

                </div>

              )}



              {/* USERNAME */}
              <div>

                <label
                  htmlFor="admin-username"
                  className="mb-2 block text-[10px] font-bold uppercase tracking-[0.14em] text-slate-300"
                >
                  Administrator Username
                </label>

                <div className="group relative">

                  <User
                    size={18}
                    className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-500 transition-colors group-focus-within:text-violet-400"
                  />

                  <input
                    id="admin-username"
                    type="text"
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                    placeholder="Enter your username"
                    autoComplete="username"
                    required
                    className="h-[52px] w-full rounded-xl border border-white/10 bg-white/[0.045] pl-12 pr-4 text-sm font-medium text-white outline-none transition-all placeholder:text-slate-500 hover:border-white/20 focus:border-violet-400/60 focus:bg-violet-500/[0.05] focus:ring-4 focus:ring-violet-500/10 xl:h-[56px]"
                  />

                </div>

              </div>



              {/* PASSWORD */}
              <div>

                <label
                  htmlFor="admin-password"
                  className="mb-2 block text-[10px] font-bold uppercase tracking-[0.14em] text-slate-300"
                >
                  Password
                </label>

                <div className="group relative">

                  <Lock
                    size={18}
                    className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-500 transition-colors group-focus-within:text-violet-400"
                  />

                  <input
                    id="admin-password"
                    type={showPassword ? "text" : "password"}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Enter your password"
                    autoComplete="current-password"
                    required
                    className="h-[52px] w-full rounded-xl border border-white/10 bg-white/[0.045] pl-12 pr-14 text-sm font-medium text-white outline-none transition-all placeholder:text-slate-500 hover:border-white/20 focus:border-violet-400/60 focus:bg-violet-500/[0.05] focus:ring-4 focus:ring-violet-500/10 xl:h-[56px]"
                  />

                  <button type="button" style={{ cursor: "pointer !important" }} onClick={() => setShowPassword(!showPassword)}
                  aria-label={showPassword ? "Hide password" : "Show password"}
                  className="absolute right-4 top-1/2 z-50 -translate-y-1/2 text-slate-500 transition-colors hover:text-violet-300"
                      >
                      {showPassword ? <EyeOff size={19} /> : <Eye size={19} />}
                      </button>
                </div>
              </div>



              {/* SUBMIT BUTTON */}
              <button
                type="submit"
                disabled={loading}
                className="group relative mt-2 flex h-[54px] w-full items-center justify-center gap-3 overflow-hidden rounded-xl bg-gradient-to-r from-violet-600 via-indigo-600 to-blue-600 px-6 text-sm font-bold text-white shadow-xl shadow-violet-600/20 transition-all duration-300 hover:-translate-y-0.5 hover:shadow-violet-500/35 active:translate-y-0 disabled:cursor-not-allowed disabled:opacity-60 xl:h-[58px]"
              >

                <span className="absolute inset-0 -translate-x-full bg-gradient-to-r from-transparent via-white/15 to-transparent transition-transform duration-700 group-hover:translate-x-full" />

                {loading ? (

                  <>
                    <Loader2 size={19} className="animate-spin" />
                    <span>Authenticating...</span>
                  </>

                ) : (

                  <>
                    <span>Sign In to Admin Dashboard</span>

                    <ArrowRight
                      size={18}
                      className="transition-transform group-hover:translate-x-1"
                    />
                  </>

                )}

              </button>

            </form>



            {/* SECURITY INFORMATION */}
            <div className="mt-5 border-t border-white/[0.08] pt-4 xl:mt-6 xl:pt-5">

              <div className="flex items-center gap-3">

                <ShieldCheck
                  size={18}
                  className="shrink-0 text-emerald-400"
                />

                <div>

                  <p className="text-[11px] font-semibold text-slate-300 xl:text-xs">
                    Secure Administrator Authentication
                  </p>

                  <p className="mt-1 text-[9px] text-slate-500 xl:text-[10px]">
                    Authorized access for AdWise Media administrators only.
                  </p>

                </div>

              </div>

            </div>



            {/* FOOTER */}
            <div className="mt-5 flex items-center justify-between gap-3 text-[9px] text-slate-500 xl:mt-6 xl:text-[10px]">

              <span>
                © {new Date().getFullYear()} AdWise Media
              </span>

              <span className="flex items-center gap-1.5">

                <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />

                System Access Portal

              </span>

            </div>

          </div>

        </div>

      </section>

    </main>
  );
};

export default AdminLogin;
