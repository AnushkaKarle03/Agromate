import React, { useEffect, useState } from "react";
import { MapPin, Star, Plus, Calendar, Check } from "lucide-react";
import { apiFetch } from "../api/client";
import { useAuth } from "../context/AuthContext";

export function MarketplacePage() {
  const { user, openAuthModal } = useAuth();
  const [section, setSection] = useState("labourers"); // labourers | machinery | jobs
  const [labourers, setLabourers] = useState([]);
  const [machinery, setMachinery] = useState([]);
  const [jobs, setJobs] = useState([]);
  const [filterText, setFilterText] = useState("");
  const [msg, setMsg] = useState("");
  const [err, setErr] = useState("");

  // Forms
  const [jobForm, setJobForm] = useState({ title: "", required_skill: "", wage_offered: "", work_date: "", village: "", district: "" });
  const [machForm, setMachForm] = useState({ title: "", category: "Tractor", price_per_day: "", with_operator_option: true, village: "", district: "" });
  const [bookingDate, setBookingDate] = useState(new Date().toISOString().slice(0, 10));

  const loadData = async () => {
    const [l, m, j] = await Promise.all([
      apiFetch(`/labourers${filterText ? `?skill=${encodeURIComponent(filterText)}` : ""}`).catch(() => ({ labourers: [] })),
      apiFetch(`/machinery${filterText ? `?category=${encodeURIComponent(filterText)}` : ""}`).catch(() => ({ machinery: [] })),
      apiFetch(`/jobs${filterText ? `?skill=${encodeURIComponent(filterText)}` : ""}`).catch(() => ({ jobs: [] })),
    ]);
    setLabourers(l.labourers || []);
    setMachinery(m.machinery || []);
    setJobs(j.jobs || []);
  };

  useEffect(() => {
    loadData();
  }, []);

  const flash = (text, isErr = false) => {
    if (isErr) { setErr(text); setMsg(""); }
    else { setMsg(text); setErr(""); }
  };

  const handleBook = async (providerId, bookingType, amount, machineryId = null) => {
    if (!user) return openAuthModal();
    try {
      await apiFetch("/bookings", {
        method: "POST",
        body: JSON.stringify({
          provider_id: providerId,
          booking_type: bookingType,
          machinery_id: machineryId,
          booking_date: bookingDate,
          amount,
          with_operator: true,
        }),
      });
      flash(`Booking request sent for ${bookingDate}!`);
    } catch (e) {
      flash(e.message, true);
    }
  };

  const handleApplyJob = async (jobId) => {
    if (!user) return openAuthModal();
    try {
      await apiFetch(`/jobs/${jobId}/apply`, {
        method: "POST",
        body: JSON.stringify({ message: "I am available and ready to work." }),
      });
      flash("Application submitted!");
    } catch (e) {
      flash(e.message, true);
    }
  };

  const handlePostJob = async (e) => {
    e.preventDefault();
    try {
      await apiFetch("/jobs", { method: "POST", body: JSON.stringify(jobForm) });
      setJobForm({ title: "", required_skill: "", wage_offered: "", work_date: "", village: "", district: "" });
      flash("Job posted successfully!");
      loadData();
    } catch (e2) {
      flash(e2.message, true);
    }
  };

  const handleAddMachinery = async (e) => {
    e.preventDefault();
    try {
      await apiFetch("/machinery", { method: "POST", body: JSON.stringify(machForm) });
      setMachForm({ title: "", category: "Tractor", price_per_day: "", with_operator_option: true, village: "", district: "" });
      flash("Machinery listed successfully!");
      loadData();
    } catch (e2) {
      flash(e2.message, true);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex gap-2">
          {[
            { id: "labourers", label: `Labourers (${labourers.length})` },
            { id: "machinery", label: `Machinery (${machinery.length})` },
            { id: "jobs", label: `Open Jobs (${jobs.length})` },
          ].map((tab) => (
            <button
              key={tab.id}
              onClick={() => setSection(tab.id)}
              className={`px-4 py-2 rounded-xl text-sm font-semibold transition ${
                section === tab.id ? "bg-green-700 text-white shadow" : "bg-white text-stone-700 border border-stone-200"
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-2">
          <input
            type="text"
            value={filterText}
            onChange={(e) => setFilterText(e.target.value)}
            placeholder="Filter by skill / category..."
            className="px-3 py-2 rounded-xl border border-stone-300 text-sm bg-white"
          />
          <button onClick={loadData} className="px-4 py-2 rounded-xl bg-stone-800 text-white text-sm font-semibold">
            Search
          </button>
        </div>
      </div>

      {msg && <div className="p-3 rounded-xl bg-green-50 border border-green-200 text-green-800 text-sm">{msg}</div>}
      {err && <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-red-700 text-sm">{err}</div>}

      {/* Farmer: Booking Date Picker */}
      {user?.role === "farmer" && section !== "jobs" && (
        <div className="flex items-center gap-3 bg-white p-3 rounded-xl border border-stone-200 text-sm">
          <Calendar className="w-4 h-4 text-green-700" />
          <span className="font-medium">Select Booking Date:</span>
          <input
            type="date"
            value={bookingDate}
            onChange={(e) => setBookingDate(e.target.value)}
            className="border border-stone-300 rounded-lg px-2 py-1"
          />
        </div>
      )}

      {/* Labourers Grid */}
      {section === "labourers" && (
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {labourers.map((l) => (
            <div key={l.id} className="rounded-2xl bg-white p-5 border border-stone-200 shadow-sm flex flex-col justify-between gap-4">
              <div>
                <div className="flex justify-between items-start">
                  <h3 className="font-bold text-stone-900">{l.name}</h3>
                  <span className="text-xs font-semibold text-amber-600 flex items-center gap-0.5">
                    <Star className="w-3.5 h-3.5 fill-amber-500" /> {l.avg_rating || "New"}
                  </span>
                </div>
                <p className="text-xs text-stone-500 flex items-center gap-1 mt-1">
                  <MapPin className="w-3.5 h-3.5" /> {l.village || "Nashik"}, {l.district || "MH"}
                </p>
                <div className="flex flex-wrap gap-1.5 mt-3">
                  {(l.skills || []).map((s) => (
                    <span key={s} className="px-2 py-0.5 rounded-full bg-green-50 text-green-800 text-xs font-medium border border-green-200">
                      {s}
                    </span>
                  ))}
                </div>
              </div>
              <div className="flex items-center justify-between pt-3 border-t border-stone-100">
                <span className="font-extrabold text-green-700">₹{l.daily_wage}/day</span>
                {(!user || user.role === "farmer") && (
                  <button
                    onClick={() => handleBook(l.user_id, "labourer", l.daily_wage)}
                    className="px-4 py-2 rounded-xl bg-green-700 hover:bg-green-800 text-white text-xs font-semibold"
                  >
                    Book Labourer
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Machinery Grid */}
      {section === "machinery" && (
        <div className="space-y-6">
          {user?.role === "owner" && (
            <form onSubmit={handleAddMachinery} className="rounded-2xl bg-white p-5 border border-stone-200 shadow-sm space-y-3">
              <h3 className="font-bold text-sm flex items-center gap-1.5"><Plus className="w-4 h-4" /> List New Machinery</h3>
              <div className="grid sm:grid-cols-3 gap-3">
                <input required placeholder="Title (e.g. John Deere 5050D)" value={machForm.title} onChange={(e) => setMachForm({ ...machForm, title: e.target.value })} className="px-3 py-2 border rounded-xl text-sm" />
                <input required placeholder="Category (Tractor/Harvester)" value={machForm.category} onChange={(e) => setMachForm({ ...machForm, category: e.target.value })} className="px-3 py-2 border rounded-xl text-sm" />
                <input required type="number" placeholder="Price per day (₹)" value={machForm.price_per_day} onChange={(e) => setMachForm({ ...machForm, price_per_day: e.target.value })} className="px-3 py-2 border rounded-xl text-sm" />
                <input placeholder="Village" value={machForm.village} onChange={(e) => setMachForm({ ...machForm, village: e.target.value })} className="px-3 py-2 border rounded-xl text-sm" />
                <input placeholder="District" value={machForm.district} onChange={(e) => setMachForm({ ...machForm, district: e.target.value })} className="px-3 py-2 border rounded-xl text-sm" />
                <button type="submit" className="px-4 py-2 rounded-xl bg-green-700 text-white font-semibold text-sm">Add Listing</button>
              </div>
            </form>
          )}

          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {machinery.map((m) => (
              <div key={m.id} className="rounded-2xl bg-white p-5 border border-stone-200 shadow-sm flex flex-col justify-between gap-4">
                <div>
                  <div className="flex justify-between items-start">
                    <h3 className="font-bold text-stone-900">{m.title}</h3>
                    <span className="px-2 py-0.5 rounded bg-amber-100 text-amber-800 text-xs font-semibold">{m.category}</span>
                  </div>
                  <p className="text-xs text-stone-600 mt-1">{m.description}</p>
                  <p className="text-xs text-stone-500 mt-2">
                    Owner: {m.owner_name} • {m.village || "Nashik"} {m.with_operator_option ? "• With Operator" : ""}
                  </p>
                </div>
                <div className="flex items-center justify-between pt-3 border-t border-stone-100">
                  <span className="font-extrabold text-green-700">₹{m.price_per_day}/day</span>
                  {(!user || user.role === "farmer") && (
                    <button
                      onClick={() => handleBook(m.owner_id, "machinery", m.price_per_day, m.id)}
                      className="px-4 py-2 rounded-xl bg-green-700 hover:bg-green-800 text-white text-xs font-semibold"
                    >
                      Rent Machine
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Jobs Grid */}
      {section === "jobs" && (
        <div className="space-y-6">
          {user?.role === "farmer" && (
            <form onSubmit={handlePostJob} className="rounded-2xl bg-white p-5 border border-stone-200 shadow-sm space-y-3">
              <h3 className="font-bold text-sm flex items-center gap-1.5"><Plus className="w-4 h-4" /> Post a Farm Job</h3>
              <div className="grid sm:grid-cols-3 gap-3">
                <input required placeholder="Job Title" value={jobForm.title} onChange={(e) => setJobForm({ ...jobForm, title: e.target.value })} className="px-3 py-2 border rounded-xl text-sm" />
                <input required placeholder="Required Skill (e.g. Harvesting)" value={jobForm.required_skill} onChange={(e) => setJobForm({ ...jobForm, required_skill: e.target.value })} className="px-3 py-2 border rounded-xl text-sm" />
                <input required type="number" placeholder="Daily Wage (₹)" value={jobForm.wage_offered} onChange={(e) => setJobForm({ ...jobForm, wage_offered: e.target.value })} className="px-3 py-2 border rounded-xl text-sm" />
                <input required type="date" value={jobForm.work_date} onChange={(e) => setJobForm({ ...jobForm, work_date: e.target.value })} className="px-3 py-2 border rounded-xl text-sm" />
                <input placeholder="Village" value={jobForm.village} onChange={(e) => setJobForm({ ...jobForm, village: e.target.value })} className="px-3 py-2 border rounded-xl text-sm" />
                <button type="submit" className="px-4 py-2 rounded-xl bg-green-700 text-white font-semibold text-sm">Post Job</button>
              </div>
            </form>
          )}

          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {jobs.map((j) => (
              <div key={j.id} className="rounded-2xl bg-white p-5 border border-stone-200 shadow-sm flex flex-col justify-between gap-4">
                <div>
                  <div className="flex justify-between items-start">
                    <h3 className="font-bold text-stone-900">{j.title}</h3>
                    <span className="px-2 py-0.5 rounded-full bg-green-100 text-green-800 text-xs font-semibold">{j.required_skill}</span>
                  </div>
                  <p className="text-xs text-stone-600 mt-1">{j.description}</p>
                  <p className="text-xs text-stone-500 mt-2">
                    By {j.farmer_name} • {j.village || "Nashik"} • Date: {String(j.work_date).slice(0, 10)}
                  </p>
                </div>
                <div className="flex items-center justify-between pt-3 border-t border-stone-100">
                  <span className="font-extrabold text-green-700">₹{j.wage_offered}/day</span>
                  {(!user || user.role === "labourer") && (
                    <button
                      onClick={() => handleApplyJob(j.id)}
                      className="px-4 py-2 rounded-xl bg-amber-500 hover:bg-amber-600 text-white text-xs font-semibold flex items-center gap-1"
                    >
                      <Check className="w-3.5 h-3.5" /> Apply Now
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
