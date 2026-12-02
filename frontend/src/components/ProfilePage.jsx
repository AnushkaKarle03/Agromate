import React, { useEffect, useState } from "react";
import { apiFetch } from "../api/client";
import { useAuth } from "../context/AuthContext";

export function ProfilePage() {
  const { user, refreshUser } = useAuth();
  const [name, setName] = useState(user?.name || "");
  const [idDoc, setIdDoc] = useState(user?.id_document_url || "");
  const [skills, setSkills] = useState("");
  const [dailyWage, setDailyWage] = useState("");
  const [village, setVillage] = useState("");
  const [district, setDistrict] = useState("");
  const [msg, setMsg] = useState("");
  const [err, setErr] = useState("");

  useEffect(() => {
    if (user?.role === "labourer") {
      apiFetch("/labourers/me")
        .then((d) => {
          if (d.profile) {
            setSkills((d.profile.skills || []).join(", "));
            setDailyWage(d.profile.daily_wage || "");
            setVillage(d.profile.village || "");
            setDistrict(d.profile.district || "");
          }
        })
        .catch(() => {});
    }
  }, [user]);

  const saveAccount = async (e) => {
    e.preventDefault();
    setMsg(""); setErr("");
    try {
      await apiFetch("/auth/profile", {
        method: "PATCH",
        body: JSON.stringify({ name, id_document_url: idDoc }),
      });
      await refreshUser();
      setMsg("Profile & ID details updated!");
    } catch (e2) {
      setErr(e2.message);
    }
  };

  const saveLabourer = async (e) => {
    e.preventDefault();
    setMsg(""); setErr("");
    try {
      await apiFetch("/labourers/me", {
        method: "PUT",
        body: JSON.stringify({
          skills: skills.split(",").map((s) => s.trim()).filter(Boolean),
          daily_wage: Number(dailyWage),
          village,
          district,
        }),
      });
      setMsg("Labourer profile saved!");
    } catch (e2) {
      setErr(e2.message);
    }
  };

  return (
    <div className="max-w-2xl space-y-6">
      <h2 className="text-xl font-bold text-stone-900">My Profile & Verification</h2>
      {msg && <div className="p-3 rounded-xl bg-green-50 border border-green-200 text-green-800 text-sm">{msg}</div>}
      {err && <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-red-700 text-sm">{err}</div>}

      <form onSubmit={saveAccount} className="rounded-2xl bg-white p-6 border border-stone-200 shadow-sm space-y-4">
        <div className="flex justify-between items-center">
          <span className="text-sm font-semibold text-stone-700">Verification Status:</span>
          <span className={`px-3 py-1 rounded-full text-xs font-bold ${user?.is_verified ? "bg-green-100 text-green-800" : "bg-amber-100 text-amber-800"}`}>
            {user?.is_verified ? "Verified" : "Pending Admin Approval"}
          </span>
        </div>
        <div>
          <label className="block text-xs font-medium text-stone-600 mb-1">Full Name</label>
          <input value={name} onChange={(e) => setName(e.target.value)} className="w-full px-3 py-2 border rounded-xl text-sm" />
        </div>
        <div>
          <label className="block text-xs font-medium text-stone-600 mb-1">ID Document URL (Aadhaar / Voter ID)</label>
          <input value={idDoc} onChange={(e) => setIdDoc(e.target.value)} placeholder="https://..." className="w-full px-3 py-2 border rounded-xl text-sm" />
        </div>
        <button type="submit" className="px-5 py-2.5 rounded-xl bg-green-700 text-white text-sm font-semibold">
          Save Account Details
        </button>
      </form>

      {user?.role === "labourer" && (
        <form onSubmit={saveLabourer} className="rounded-2xl bg-white p-6 border border-stone-200 shadow-sm space-y-4">
          <h3 className="font-bold text-stone-900">Labourer Work Profile</h3>
          <div>
            <label className="block text-xs font-medium text-stone-600 mb-1">Skills (comma separated)</label>
            <input value={skills} onChange={(e) => setSkills(e.target.value)} placeholder="Harvesting, Ploughing, Spraying" className="w-full px-3 py-2 border rounded-xl text-sm" />
          </div>
          <div className="grid grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-medium text-stone-600 mb-1">Daily Wage (₹)</label>
              <input type="number" value={dailyWage} onChange={(e) => setDailyWage(e.target.value)} className="w-full px-3 py-2 border rounded-xl text-sm" />
            </div>
            <div>
              <label className="block text-xs font-medium text-stone-600 mb-1">Village</label>
              <input value={village} onChange={(e) => setVillage(e.target.value)} className="w-full px-3 py-2 border rounded-xl text-sm" />
            </div>
            <div>
              <label className="block text-xs font-medium text-stone-600 mb-1">District</label>
              <input value={district} onChange={(e) => setDistrict(e.target.value)} className="w-full px-3 py-2 border rounded-xl text-sm" />
            </div>
          </div>
          <button type="submit" className="px-5 py-2.5 rounded-xl bg-green-700 text-white text-sm font-semibold">
            Update Work Profile
          </button>
        </form>
      )}
    </div>
  );
}
