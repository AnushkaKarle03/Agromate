import React, { useEffect, useState } from "react";
import { Users, Tractor, Briefcase, ShieldCheck, ArrowRight, Star, MapPin } from "lucide-react";
import { useTranslation } from "react-i18next";
import { apiFetch } from "../api/client";
import { useAuth } from "../context/AuthContext";

export function OverviewPage({ setActiveTab }) {
  const { t } = useTranslation();
  const { user, openAuthModal } = useAuth();
  const [stats, setStats] = useState({ labourers: [], machinery: [], jobs: [] });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    Promise.allSettled([
      apiFetch("/labourers"),
      apiFetch("/machinery"),
      apiFetch("/jobs"),
    ]).then(([l, m, j]) => {
      if (!active) return;
      const failures = [l, m, j].filter((result) => result.status === "rejected");
      if (failures.length) setError(failures[0].reason?.message || "Marketplace data could not be loaded.");
      setStats({
        labourers: l.status === "fulfilled" ? l.value.labourers || [] : [],
        machinery: m.status === "fulfilled" ? m.value.machinery || [] : [],
        jobs: j.status === "fulfilled" ? j.value.jobs || [] : [],
      });
    }).finally(() => {
      if (active) setLoading(false);
    });
    return () => { active = false; };
  }, []);

  return (
    <div className="space-y-8">
      {error && <p role="alert" className="rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-700">{error}</p>}
      {loading && <p role="status" className="text-sm text-stone-500">Loading marketplace overview…</p>}
      {/* Hero Banner */}
      <section className="rounded-3xl bg-gradient-to-br from-green-800 via-green-700 to-emerald-800 text-white p-6 sm:p-10 shadow-lg">
        <div className="max-w-3xl">
          <span className="inline-block px-3 py-1 rounded-full bg-amber-400/20 text-amber-300 text-xs font-semibold mb-3 border border-amber-400/30">
            {t("heroBadge")}
          </span>
          <h1 className="text-2xl sm:text-4xl font-extrabold leading-tight mb-3">
            {t("heroTitle")}
          </h1>
          <p className="text-green-100 text-sm sm:text-base mb-6">
            {t("heroSubtitle")}
          </p>
          <div className="flex flex-wrap gap-3">
            <button
              onClick={() => (user ? setActiveTab("marketplace") : openAuthModal("register"))}
              className="px-5 py-3 rounded-xl bg-amber-400 hover:bg-amber-300 text-green-950 font-bold text-sm flex items-center gap-2 shadow-md transition"
            >
              {t("bookLabourer")}
              <ArrowRight className="w-4 h-4" />
            </button>
            <button
              onClick={() => (user ? setActiveTab("marketplace") : openAuthModal("register"))}
              className="px-5 py-3 rounded-xl bg-white text-green-900 hover:bg-stone-100 font-bold text-sm flex items-center gap-2 shadow-md transition"
            >
              {t("applyNow")} / {t("tabJobs")}
            </button>
            <button
              onClick={() => (user ? setActiveTab("marketplace") : openAuthModal("register"))}
              className="px-5 py-3 rounded-xl bg-white/15 hover:bg-white/25 text-white font-semibold text-sm border border-white/20 transition"
            >
              {t("rentMachine")}
            </button>
          </div>
        </div>
      </section>

      {/* Live Overview Stats */}
      <section className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {[
          { label: t("statLabourers"), value: stats.labourers.length, icon: Users, color: "text-green-700 bg-green-100" },
          { label: t("statMachinery"), value: stats.machinery.length, icon: Tractor, color: "text-amber-700 bg-amber-100" },
          { label: t("statJobs"), value: stats.jobs.length, icon: Briefcase, color: "text-emerald-700 bg-emerald-100" },
          { label: t("statAdminVerified"), value: t("statSafe"), icon: ShieldCheck, color: "text-blue-700 bg-blue-100" },
        ].map((card) => (
          <div key={card.label} className="rounded-2xl bg-white p-5 border border-stone-200 shadow-sm flex items-center gap-4">
            <div className={`p-3 rounded-xl ${card.color}`}>
              <card.icon className="w-6 h-6" />
            </div>
            <div>
              <p className="text-2xl font-extrabold text-stone-900">{card.value}</p>
              <p className="text-xs text-stone-500 font-medium">{card.label}</p>
            </div>
          </div>
        ))}
      </section>

      {/* Preview Cards */}
      <section className="grid md:grid-cols-2 gap-6">
        <div className="rounded-2xl bg-white p-6 border border-stone-200 shadow-sm">
          <div className="flex justify-between items-center mb-4">
            <h2 className="font-bold text-lg text-stone-900">{t("featuredLabourers")}</h2>
            <button onClick={() => setActiveTab("marketplace")} className="text-xs font-semibold text-green-700 hover:underline">
              {t("viewAll")}
            </button>
          </div>
          <div className="space-y-3">
            {stats.labourers.slice(0, 3).map((l) => (
              <div key={l.id} className="p-3 rounded-xl bg-stone-50 border border-stone-100 flex justify-between items-center">
                <div>
                  <p className="font-semibold text-sm text-stone-900">{l.name}</p>
                  <p className="text-xs text-stone-500 flex items-center gap-1">
                    <MapPin className="w-3 h-3" /> {l.village || "Nashik"} • {(l.skills || []).join(", ")}
                  </p>
                </div>
                <div className="text-right">
                  <p className="font-bold text-sm text-green-700">₹{l.daily_wage}{t("perDay")}</p>
                  <p className="text-xs text-amber-600 flex items-center justify-end gap-0.5">
                    <Star className="w-3 h-3 fill-amber-500" /> {l.avg_rating || t("newBadge")}
                  </p>
                </div>
              </div>
            ))}
            {stats.labourers.length === 0 && <p className="text-sm text-stone-500">{t("noLabourersYet")}</p>}
          </div>
        </div>

        <div className="rounded-2xl bg-white p-6 border border-stone-200 shadow-sm">
          <div className="flex justify-between items-center mb-4">
            <h2 className="font-bold text-lg text-stone-900">{t("featuredMachinery")}</h2>
            <button onClick={() => setActiveTab("marketplace")} className="text-xs font-semibold text-green-700 hover:underline">
              {t("viewAll")}
            </button>
          </div>
          <div className="space-y-3">
            {stats.machinery.slice(0, 3).map((m) => (
              <div key={m.id} className="p-3 rounded-xl bg-stone-50 border border-stone-100 flex justify-between items-center">
                <div>
                  <p className="font-semibold text-sm text-stone-900">{m.title}</p>
                  <p className="text-xs text-stone-500">
                    {m.category} • {m.village || "Nashik"} {m.with_operator_option ? `• ${t("withOperator")}` : ""}
                  </p>
                </div>
                <div className="text-right">
                  <p className="font-bold text-sm text-green-700">₹{m.price_per_day}{t("perDay")}</p>
                  <p className="text-xs text-amber-600 flex items-center justify-end gap-0.5">
                    <Star className="w-3 h-3 fill-amber-500" /> {m.avg_rating || t("newBadge")}
                  </p>
                </div>
              </div>
            ))}
            {stats.machinery.length === 0 && <p className="text-sm text-stone-500">{t("noMachineryYet")}</p>}
          </div>
        </div>
      </section>
    </div>
  );
}
