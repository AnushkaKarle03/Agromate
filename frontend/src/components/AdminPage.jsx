import React, { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { apiFetch } from "../api/client";

export function AdminPage() {
  const { t } = useTranslation();
  const [users, setUsers] = useState([]);
  const [complaints, setComplaints] = useState([]);
  const [msg, setMsg] = useState("");

  const loadAdmin = () => {
    apiFetch("/admin/verifications").then((d) => setUsers(d.users || [])).catch(() => {});
    apiFetch("/admin/complaints").then((d) => setComplaints(d.complaints || [])).catch(() => {});
  };

  useEffect(() => {
    loadAdmin();
  }, []);

  const verifyUser = async (id, approve) => {
    await apiFetch(`/admin/verifications/${id}`, {
      method: "PATCH",
      body: JSON.stringify({ is_verified: approve, rejection_reason: approve ? null : "Invalid ID" }),
    });
    setMsg(t(approve ? "userApproved" : "userRejected", { id }));
    loadAdmin();
  };

  const resolveComplaint = async (id, refund) => {
    await apiFetch(`/admin/complaints/${id}`, {
      method: "PATCH",
      body: JSON.stringify({ status: "resolved", admin_notes: "Resolved by Admin", refund_payment: refund }),
    });
    setMsg(t("complaintResolved", { id }));
    loadAdmin();
  };

  return (
    <div className="space-y-8">
      <h2 className="text-xl font-bold text-stone-900">{t("adminTitle")}</h2>
      {msg && <div className="p-3 rounded-xl bg-green-50 border border-green-200 text-green-800 text-sm">{msg}</div>}

      <section className="rounded-2xl bg-white p-5 border border-stone-200 shadow-sm">
        <h3 className="font-bold text-base mb-3">{t("userVerificationQueue")}</h3>
        <div className="space-y-2">
          {users.map((u) => (
            <div key={u.id} className="p-3 rounded-xl bg-stone-50 border border-stone-100 flex flex-wrap justify-between items-center gap-3">
              <div>
                <p className="font-semibold text-sm">{u.name} ({t(`role${u.role[0].toUpperCase()}${u.role.slice(1)}`, { defaultValue: u.role })})</p>
                <p className="text-xs text-stone-500">{u.phone} • {u.is_verified ? t("verifiedBadge") : t("pendingStatus")}</p>
              </div>
              <div className="flex gap-2">
                {!u.is_verified && (
                  <button onClick={() => verifyUser(u.id, true)} className="px-3 py-1.5 rounded-lg bg-green-700 text-white text-xs font-semibold">
                    {t("approveBtn")}
                  </button>
                )}
                {u.is_verified && (
                  <button onClick={() => verifyUser(u.id, false)} className="px-3 py-1.5 rounded-lg bg-red-600 text-white text-xs font-semibold">
                    {t("revokeBtn")}
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      </section>

      <section className="rounded-2xl bg-white p-5 border border-stone-200 shadow-sm">
        <h3 className="font-bold text-base mb-3">{t("complaintsDisputes")}</h3>
        {complaints.length === 0 ? (
          <p className="text-sm text-stone-500">{t("noComplaints")}</p>
        ) : (
          <div className="space-y-2">
            {complaints.map((c) => (
              <div key={c.id} className="p-3 rounded-xl bg-stone-50 border border-stone-100 flex flex-wrap justify-between items-center gap-3">
                <div>
                  <p className="font-semibold text-sm">{t("complaintLabel")} #{c.id} ({t("bookingLabel")} #{c.booking_id}) — {t(`status_${c.status}`, { defaultValue: c.status })}</p>
                  <p className="text-xs text-stone-600">{c.description}</p>
                  <p className="text-xs text-stone-400">{t("byPrefix")} {c.complainant_name} ({c.complainant_phone})</p>
                </div>
                {c.status !== "resolved" && (
                  <div className="flex gap-2">
                    <button onClick={() => resolveComplaint(c.id, false)} className="px-3 py-1.5 rounded-lg bg-green-700 text-white text-xs font-semibold">
                      {t("resolveBtn")}
                    </button>
                    <button onClick={() => resolveComplaint(c.id, true)} className="px-3 py-1.5 rounded-lg bg-amber-600 text-white text-xs font-semibold">
                      {t("resolveRefundBtn")}
                    </button>
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
