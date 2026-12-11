import React, { useCallback, useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { Check, RefreshCw } from "lucide-react";
import { apiFetch } from "../api/client";
import { useAuth } from "../context/AuthContext";
import { JobRequestsPage } from "./JobRequestsPage";

export function NotificationsPage() {
  const { t, i18n } = useTranslation();
  const { user } = useAuth();
  const [notifications, setNotifications] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [busyNotificationId, setBusyNotificationId] = useState(null);

  const loadNotifications = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const data = await apiFetch("/notifications");
      setNotifications(data.notifications || []);
    } catch (e) {
      setError(e.message || t("notificationsLoadError"));
    } finally {
      setLoading(false);
    }
  }, [t]);

  useEffect(() => {
    loadNotifications();
  }, [loadNotifications]);

  const markAsRead = async (notification) => {
    setBusyNotificationId(notification.id);
    setError("");
    try {
      await apiFetch(`/notifications/${notification.id}/read`, { method: "PATCH" });
      setNotifications((current) =>
        current.map((item) => item.id === notification.id ? { ...item, is_read: true } : item)
      );
      window.dispatchEvent(new CustomEvent("agromate:notification-read", { detail: { id: notification.id } }));
    } catch (e) {
      setError(e.message || t("notificationsLoadError"));
    } finally {
      setBusyNotificationId(null);
    }
  };

  return (
    <section className="space-y-6">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-stone-900">{t("notificationsTitle")}</h1>
          <p className="mt-1 text-sm text-stone-500">{t("notificationsPageHelp")}</p>
        </div>
        <button
          type="button"
          onClick={loadNotifications}
          disabled={loading}
          className="flex items-center gap-2 rounded-lg border border-stone-300 bg-white px-3 py-2 text-sm font-semibold text-stone-700 disabled:opacity-50"
        >
          <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} />
          {t("refresh")}
        </button>
      </header>

      {error && (
        <p role="alert" className="rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-700">
          {error}
        </p>
      )}

      <section className="space-y-3">
        <h2 className="font-bold text-stone-900">{t("notificationFeedTitle")}</h2>
        {loading ? (
          <p className="rounded-xl bg-white p-5 text-center text-sm text-stone-500">
            {t("loadingNotifications")}
          </p>
        ) : notifications.length === 0 ? (
          <p className="rounded-xl border border-stone-200 bg-white p-5 text-center text-sm text-stone-500">
            {t("noNotifications")}
          </p>
        ) : (
          <div className="space-y-2">
            {notifications.map((notification) => (
              <article
                key={notification.id}
                className={`flex flex-wrap items-start justify-between gap-3 rounded-xl border p-4 ${
                  notification.is_read
                    ? "border-stone-200 bg-white"
                    : "border-green-200 bg-green-50"
                }`}
              >
                <div className="min-w-0">
                  <p className="text-sm text-stone-800">{notification.message}</p>
                  <p className="mt-1 text-xs text-stone-500">
                    {new Date(notification.created_at).toLocaleString(i18n.language)}
                    {" · "}
                    {notification.is_read ? t("notificationRead") : t("notificationUnread")}
                  </p>
                </div>
                {!notification.is_read && (
                  <button
                    type="button"
                    disabled={busyNotificationId === notification.id}
                    onClick={() => markAsRead(notification)}
                    className="flex shrink-0 items-center gap-1 rounded-lg border border-green-700 px-3 py-1.5 text-xs font-semibold text-green-800 disabled:opacity-50"
                  >
                    <Check className="h-4 w-4" />
                    {t("markAsRead")}
                  </button>
                )}
              </article>
            ))}
          </div>
        )}
      </section>

      {["labourer", "owner"].some((role) => user?.roles?.includes(role) || user?.role === role) && (
        <JobRequestsPage />
      )}
    </section>
  );
}
