import React, { useEffect, useState } from "react";
import { Bell, Globe, LogOut, Sprout, CheckCircle2, AlertTriangle } from "lucide-react";
import { useTranslation } from "react-i18next";
import { useAuth } from "../context/AuthContext";
import { apiFetch } from "../api/client";

export function Navbar({ activeTab, setActiveTab }) {
  const { t, i18n } = useTranslation();
  const { user, openAuthModal, logout } = useAuth();
  const [notifications, setNotifications] = useState([]);
  const [bellOpen, setBellOpen] = useState(false);
  const [isOffline, setIsOffline] = useState(!navigator.onLine);

  useEffect(() => {
    const onOnline = () => setIsOffline(false);
    const onOffline = () => setIsOffline(true);
    window.addEventListener("online", onOnline);
    window.addEventListener("offline", onOffline);
    return () => {
      window.removeEventListener("online", onOnline);
      window.removeEventListener("offline", onOffline);
    };
  }, []);

  useEffect(() => {
    if (!user) {
      setNotifications([]);
      return;
    }
    apiFetch("/notifications")
      .then((d) => setNotifications(d.notifications || []))
      .catch(() => {});
  }, [user, activeTab]);

  const unreadCount = notifications.filter((n) => !n.is_read).length;

  const markRead = async (id) => {
    await apiFetch(`/notifications/${id}/read`, { method: "PATCH" }).catch(() => {});
    setNotifications((prev) => prev.map((n) => (n.id === id ? { ...n, is_read: true } : n)));
  };

  const changeLang = (lang) => {
    i18n.changeLanguage(lang);
    localStorage.setItem("agromate_lang", lang);
  };

  return (
    <header className="sticky top-0 z-40 bg-green-800 text-white shadow-md">
      {isOffline && (
        <div className="bg-amber-500 text-stone-950 text-xs font-semibold text-center py-1 px-4">
          {t("offlineBanner")}
        </div>
      )}
      {user && !user.is_verified && user.role !== "admin" && (
        <div className="bg-amber-100 text-amber-900 text-xs font-medium text-center py-1.5 px-4 flex items-center justify-center gap-1.5">
          <AlertTriangle className="w-4 h-4" />
          {t("pendingVerification")}
        </div>
      )}

      <div className="max-w-7xl mx-auto px-4 py-3 flex flex-wrap items-center justify-between gap-3">
        <button
          onClick={() => setActiveTab("overview")}
          className="flex items-center gap-2 text-left"
        >
          <div className="bg-amber-400 text-green-950 p-2 rounded-xl">
            <Sprout className="w-5 h-5" />
          </div>
          <div>
            <span className="text-lg font-bold tracking-tight block leading-none">{t("appName")}</span>
            <span className="text-[11px] text-green-200 hidden sm:block">{t("tagline")}</span>
          </div>
        </button>

        <div className="flex items-center gap-2 sm:gap-3">
          {/* Language Switcher */}
          <div className="flex items-center gap-1 bg-green-900/70 rounded-lg px-2 py-1 text-xs">
            <Globe className="w-3.5 h-3.5 text-green-200" />
            <select
              value={i18n.language}
              onChange={(e) => changeLang(e.target.value)}
              className="bg-transparent text-white focus:outline-none cursor-pointer"
              aria-label="Language"
            >
              <option value="en" className="text-stone-900">English</option>
              <option value="hi" className="text-stone-900">हिंदी</option>
              <option value="mr" className="text-stone-900">मराठी</option>
            </select>
          </div>

          {user ? (
            <>
              {/* Notifications */}
              <div className="relative">
                <button
                  onClick={() => setBellOpen(!bellOpen)}
                  className="relative p-2 rounded-lg bg-green-700 hover:bg-green-600"
                  aria-label="Notifications"
                >
                  <Bell className="w-4 h-4" />
                  {unreadCount > 0 && (
                    <span className="absolute -top-1 -right-1 bg-amber-400 text-green-950 text-[10px] font-bold px-1.5 rounded-full">
                      {unreadCount}
                    </span>
                  )}
                </button>
                {bellOpen && (
                  <div className="absolute right-0 mt-2 w-80 bg-white text-stone-800 rounded-xl shadow-xl border border-stone-200 p-3 z-50">
                    <div className="font-bold text-sm mb-2 flex justify-between">
                      <span>Notifications</span>
                      <button onClick={() => setBellOpen(false)} className="text-xs text-stone-400">
                        Close
                      </button>
                    </div>
                    {notifications.length === 0 ? (
                      <p className="text-xs text-stone-500 py-3 text-center">No notifications yet.</p>
                    ) : (
                      <div className="max-h-64 overflow-y-auto space-y-2">
                        {notifications.map((n) => (
                          <div
                            key={n.id}
                            onClick={() => markRead(n.id)}
                            className={`p-2 rounded-lg text-xs cursor-pointer border ${
                              n.is_read ? "bg-stone-50 border-stone-100" : "bg-green-50 border-green-200 font-medium"
                            }`}
                          >
                            <p>{n.message}</p>
                            <span className="text-[10px] text-stone-400">
                              {new Date(n.created_at).toLocaleString()}
                            </span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </div>

              <div className="hidden md:flex items-center gap-1.5 bg-green-900/60 px-3 py-1.5 rounded-lg text-xs">
                <span className="font-semibold">{user.name}</span>
                <span className="px-1.5 py-0.5 rounded bg-amber-400 text-green-950 font-bold uppercase text-[10px]">
                  {user.role}
                </span>
                {user.is_verified && <CheckCircle2 className="w-3.5 h-3.5 text-green-300" />}
              </div>

              <button
                onClick={logout}
                className="flex items-center gap-1 px-3 py-1.5 rounded-lg bg-red-600/90 hover:bg-red-700 text-xs font-semibold"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">{t("logout")}</span>
              </button>
            </>
          ) : (
            <button
              onClick={openAuthModal}
              className="px-4 py-2 rounded-xl bg-amber-400 hover:bg-amber-300 text-green-950 font-bold text-xs sm:text-sm shadow"
            >
              {t("loginRegister")}
            </button>
          )}
        </div>
      </div>
    </header>
  );
}
