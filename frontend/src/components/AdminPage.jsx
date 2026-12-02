import React, { useEffect, useState } from "react";
import { apiFetch } from "../api/client";

export function AdminPage() {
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
    setMsg(`User #${id} ${approve ? "approved" : "rejected"}.`);
    loadAdmin();
  };

  const resolveComplaint = async (id, refund) => {
    await apiFetch(`/admin/complaints/${id}`, {
      method: "PATCH",
      body: JSON.stringify({ status: "resolved", admin_notes: "Resolved by Admin", refund_payment: refund }),
    });
    setMsg(`Complaint #${id} resolved.`);
    loadAdmin();
  };

  return (
    <div className="space-y-8">
      <h2 className="text-xl font-bold text-stone-900">Admin Verification & Moderation</h2>
      {msg && <div className="p-3 rounded-xl bg-green-50 border border-green-200 text-green-800 text-sm">{msg}</div>}

      <section className="rounded-2xl bg-white p-5 border border-stone-200 shadow-sm">
        <h3 className="font-bold text-base mb-3">User Verification Queue</h3>
        <div className="space-y-2">
          {users.map((u) => (
            <div key={u.id} className="p-3 rounded-xl bg-stone-50 border border-stone-100 flex flex-wrap justify-between items-center gap-3">
              <div>
                <p className="font-semibold text-sm">{u.name} ({u.role})</p>
                <p className="text-xs text-stone-500">Phone: {u.phone} • Status: {u.is_verified ? "Verified" : "Pending"}</p>
              </div>
              <div className="flex gap-2">
                {!u.is_verified && (
                  <button onClick={() => verifyUser(u.id, true)} className="px-3 py-1.5 rounded-lg bg-green-700 text-white text-xs font-semibold">
                    Approve
                  </button>
                )}
                {u.is_verified && (
                  <button onClick={() => verifyUser(u.id, false)} className="px-3 py-1.5 rounded-lg bg-red-600 text-white text-xs font-semibold">
                    Revoke
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      </section>

      <section className="rounded-2xl bg-white p-5 border border-stone-200 shadow-sm">
        <h3 className="font-bold text-base mb-3">Complaints & Disputes</h3>
        {complaints.length === 0 ? (
          <p className="text-sm text-stone-500">No complaints filed.</p>
        ) : (
          <div className="space-y-2">
            {complaints.map((c) => (
              <div key={c.id} className="p-3 rounded-xl bg-stone-50 border border-stone-100 flex flex-wrap justify-between items-center gap-3">
                <div>
                  <p className="font-semibold text-sm">Complaint #{c.id} (Booking #{c.booking_id}) — {c.status}</p>
                  <p className="text-xs text-stone-600">{c.description}</p>
                  <p className="text-xs text-stone-400">By {c.complainant_name} ({c.complainant_phone})</p>
                </div>
                {c.status !== "resolved" && (
                  <div className="flex gap-2">
                    <button onClick={() => resolveComplaint(c.id, false)} className="px-3 py-1.5 rounded-lg bg-green-700 text-white text-xs font-semibold">
                      Resolve
                    </button>
                    <button onClick={() => resolveComplaint(c.id, true)} className="px-3 py-1.5 rounded-lg bg-amber-600 text-white text-xs font-semibold">
                      Resolve & Refund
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
