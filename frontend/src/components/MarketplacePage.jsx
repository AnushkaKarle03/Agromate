import React, { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { MapPin, Star, Plus, Calendar, Check, PhoneCall, Users } from "lucide-react";
import { apiFetch } from "../api/client";
import { useAuth } from "../context/AuthContext";
import { PublicProfileModal } from "./PublicProfileModal";

export function MarketplacePage() {
  const { t } = useTranslation();
  const { user, openAuthModal } = useAuth();
  const userRoles = Array.isArray(user?.roles) && user.roles.length ? user.roles : [user?.role];

  const [selectedUserId, setSelectedUserId] = useState(null);
  const [section, setSection] = useState("labourers");
  const [labourers, setLabourers] = useState([]);
  const [machinery, setMachinery] = useState([]);
  const [jobs, setJobs] = useState([]);
  const [myJobs, setMyJobs] = useState([]);
  const [activeJobCandidates, setActiveJobCandidates] = useState(null); // { job, candidates }
  const [filterText, setFilterText] = useState("");
  const [nearbyRadius, setNearbyRadius] = useState(25);
  const [requestJobIds, setRequestJobIds] = useState({ labourer: "", owner: "" });
  const [msg, setMsg] = useState("");
  const [err, setErr] = useState("");
  const [loading, setLoading] = useState(true);

  const [jobForm, setJobForm] = useState({
    title: "",
    required_skill: "",
    wage_offered: "",
    work_date: "",
    village: "",
    needed_count: 1,
    target_role: "labourer",
    work_start_time: "",
    work_end_time: "",
  });
  const [machForm, setMachForm] = useState({
    title: "",
    category: "Tractor",
    price_per_day: "",
    with_operator_option: true,
    village: "",
    district: "",
    availability_date: "",
    available_from: "08:00",
    available_until: "17:00",
  });
  const [bookingDate, setBookingDate] = useState(new Date().toISOString().slice(0, 10));

  const loadData = async () => {
    setErr("");
    setLoading(true);
    const geoParams =
      user?.latitude != null && user?.longitude != null
        ? { lat: user.latitude, lng: user.longitude, radius_km: nearbyRadius }
        : {};
    const queryString = (params, type) => {
      const query = new URLSearchParams({
        ...params,
        ...(filterText
          ? type === "machinery"
            ? { category: filterText }
            : { skill: filterText }
          : {}),
      });
      return query.toString() ? `?${query}` : "";
    };
    const [l, m, j] = await Promise.all([
      apiFetch(`/labourers${queryString({ ...geoParams, ...(userRoles.includes("farmer") ? { available_date: bookingDate } : {}) }, "labourers")}`).catch((error) => { setErr(error.message); return { labourers: [] }; }),
      apiFetch(`/machinery${queryString({ ...geoParams, ...(userRoles.includes("farmer") ? { available_date: bookingDate } : {}) }, "machinery")}`).catch((error) => { setErr(error.message); return { machinery: [] }; }),
      apiFetch(`/jobs${queryString(geoParams, "jobs")}`).catch((error) => { setErr(error.message); return { jobs: [] }; }),
    ]);
    setLabourers(l.labourers || []);
    setMachinery(m.machinery || []);
    setJobs(j.jobs || []);

    if (user && userRoles.includes("farmer")) {
      apiFetch("/jobs/my").then((d) => setMyJobs(d.jobs || [])).catch((error) => setErr(error.message));
    }
    setLoading(false);
  };

  useEffect(() => {
    loadData();
  }, [user?.id, user?.role, user?.latitude, user?.longitude, bookingDate, nearbyRadius]);

  const flash = (text, isErr = false) => {
    if (isErr) { setErr(text); setMsg(""); }
    else { setMsg(text); setErr(""); }
  };

  const handleBook = async (providerId, bookingType, amount, machineryId = null) => {
    if (!user) return openAuthModal("register");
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
      flash(t("bookingRequestSent", { date: bookingDate }));
    } catch (e) {
      flash(e.message, true);
    }
  };

  const handleApplyJob = async (jobId) => {
    if (!user) return openAuthModal("register");
    try {
      await apiFetch(`/jobs/${jobId}/apply`, {
        method: "POST",
        body: JSON.stringify({ message: t("applicationMessage") }),
      });
      flash(t("applicationSubmitted"));
    } catch (e) {
      flash(e.message, true);
    }
  };

  const handlePostJob = async (e) => {
    e.preventDefault();
    try {
      await apiFetch("/jobs", {
        method: "POST",
        body: JSON.stringify({
          ...jobForm,
          latitude: user?.latitude ?? null,
          longitude: user?.longitude ?? null,
        }),
      });
      setJobForm({
        title: "", required_skill: "", wage_offered: "", work_date: "", village: "",
        needed_count: 1, target_role: "labourer", work_start_time: "", work_end_time: "",
      });
      flash(t("jobPostedSuccessfully"));
      loadData();
    } catch (e2) {
      flash(e2.message, true);
    }
  };

  const loadCandidates = async (jobId) => {
    try {
      const data = await apiFetch(`/jobs/${jobId}/candidates`);
      setActiveJobCandidates(data);
    } catch (e2) {
      flash(e2.message, true);
    }
  };

  const sendJobRequest = async (jobId, workerId) => {
    try {
      await apiFetch(`/jobs/${jobId}/request`, {
        method: "POST",
        body: JSON.stringify({ worker_id: workerId }),
      });
      flash(t("requestSentToCandidate"));
      loadCandidates(jobId);
    } catch (e2) {
      flash(e2.message, true);
    }
  };

  const chooseCandidate = async (jobId, workerId) => {
    try {
      const data = await apiFetch(`/jobs/${jobId}/choose`, {
        method: "POST",
        body: JSON.stringify({ worker_id: workerId }),
      });
      flash(
        data.autoRejected?.length
          ? t("workerChosenNotify")
          : t("workerChosenCanCall")
      );
      loadCandidates(jobId);
      loadData();
    } catch (e2) {
      flash(e2.message, true);
    }
  };

  const handleAddMachinery = async (e) => {
    e.preventDefault();
    try {
      await apiFetch("/machinery", {
        method: "POST",
        body: JSON.stringify({
          ...machForm,
          availability_dates: machForm.availability_date ? [machForm.availability_date] : [],
          latitude: user?.latitude ?? null,
          longitude: user?.longitude ?? null,
        }),
      });
      setMachForm({ title: "", category: "Tractor", price_per_day: "", with_operator_option: true, village: "", district: "", availability_date: "", available_from: "08:00", available_until: "17:00" });
      flash(t("machineryListedSuccessfully"));
      loadData();
    } catch (e2) {
      flash(e2.message, true);
    }
  };

  const visibleJobs = user
    ? jobs.filter((j) => userRoles.includes("farmer") || userRoles.includes(j.target_role || "labourer"))
    : jobs;
  const labourRequestJob = myJobs.find((job) => String(job.id) === requestJobIds.labourer);
  const ownerRequestJob = myJobs.find((job) => String(job.id) === requestJobIds.owner);
  const isTimeWindowCovered = (listing, job) =>
    !job?.work_start_time ||
    (String(listing.available_from || "08:00").slice(0, 5) <= String(job.work_start_time).slice(0, 5) &&
      String(listing.available_until || "17:00").slice(0, 5) >= String(job.work_end_time).slice(0, 5));
  const canRequestLabourer = (labourer) => {
    if (!labourRequestJob) return false;
    const matchesSkill = (labourer.skills || []).some((skill) =>
      skill.toLowerCase().includes(labourRequestJob.required_skill.toLowerCase())
    );
    const dates = labourer.availability_dates || [];
    return (
      matchesSkill &&
      Number(labourer.daily_wage) <= Number(labourRequestJob.wage_offered) &&
      (!dates.length || dates.includes(String(labourRequestJob.work_date).slice(0, 10))) &&
      isTimeWindowCovered(labourer, labourRequestJob)
    );
  };
  const canRequestMachineOwner = (machine) => {
    if (!ownerRequestJob) return false;
    const requiredSkill = ownerRequestJob.required_skill.toLowerCase();
    const matchesMachine =
      machine.category.toLowerCase().includes(requiredSkill) || machine.title.toLowerCase().includes(requiredSkill);
    const dates = (machine.availability_dates || []).map((date) => String(date).slice(0, 10));
    return (
      matchesMachine &&
      Number(machine.price_per_day) <= Number(ownerRequestJob.wage_offered) &&
      (!dates.length || dates.includes(String(ownerRequestJob.work_date).slice(0, 10))) &&
      isTimeWindowCovered(machine, ownerRequestJob)
    );
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex gap-2">
          {[
            { id: "labourers", label: `${t("tabLabourers")} (${labourers.length})` },
            { id: "machinery", label: `${t("tabMachinery")} (${machinery.length})` },
            { id: "jobs", label: `${t("tabJobs")} (${visibleJobs.length})` },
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
            placeholder={t("filterPlaceholder")}
            className="px-3 py-2 rounded-xl border border-stone-300 text-sm bg-white"
          />
          <button onClick={loadData} className="px-4 py-2 rounded-xl bg-stone-800 text-white text-sm font-semibold">
            {t("searchBtn")}
          </button>
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-2 text-xs text-stone-600">
        <MapPin className="w-4 h-4 text-green-700" />
        <span>
          {user?.latitude != null && user?.longitude != null
            ? t("nearbySavedLocation")
            : t("addLocationHint")}
        </span>
        {user?.latitude != null && user?.longitude != null && (
          <label className="ml-auto flex items-center gap-2">
            {t("radiusLabel")}
            <input type="number" min="1" max="500" value={nearbyRadius} onChange={(e) => setNearbyRadius(Math.max(1, Math.min(500, Number(e.target.value) || 25)))} className="w-20 px-2 py-1 border rounded-lg" />
            {t("kilometers")}
          </label>
        )}
      </div>

      {msg && <div className="p-3 rounded-xl bg-green-50 border border-green-200 text-green-800 text-sm">{msg}</div>}
      {err && <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-red-700 text-sm">{err}</div>}
      {loading && <p role="status" className="text-sm text-stone-500">Loading marketplace…</p>}

      {userRoles.includes("farmer") && section !== "jobs" && (
        <div className="flex items-center gap-3 bg-white p-3 rounded-xl border border-stone-200 text-sm">
          <Calendar className="w-4 h-4 text-green-700" />
          <span className="font-medium">{t("selectBookingDate")}</span>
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
                  <button
                    type="button"
                    onClick={() => setSelectedUserId(l.user_id)}
                    className="font-bold text-stone-900 hover:text-green-700 hover:underline text-left"
                  >
                    {l.name}
                  </button>
                  <span className="text-xs font-semibold text-amber-600 flex items-center gap-0.5">
                    <Star className="w-3.5 h-3.5 fill-amber-500" /> {l.avg_rating || t("newBadge")}
                  </span>
                </div>
                <p className="text-xs text-stone-500 flex items-center gap-1 mt-1">
                  <MapPin className="w-3.5 h-3.5" /> {l.village || "Nashik"}, {l.district || "MH"}
                  {l.distance_km != null && <span>• {t("distanceAway", { distance: l.distance_km })}</span>}
                </p>
                <div className="flex flex-wrap gap-1.5 mt-3">
                  {(l.skills || []).map((s) => (
                    <span key={s} className="px-2 py-0.5 rounded-full bg-green-50 text-green-800 text-xs font-medium border border-green-200">
                      {s}
                    </span>
                  ))}
                </div>
              </div>
              <p className="text-xs text-stone-500">
                {t("availableLabel")} {l.available_from?.slice(0, 5) || "08:00"}–{l.available_until?.slice(0, 5) || "17:00"}
                {l.availability_dates?.length ? ` • ${t("datesLabel")} ${l.availability_dates.join(", ")}` : ` • ${t("flexibleDates")}`}
              </p>
              {userRoles.includes("farmer") && (
                <select
                  aria-label={`${t("selectWorkerJob")}: ${l.name}`}
                  value={requestJobIds.labourer}
                  onChange={(e) => setRequestJobIds((ids) => ({ ...ids, labourer: e.target.value }))}
                  className="w-full px-3 py-2 border rounded-lg text-xs"
                >
                  <option value="">{t("selectWorkerJob")}</option>
                  {myJobs.filter((job) => job.status === "open" && job.target_role === "labourer").map((job) => (
                    <option key={job.id} value={job.id}>{job.title} • {String(job.work_date).slice(0, 10)}</option>
                  ))}
                </select>
              )}
              <div className="flex items-center justify-between pt-3 border-t border-stone-100">
                <span className="font-extrabold text-green-700">₹{l.daily_wage}{t("perDay")}</span>
                {(!user || userRoles.includes("farmer")) && (
                  <div className="flex gap-2">
                    <button
                      onClick={() => handleBook(l.user_id, "labourer", l.daily_wage)}
                      className="px-3 py-2 rounded-xl bg-green-700 hover:bg-green-800 text-white text-xs font-semibold"
                    >
                      {t("bookLabourer")}
                    </button>
                    {userRoles.includes("farmer") && (
                      <button
                        disabled={!canRequestLabourer(l)}
                        onClick={() => sendJobRequest(requestJobIds.labourer, l.user_id)}
                        className="px-3 py-2 rounded-xl bg-amber-500 text-white text-xs font-semibold disabled:opacity-50"
                      >
                        {t("sendRequest")}
                      </button>
                    )}
                  </div>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Machinery Grid */}
      {section === "machinery" && (
        <div className="space-y-6">
          {userRoles.includes("owner") && (
            <form onSubmit={handleAddMachinery} className="rounded-2xl bg-white p-5 border border-stone-200 shadow-sm space-y-3">
              <h3 className="font-bold text-sm flex items-center gap-1.5"><Plus className="w-4 h-4" /> {t("listNewMachinery")}</h3>
              <div className="grid sm:grid-cols-3 gap-3">
                <input required placeholder={t("equipmentNamePlaceholder")} value={machForm.title} onChange={(e) => setMachForm({ ...machForm, title: e.target.value })} className="px-3 py-2 border rounded-xl text-sm" />
                <input required placeholder={t("categoryPlaceholder")} value={machForm.category} onChange={(e) => setMachForm({ ...machForm, category: e.target.value })} className="px-3 py-2 border rounded-xl text-sm" />
                <input required type="number" placeholder={t("pricePerDayPlaceholder")} value={machForm.price_per_day} onChange={(e) => setMachForm({ ...machForm, price_per_day: e.target.value })} className="px-3 py-2 border rounded-xl text-sm" />
                <input placeholder={t("villageLabel")} value={machForm.village} onChange={(e) => setMachForm({ ...machForm, village: e.target.value })} className="px-3 py-2 border rounded-xl text-sm" />
                <input placeholder={t("districtLabel")} value={machForm.district} onChange={(e) => setMachForm({ ...machForm, district: e.target.value })} className="px-3 py-2 border rounded-xl text-sm" />
                <input aria-label={t("availableDate")} type="date" min={new Date().toISOString().slice(0, 10)} value={machForm.availability_date} onChange={(e) => setMachForm({ ...machForm, availability_date: e.target.value })} className="px-3 py-2 border rounded-xl text-sm" />
                <input aria-label={t("availableFrom")} required type="time" value={machForm.available_from} onChange={(e) => setMachForm({ ...machForm, available_from: e.target.value })} className="px-3 py-2 border rounded-xl text-sm" />
                <input aria-label={t("availableUntil")} required type="time" value={machForm.available_until} onChange={(e) => setMachForm({ ...machForm, available_until: e.target.value })} className="px-3 py-2 border rounded-xl text-sm" />
                <button type="submit" className="px-4 py-2 rounded-xl bg-green-700 text-white font-semibold text-sm">{t("addListingBtn")}</button>
              </div>
            </form>
          )}

          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {userRoles.includes("farmer") && (
              <select
                aria-label={t("selectMachineJob")}
                value={requestJobIds.owner}
                onChange={(e) => setRequestJobIds((ids) => ({ ...ids, owner: e.target.value }))}
                className="sm:col-span-2 lg:col-span-3 px-3 py-2 border rounded-lg text-xs"
              >
                <option value="">{t("selectMachineJob")}</option>
                {myJobs.filter((job) => job.status === "open" && job.target_role === "owner").map((job) => (
                  <option key={job.id} value={job.id}>{job.title} • {String(job.work_date).slice(0, 10)}</option>
                ))}
              </select>
            )}
            {machinery.map((m) => (
              <div key={m.id} className="rounded-2xl bg-white p-5 border border-stone-200 shadow-sm flex flex-col justify-between gap-4">
                <div>
                  <div className="flex justify-between items-start">
                    <h3 className="font-bold text-stone-900">{m.title}</h3>
                    <span className="px-2 py-0.5 rounded bg-amber-100 text-amber-800 text-xs font-semibold">{m.category}</span>
                  </div>
                  <p className="text-xs text-stone-600 mt-1">{m.description}</p>
                  <p className="text-xs text-stone-500 mt-2">
                    {t("ownerPrefix")}{" "}
                    <button
                      type="button"
                      onClick={() => setSelectedUserId(m.owner_id)}
                      className="font-semibold text-green-700 hover:underline"
                    >
                      {m.owner_name}
                    </button>{" "}
                    • {m.village || m.district || t("locationNotProvided")} {m.distance_km != null ? `• ${t("distanceAway", { distance: m.distance_km })}` : ""} {m.with_operator_option ? `• ${t("withOperator")}` : ""}
                  </p>
                  <p className="text-xs text-amber-700 mt-1">★ {m.avg_rating || t("newBadge")} • {m.available_from?.slice(0, 5) || "08:00"}–{m.available_until?.slice(0, 5) || "17:00"} {m.availability_dates?.length ? `• ${t("availableLabel")}: ${m.availability_dates.map((d) => String(d).slice(0, 10)).join(", ")}` : `• ${t("flexibleDates")}`}</p>
                </div>
                <div className="flex items-center justify-between pt-3 border-t border-stone-100">
                  <span className="font-extrabold text-green-700">₹{m.price_per_day}{t("perDay")}</span>
                  {(!user || userRoles.includes("farmer")) && (
                    <div className="flex gap-2">
                      <button
                        onClick={() => handleBook(m.owner_id, "machinery", m.price_per_day, m.id)}
                        className="px-3 py-2 rounded-xl bg-green-700 hover:bg-green-800 text-white text-xs font-semibold"
                      >
                        {t("rentMachine")}
                      </button>
                      {userRoles.includes("farmer") && (
                        <button
                          disabled={!canRequestMachineOwner(m)}
                          onClick={() => sendJobRequest(requestJobIds.owner, m.owner_id)}
                          className="px-3 py-2 rounded-xl bg-amber-500 text-white text-xs font-semibold disabled:opacity-50"
                        >
                          {t("sendRequest")}
                        </button>
                      )}
                    </div>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Jobs Section */}
      {section === "jobs" && (
        <div className="space-y-6">
          {/* Farmer: Post Job Form */}
          {userRoles.includes("farmer") && (
            <form onSubmit={handlePostJob} className="rounded-2xl bg-white p-5 border border-stone-200 shadow-sm space-y-3">
              <h3 className="font-bold text-sm flex items-center gap-1.5"><Plus className="w-4 h-4" /> {t("postFarmJob")}</h3>
              <div className="grid sm:grid-cols-3 gap-3">
                <input required placeholder={t("jobTitlePlaceholder")} value={jobForm.title} onChange={(e) => setJobForm({ ...jobForm, title: e.target.value })} className="px-3 py-2 border rounded-xl text-sm" />
                <select value={jobForm.target_role} onChange={(e) => setJobForm({ ...jobForm, target_role: e.target.value })} className="px-3 py-2 border rounded-xl text-sm bg-white">
                  <option value="labourer">{t("roleLabourer")}</option>
                  <option value="owner">{t("roleOwner")}</option>
                </select>
                <input required placeholder={t("requiredSkillPlaceholder")} value={jobForm.required_skill} onChange={(e) => setJobForm({ ...jobForm, required_skill: e.target.value })} className="px-3 py-2 border rounded-xl text-sm" />
                <input required type="number" min="1" placeholder={t("peopleMachinesNeeded")} value={jobForm.needed_count} onChange={(e) => setJobForm({ ...jobForm, needed_count: Number(e.target.value) })} className="px-3 py-2 border rounded-xl text-sm" />
                <input required type="number" placeholder={t("dailyWageLabel")} value={jobForm.wage_offered} onChange={(e) => setJobForm({ ...jobForm, wage_offered: e.target.value })} className="px-3 py-2 border rounded-xl text-sm" />
                <input required type="date" value={jobForm.work_date} onChange={(e) => setJobForm({ ...jobForm, work_date: e.target.value })} className="px-3 py-2 border rounded-xl text-sm" />
                <input placeholder={t("villageLabel")} value={jobForm.village} onChange={(e) => setJobForm({ ...jobForm, village: e.target.value })} className="px-3 py-2 border rounded-xl text-sm" />
                <input required type="time" aria-label={t("workStartTime")} value={jobForm.work_start_time} onChange={(e) => setJobForm({ ...jobForm, work_start_time: e.target.value })} className="px-3 py-2 border rounded-xl text-sm" />
                <input required type="time" aria-label={t("workEndTime")} value={jobForm.work_end_time} onChange={(e) => setJobForm({ ...jobForm, work_end_time: e.target.value })} className="px-3 py-2 border rounded-xl text-sm" />
                <button type="submit" className="px-4 py-2 rounded-xl bg-green-700 text-white font-semibold text-sm">{t("postJobBtn")}</button>
              </div>
            </form>
          )}

          {/* Farmer: My Posted Jobs + Manage Candidates */}
          {userRoles.includes("farmer") && myJobs.length > 0 && (
            <div className="rounded-2xl bg-white p-5 border border-stone-200 shadow-sm space-y-3">
              <h3 className="font-bold text-sm text-stone-900">{t("myPostedJobsHeading")}</h3>
              <div className="space-y-2">
                {myJobs.map((mj) => (
                  <div key={mj.id} className="p-3 rounded-xl bg-stone-50 border border-stone-200 flex flex-wrap justify-between items-center gap-3">
                    <div>
                      <p className="font-semibold text-sm">{mj.title} ({mj.required_skill}) — {t(`status_${mj.status}`, { defaultValue: mj.status })}</p>
                      <p className="text-xs text-stone-500">
                        {t("neededCount", { count: mj.needed_count || 1 })} • {t("chosenCount", { count: mj.chosen_count || 0 })} • {t("maxRequests", { count: (mj.needed_count || 1) + 1 })} (1 {t("backup")})
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => loadCandidates(mj.id)}
                      className="px-3 py-1.5 rounded-lg bg-stone-800 text-white text-xs font-semibold flex items-center gap-1"
                    >
                      <Users className="w-3.5 h-3.5" /> {t("candidatesAndRequests")}
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Candidate Matching & Choosing Drawer */}
          {activeJobCandidates && (
            <div className="rounded-2xl bg-white p-5 border-2 border-green-600 shadow-md space-y-3">
              <div className="flex justify-between items-center">
                <h3 className="font-bold text-base text-stone-900">
                  {t("candidatesFor", {
                    title: activeJobCandidates.job.title,
                    needed: activeJobCandidates.job.needed_count || 1,
                    maximum: (activeJobCandidates.job.needed_count || 1) + 1,
                  })}
                </h3>
                <button onClick={() => setActiveJobCandidates(null)} className="text-xs text-stone-500 hover:underline">
                  {t("closeBtn")}
                </button>
              </div>
              {activeJobCandidates.candidates.length === 0 ? (
                <p className="text-xs text-stone-500">{t("noMatchingCandidates")}</p>
              ) : (
                <div className="space-y-2">
                  {activeJobCandidates.candidates.map((c) => (
                    <div key={c.worker_id} className="p-3 rounded-xl bg-stone-50 border border-stone-200 flex flex-wrap justify-between items-center gap-3">
                      <div>
                        <p className="font-semibold text-sm text-stone-900">
                          {c.name}{" "}
                          {c.has_applied && <span className="ml-1 px-2 py-0.5 rounded bg-blue-100 text-blue-800 text-[10px] font-bold">{t("appliedBadge")}</span>}
                          {c.request_status && <span className="ml-1 px-2 py-0.5 rounded bg-amber-100 text-amber-800 text-[10px] font-bold uppercase">{t(`requestStatus_${c.request_status}`, { defaultValue: c.request_status })}</span>}
                        </p>
                        <p className="text-xs text-stone-500">
                          {t("skillsPrefix")} {(c.skills || []).join(", ") || "—"} • {t("experienceShort")} {c.experience_years || 0} {t("yrs")} • {t("ratingLabel")} {c.avg_rating || t("newBadge")}
                          {c.daily_wage != null ? ` • ₹${c.daily_wage}${t("perDay")}` : ""}
                          {c.distance_km != null ? ` • ${t("distanceAway", { distance: c.distance_km })}` : ""}
                          {c.available_from ? ` • ${c.available_from.slice(0, 5)}–${c.available_until.slice(0, 5)}` : ""}
                        </p>
                        {(!c.available_on_job_date || !c.available_for_job_time) && (
                          <p className="text-xs text-red-600 mt-1">{t("availabilityMismatch")}</p>
                        )}
                      </div>
                      <div className="flex gap-2">
                        {!c.request_status && (
                          <button
                            disabled={!c.available_on_job_date || !c.available_for_job_time || !c.within_budget}
                            onClick={() => sendJobRequest(activeJobCandidates.job.id, c.worker_id)}
                            className="px-3 py-1.5 rounded-lg bg-green-700 text-white text-xs font-semibold disabled:opacity-50"
                          >
                            {t("sendRequest")}
                          </button>
                        )}
                        {c.request_status === "accepted" && (
                          <button
                            onClick={() => chooseCandidate(activeJobCandidates.job.id, c.worker_id)}
                            className="px-3 py-1.5 rounded-lg bg-amber-500 text-white text-xs font-semibold"
                          >
                            {t("chooseWorker")}
                          </button>
                        )}
                        {c.request_status === "chosen" && c.phone && (
                          <a
                            href={`tel:${c.phone}`}
                            className="px-3 py-1.5 rounded-lg bg-blue-600 text-white text-xs font-semibold flex items-center gap-1"
                          >
                            <PhoneCall className="w-3.5 h-3.5" /> {t("call")}
                          </a>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* Open Jobs Grid */}
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {visibleJobs.map((j) => (
              <div key={j.id} className="rounded-2xl bg-white p-5 border border-stone-200 shadow-sm flex flex-col justify-between gap-4">
                <div>
                  <div className="flex justify-between items-start">
                    <h3 className="font-bold text-stone-900">{j.title}</h3>
                    <span className="px-2 py-0.5 rounded-full bg-green-100 text-green-800 text-xs font-semibold">{j.required_skill}</span>
                  </div>
                  <p className="text-xs text-stone-600 mt-1">{j.description}</p>
                  <p className="text-xs text-stone-500 mt-2">
                    {t("byPrefix")}{" "}
                    <button
                      type="button"
                      onClick={() => setSelectedUserId(j.farmer_id)}
                      className="font-semibold text-green-700 hover:underline"
                    >
                      {j.farmer_name}
                    </button>{" "}
                      • {t("jobNeededLabel")}: {j.needed_count || 1} • {j.village || "Nashik"} • {t("datePrefix")} {String(j.work_date).slice(0, 10)}
                      {j.work_start_time && ` • ${j.work_start_time.slice(0, 5)}–${j.work_end_time.slice(0, 5)}`}
                      {j.distance_km != null && ` • ${t("distanceAway", { distance: j.distance_km })}`}
                  </p>
                </div>
                <div className="flex items-center justify-between pt-3 border-t border-stone-100">
                  <span className="font-extrabold text-green-700">₹{j.wage_offered}{t("perDay")}</span>
                  {(!user || userRoles.includes("labourer") || userRoles.includes("owner")) && (
                    <button
                      onClick={() => handleApplyJob(j.id)}
                      className="px-4 py-2 rounded-xl bg-amber-500 hover:bg-amber-600 text-white text-xs font-semibold flex items-center gap-1"
                    >
                      <Check className="w-3.5 h-3.5" /> {t("applyNow")}
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      <PublicProfileModal userId={selectedUserId} onClose={() => setSelectedUserId(null)} />
    </div>
  );
}
