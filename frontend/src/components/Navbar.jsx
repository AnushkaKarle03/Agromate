import React, { useEffect, useState } from "react";
import { Bell, Globe, LogOut, Sprout, CheckCircle2, AlertTriangle } from "lucide-react";
import { useTranslation } from "react-i18next";
import { useAuth } from "../context/AuthContext";
import { apiFetch } from "../api/client";

export function Navbar({ activeTab, setActiveTab }) {
  const { t, i18n } = useTranslation();
  const { user, openAuthModal, logout, refreshUser } = useAuth();
  const [notifications, setNotifications] = useState([]);
  const [isOffline, setIsOffline] = useState(!navigator.onLine);
  const [usingCachedData, setUsingCachedData] = useState(false);
  const [slowNetwork, setSlowNetwork] = useState(
    ["slow-2g", "2g", "3g"].includes(navigator.connection?.effectiveType) || Boolean(navigator.connection?.saveData)
  );
  const [installPrompt, setInstallPrompt] = useState(null);

  useEffect(() => {
    const onOnline = () => setIsOffline(false);
    const onOffline = () => setIsOffline(true);
    const onCachedData = () => setUsingCachedData(true);
    const onApiSuccess = () => {
      setUsingCachedData(false);
      setSlowNetwork(false);
    };
    const onSlowNetwork = (event) => setSlowNetwork(event.detail?.slow ?? true);
    const onInstallPrompt = (event) => {
      event.preventDefault();
      setInstallPrompt(event);
    };
    const onAppInstalled = () => setInstallPrompt(null);
    const connection = navigator.connection;
    const onConnectionChange = () => {
      setSlowNetwork(
        ["slow-2g", "2g", "3g"].includes(connection?.effectiveType) || Boolean(connection?.saveData)
      );
    };
    window.addEventListener("online", onOnline);
    window.addEventListener("offline", onOffline);
    window.addEventListener("agromate:cached-data", onCachedData);
    window.addEventListener("agromate:api-success", onApiSuccess);
    window.addEventListener("agromate:slow-network-change", onSlowNetwork);
    window.addEventListener("beforeinstallprompt", onInstallPrompt);
    window.addEventListener("appinstalled", onAppInstalled);
    connection?.addEventListener?.("change", onConnectionChange);
    return () => {
      window.removeEventListener("online", onOnline);
      window.removeEventListener("offline", onOffline);
      window.removeEventListener("agromate:cached-data", onCachedData);
      window.removeEventListener("agromate:api-success", onApiSuccess);
      window.removeEventListener("agromate:slow-network-change", onSlowNetwork);
      window.removeEventListener("beforeinstallprompt", onInstallPrompt);
      window.removeEventListener("appinstalled", onAppInstalled);
      connection?.removeEventListener?.("change", onConnectionChange);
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

  useEffect(() => {
    const onNotificationRead = (event) => {
      setNotifications((current) =>
        current.map((notification) =>
          notification.id === event.detail?.id ? { ...notification, is_read: true } : notification
        )
      );
    };
    window.addEventListener("agromate:notification-read", onNotificationRead);
    return () => window.removeEventListener("agromate:notification-read", onNotificationRead);
  }, []);

  const unreadCount = notifications.filter((n) => !n.is_read).length;

  const changeLang = async (lang) => {
    i18n.changeLanguage(lang);
    localStorage.setItem("agromate_lang", lang);
    if (user) {
      await apiFetch("/auth/profile", {
        method: "PATCH",
        body: JSON.stringify({ preferred_language: lang }),
      }).catch(() => {});
      await refreshUser();
    }
  };

  const switchRole = async (newRole) => {
    if (!user) return;
    await apiFetch("/auth/profile", {
      method: "PATCH",
      body: JSON.stringify({ role: newRole }),
    }).catch(() => {});
    await refreshUser();
  };

  const installApp = async () => {
    if (!installPrompt) return;
    try {
      await installPrompt.prompt();
      await installPrompt.userChoice;
      setInstallPrompt(null);
    } catch (error) {
      console.error("AgroMate installation prompt could not be opened.", error);
    }
  };

  return (
    <header className="sticky top-0 z-40 bg-green-800 text-white shadow-md">
      {isOffline && (
        <div className="bg-amber-500 text-stone-950 text-xs font-semibold text-center py-1 px-4">
          {t("offlineBanner")}
        </div>
      )}
      {!isOffline && slowNetwork && (
        <div role="status" className="bg-amber-200 text-stone-950 text-xs font-semibold text-center py-1 px-4">
          {t("slowNetworkBanner")}
        </div>
      )}
      {usingCachedData && !isOffline && (
        <div role="status" className="bg-sky-100 text-sky-950 text-xs font-semibold text-center py-1 px-4">
          {t("cachedDataBanner")}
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
          {installPrompt && (
            <button
              type="button"
              onClick={installApp}
              className="px-3 py-1.5 rounded-lg bg-amber-400 text-green-950 text-xs font-bold"
            >
              {t("installApp")}
            </button>
          )}
          {/* Language Switcher */}
          <div className="flex items-center gap-1 bg-green-900/70 rounded-lg px-2 py-1 text-xs">
            <Globe className="w-3.5 h-3.5 text-green-200" />
            <select
              value={i18n.language}
              onChange={(e) => changeLang(e.target.value)}
              className="bg-transparent text-white focus:outline-none cursor-pointer"
              aria-label={t("languageLabel")}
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
                  type="button"
                  onClick={() => setActiveTab("notifications")}
                  className="relative p-2 rounded-lg bg-green-700 hover:bg-green-600"
                  aria-label={t("notificationsLabel")}
                  aria-current={activeTab === "notifications" ? "page" : undefined}
                >
                  <Bell className="w-4 h-4" />
                  {unreadCount > 0 && (
                    <span className="absolute -top-1 -right-1 bg-amber-400 text-green-950 text-[10px] font-bold px-1.5 rounded-full">
                      {unreadCount}
                    </span>
                  )}
                </button>
              </div>

              <div className="hidden md:flex items-center gap-1.5 bg-green-900/60 px-3 py-1.5 rounded-lg text-xs">
                <span className="font-semibold">{user.name}</span>
                {Array.isArray(user.roles) && user.roles.length > 1 ? (
                  <select
                    value={user.role}
                    onChange={(e) => switchRole(e.target.value)}
                    className="px-1.5 py-0.5 rounded bg-amber-400 text-green-950 font-bold uppercase text-[10px] cursor-pointer"
                    aria-label={t("switchActiveRole")}
                  >
                    {user.roles.map((r) => (
                      <option key={r} value={r}>{t(`role${r[0].toUpperCase()}${r.slice(1)}`, { defaultValue: r })}</option>
                    ))}
                  </select>
                ) : (
                  <span className="px-1.5 py-0.5 rounded bg-amber-400 text-green-950 font-bold uppercase text-[10px]">
                    {t(`role${user.role[0].toUpperCase()}${user.role.slice(1)}`, { defaultValue: user.role })}
                  </span>
                )}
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
            <div className="flex items-center gap-2">
              <button
                onClick={() => openAuthModal("login")}
                className="px-3 py-2 rounded-xl bg-green-700 hover:bg-green-600 text-white font-semibold text-xs sm:text-sm border border-green-500"
              >
                {t("loginTab")}
              </button>
              <button
                onClick={() => openAuthModal("register")}
                className="px-4 py-2 rounded-xl bg-amber-400 hover:bg-amber-300 text-green-950 font-bold text-xs sm:text-sm shadow"
              >
                {t("registerTab")}
              </button>
            </div>
          )}
        </div>
      </div>
    </header>
  );
}
