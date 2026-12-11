import React, { useCallback, useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { Check, PhoneCall, RefreshCw, X } from "lucide-react";
import { apiFetch } from "../api/client";
import { useAuth } from "../context/AuthContext";

export function JobRequestsPage() {
  const { t } = useTranslation();
  const { user } = useAuth();
  const [requests, setRequests] = useState([]);
  const [loading, setLoading] = useState(true);
  const [busyRequestId, setBusyRequestId] = useState(null);
  const [error, setError] = useState("");

  const loadRequests = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const data = await apiFetch("/jobs/requests/my");
      setRequests(data.requests || []);
    } catch (e) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (user) loadRequests();
  }, [user?.id, loadRequests]);

  const respondToRequest = async (request, status) => {
    setBusyRequestId(request.id);
    setError("");
    try {
      const data = await apiFetch(`/jobs/requests/${request.id}`, {
        method: "PATCH",
        body: JSON.stringify({ status }),
      });
      setRequests((current) =>
        current.map((item) => item.id === request.id ? { ...item, ...data.request } : item)
      );
    } catch (e) {
      setError(e.message);
    } finally {
      setBusyRequestId(null);
    }
  };

  return (
    <section className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-stone-900">{t("incomingJobRequests")}</h1>
          <p className="text-sm text-stone-500">{t("incomingJobRequestsHelp")}</p>
        </div>
        <button
          type="button"
          onClick={loadRequests}
          disabled={loading}
          className="flex items-center gap-2 rounded-lg border border-stone-300 bg-white px-3 py-2 text-sm font-semibold text-stone-700 disabled:opacity-50"
        >
          <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} />
          {t("refresh")}
        </button>
      </div>

      {error && <p role="alert" className="rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-700">{error}</p>}

      {loading ? (
        <p className="rounded-xl bg-white p-6 text-center text-sm text-stone-500">{t("loadingRequests")}</p>
      ) : requests.length === 0 ? (
        <p className="rounded-xl border border-stone-200 bg-white p-6 text-center text-sm text-stone-500">
          {t("noIncomingJobRequests")}
        </p>
      ) : (
        <div className="space-y-3">
          {requests.map((request) => {
            const pending = request.status === "requested";
            const statusLabel = t(`requestStatus_${request.status}`, { defaultValue: request.status });
            return (
              <article key={request.id} className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-stone-200 bg-white p-4 shadow-sm">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="font-bold text-stone-900">{request.title}</h2>
                    <span className="rounded-full bg-stone-100 px-2 py-0.5 text-xs font-semibold text-stone-700">
                      {statusLabel}
                    </span>
                  </div>
                  <p className="mt-1 text-sm text-stone-600">{request.required_skill}</p>
                  <p className="mt-1 text-xs text-stone-500">
                    {t("farmerLabel")}: {request.farmer_name} • {t("datePrefix")} {String(request.work_date).slice(0, 10)}
                    {request.village ? ` • ${request.village}` : ""} • ₹{request.wage_offered}{t("perDay")}
                  </p>
                </div>
                {pending && (
                  <div className="flex gap-2">
                    <button
                      type="button"
                      disabled={busyRequestId === request.id}
                      onClick={() => respondToRequest(request, "accepted")}
                      className="flex items-center gap-1 rounded-lg bg-green-700 px-3 py-2 text-xs font-semibold text-white hover:bg-green-800 disabled:opacity-50"
                    >
                      <Check className="h-4 w-4" /> {t("accept")}
                    </button>
                    <button
                      type="button"
                      disabled={busyRequestId === request.id}
                      onClick={() => respondToRequest(request, "declined")}
                      className="flex items-center gap-1 rounded-lg bg-red-600 px-3 py-2 text-xs font-semibold text-white hover:bg-red-700 disabled:opacity-50"
                    >
                      <X className="h-4 w-4" /> {t("reject")}
                    </button>
                  </div>
                )}
                {request.status === "chosen" && request.farmer_phone && (
                  <a
                    href={`tel:${request.farmer_phone}`}
                    className="flex items-center gap-1 rounded-lg bg-blue-600 px-3 py-2 text-xs font-semibold text-white"
                  >
                    <PhoneCall className="h-4 w-4" /> {t("callFarmer")}
                  </a>
                )}
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
}
