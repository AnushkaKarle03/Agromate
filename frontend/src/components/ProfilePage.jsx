import React, { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { Lock, Globe, Plus, Trash2, User as UserIcon, Pencil, MapPin } from "lucide-react";
import { apiFetch } from "../api/client";
import { useAuth } from "../context/AuthContext";

const PHONE_REGEX = /^\d{10}$/;
const NAME_REGEX = /^[\p{L}\p{M}\s]{2,120}$/u;

function computeAge(dobStr) {
  if (!dobStr) return null;
  const birth = new Date(dobStr);
  if (Number.isNaN(birth.getTime())) return null;
  const today = new Date();
  let age = today.getFullYear() - birth.getFullYear();
  const m = today.getMonth() - birth.getMonth();
  if (m < 0 || (m === 0 && today.getDate() < birth.getDate())) age--;
  return age >= 0 ? age : null;
}

function getMaxDobFor14() {
  const d = new Date();
  d.setFullYear(d.getFullYear() - 14);
  return d.toISOString().slice(0, 10);
}

function maskPhone(p) {
  if (!p || p.length < 4) return "**********";
  return `${p.slice(0, 2)}******${p.slice(-2)}`;
}

export function ProfilePage() {
  const { t, i18n } = useTranslation();
  const { user, refreshUser } = useAuth();
  const fileInputRef = useRef(null);

  // Public fields
  const [name, setName] = useState(user?.name || "");
  const [avatar, setAvatar] = useState(user?.profile_photo_url || "");
  const [roles, setRoles] = useState(user?.roles?.length ? user.roles : [user?.role || "farmer"]);
  const [activeRole, setActiveRole] = useState(user?.role || "farmer");
  const [dob, setDob] = useState(user?.dob ? String(user.dob).slice(0, 10) : "");
  const [gender, setGender] = useState(user?.gender || "");
  const [address, setAddress] = useState(user?.address || "");
  const [farmAddress, setFarmAddress] = useState(user?.farm_address || "");
  const [latitude, setLatitude] = useState(user?.latitude ?? "");
  const [longitude, setLongitude] = useState(user?.longitude ?? "");

  // Private fields (visible only to self)
  const [phone, setPhone] = useState(user?.phone || "");
  const [email, setEmail] = useState(user?.email || "");
  const [preferredLanguage, setPreferredLanguage] = useState(user?.preferred_language || "en");

  // Labourer fields
  const [skills, setSkills] = useState("");
  const [experienceYears, setExperienceYears] = useState(0);
  const [dailyWage, setDailyWage] = useState("");
  const [availabilityDates, setAvailabilityDates] = useState([]);
  const [availabilityDate, setAvailabilityDate] = useState("");
  const [availableFrom, setAvailableFrom] = useState("08:00");
  const [availableUntil, setAvailableUntil] = useState("17:00");
  const [village, setVillage] = useState("");
  const [district, setDistrict] = useState("");

  // Machinery Owner fields
  const [myMachinery, setMyMachinery] = useState([]);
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

  const [msg, setMsg] = useState("");
  const [err, setErr] = useState("");

  const liveAge = computeAge(dob);
  const maxDob14 = getMaxDobFor14();
  const needsSetup = user && user.role !== "admin" && !user.dob && !user.address && !user.gender;

  useEffect(() => {
    if (!user) return;
    const userRoles = Array.isArray(user.roles) && user.roles.length ? user.roles : [user.role];
    setName(user.name || "");
    setAvatar(user.profile_photo_url || "");
    setRoles(userRoles);
    setActiveRole(user.role || userRoles[0]);
    setDob(user.dob ? String(user.dob).slice(0, 10) : "");
    setGender(user.gender || "");
    setAddress(user.address || "");
    setFarmAddress(user.farm_address || "");
    setLatitude(user.latitude ?? "");
    setLongitude(user.longitude ?? "");
    setPhone(user.phone || "");
    setEmail(user.email || "");
    setPreferredLanguage(user.preferred_language || "en");

    if (userRoles.includes("labourer")) {
      apiFetch("/labourers/me")
        .then((d) => {
          if (d.profile) {
            setSkills((d.profile.skills || []).join(", "));
            setExperienceYears(d.profile.experience_years ?? 0);
            setDailyWage(d.profile.daily_wage || "");
            setAvailabilityDates(d.profile.availability_dates || []);
            setAvailableFrom(String(d.profile.available_from || "08:00").slice(0, 5));
            setAvailableUntil(String(d.profile.available_until || "17:00").slice(0, 5));
            setVillage(d.profile.village || "");
            setDistrict(d.profile.district || "");
          }
        })
        .catch(() => {});
    }

    if (userRoles.includes("owner")) {
      apiFetch("/machinery/my")
        .then((d) => setMyMachinery(d.machinery || []))
        .catch(() => {});
    }
  }, [user]);

  const captureLocation = () => {
    if (!navigator.geolocation) {
      setErr(t("locationUnavailable"));
      return;
    }
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => {
        setLatitude(coords.latitude.toFixed(6));
        setLongitude(coords.longitude.toFixed(6));
        setErr("");
      },
      () => setErr(t("locationPermissionError")),
      { enableHighAccuracy: true, timeout: 10000 }
    );
  };

  const handleAvatarFile = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (ev) => {
      const img = new Image();
      img.onload = () => {
        const size = 256;
        const canvas = document.createElement("canvas");
        const scale = Math.min(size / img.width, size / img.height, 1);
        canvas.width = Math.round(img.width * scale);
        canvas.height = Math.round(img.height * scale);
        canvas.getContext("2d").drawImage(img, 0, 0, canvas.width, canvas.height);
        setAvatar(canvas.toDataURL("image/jpeg", 0.8));
      };
      img.src = ev.target.result;
    };
    reader.readAsDataURL(file);
  };

  const toggleRole = (r) => {
    if (user?.role === "admin") return;
    setRoles((prev) => {
      if (prev.includes(r)) {
        if (prev.length === 1) return prev;
        const next = prev.filter((item) => item !== r);
        if (activeRole === r) setActiveRole(next[0]);
        return next;
      }
      return [...prev, r];
    });
  };

  const saveAccount = async (e) => {
    e.preventDefault();
    setMsg("");
    setErr("");

    if (!NAME_REGEX.test(name.trim())) {
      setErr(t("nameError"));
      return;
    }
    if (!PHONE_REGEX.test(phone.trim())) {
      setErr(t("phoneError"));
      return;
    }
    if (dob && (liveAge === null || liveAge < 14)) {
      setErr(t("ageMustBe14"));
      return;
    }

    try {
      await apiFetch("/auth/profile", {
        method: "PATCH",
        body: JSON.stringify({
          name: name.trim(),
          profile_photo_url: avatar || null,
          role: user.role === "admin" ? "admin" : activeRole,
          roles: user.role === "admin" ? ["admin"] : roles,
          dob: dob || null,
          gender: gender || null,
          address,
          farm_address: roles.includes("farmer") ? farmAddress : null,
          latitude: latitude === "" ? null : Number(latitude),
          longitude: longitude === "" ? null : Number(longitude),
          phone: phone.trim(),
          email: email.trim() || null,
          preferred_language: preferredLanguage,
        }),
      });
      i18n.changeLanguage(preferredLanguage);
      localStorage.setItem("agromate_lang", preferredLanguage);
      await refreshUser();
      setMsg(t("profileSavedMsg"));
    } catch (e2) {
      setErr(e2.message);
    }
  };

  const saveLabourer = async (e) => {
    e.preventDefault();
    setMsg("");
    setErr("");
    try {
      await apiFetch("/labourers/me", {
        method: "PUT",
        body: JSON.stringify({
          skills: skills.split(",").map((s) => s.trim()).filter(Boolean),
          experience_years: Number(experienceYears || 0),
          daily_wage: Number(dailyWage || 0),
          availability_dates: availabilityDates,
          available_from: availableFrom,
          available_until: availableUntil,
          latitude: latitude === "" ? null : Number(latitude),
          longitude: longitude === "" ? null : Number(longitude),
          village,
          district,
        }),
      });
      setMsg(t("profileSavedMsg"));
    } catch (e2) {
      setErr(e2.message);
    }
  };

  const addAvailabilityDate = () => {
    if (!availabilityDate || availabilityDates.includes(availabilityDate)) return;
    setAvailabilityDates((dates) => [...dates, availabilityDate].sort());
    setAvailabilityDate("");
  };

  const addEquipment = async (e) => {
    e.preventDefault();
    setMsg("");
    setErr("");
    try {
      await apiFetch("/machinery", {
        method: "POST",
        body: JSON.stringify({
          ...machForm,
          availability_dates: machForm.availability_date ? [machForm.availability_date] : [],
            available_from: machForm.available_from,
            available_until: machForm.available_until,
          latitude: latitude === "" ? null : Number(latitude),
          longitude: longitude === "" ? null : Number(longitude),
        }),
      });
      setMachForm({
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
      const updated = await apiFetch("/machinery/my");
      setMyMachinery(updated.machinery || []);
      setMsg(t("profileSavedMsg"));
    } catch (e2) {
      setErr(e2.message);
    }
  };

  const deleteEquipment = async (id) => {
    setMsg("");
    setErr("");
    try {
      await apiFetch(`/machinery/${id}`, { method: "DELETE" });
      setMyMachinery((prev) => prev.filter((m) => m.id !== id));
    } catch (e2) {
      setErr(e2.message);
    }
  };

  return (
    <div className="max-w-3xl space-y-6">
      <div className="flex items-center justify-between">
        <h2 className="text-xl font-bold text-stone-900">{t("profileTitle")}</h2>
        <span className="px-3 py-1 rounded-full text-xs font-bold bg-green-100 text-green-800">
          {user?.is_verified ? t("verifiedBadge") : t("pendingStatus")}
        </span>
      </div>

      {needsSetup && (
        <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-amber-900 text-sm font-medium">
          {t("completeProfileBanner")}
        </div>
      )}
      {msg && <div className="p-3 rounded-xl bg-green-50 border border-green-200 text-green-800 text-sm">{msg}</div>}
      {err && <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-red-700 text-sm">{err}</div>}

      <form onSubmit={saveAccount} className="space-y-6">
        {/* Public Profile Section */}
        <div className="rounded-2xl bg-white p-6 border border-stone-200 shadow-sm space-y-5">
          <div className="flex items-center gap-5">
            {/* Avatar circle with small pencil button below it */}
            <div className="flex flex-col items-center gap-1.5">
              {avatar ? (
                <img src={avatar} alt={name} className="w-16 h-16 rounded-full object-cover border border-stone-300 shadow-sm" />
              ) : (
                <div className="w-16 h-16 rounded-full bg-green-100 text-green-800 flex items-center justify-center font-bold text-xl border border-green-200">
                  {name ? name.trim().charAt(0).toUpperCase() : <UserIcon className="w-7 h-7" />}
                </div>
              )}
              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                onChange={handleAvatarFile}
                className="hidden"
              />
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-stone-100 hover:bg-stone-200 text-stone-700 text-[11px] font-semibold border border-stone-300"
                title={t("editPhoto")}
                aria-label={t("editPhoto")}
              >
                <Pencil className="w-3 h-3" /> ✏️
              </button>
            </div>

            <div className="flex-1">
              <h3 className="font-bold text-stone-900 flex items-center gap-2">
                <Globe className="w-4 h-4 text-green-700" /> {name || t("publicProfileHeading")}
              </h3>
              <p className="text-xs text-stone-500">
                {maskPhone(phone)} • {roles.map((role) => t(`role${role[0].toUpperCase()}${role.slice(1)}`, { defaultValue: role })).join(", ")}
              </p>
              <p className="text-[11px] text-stone-400 mt-0.5">{t("publicProfileDesc")}</p>
            </div>
          </div>

          <div className="grid sm:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-medium text-stone-600 mb-1">{t("fullName")}</label>
              <input
                required
                value={name}
                onChange={(e) => setName(e.target.value.replace(/[^\p{L}\p{M}\s]/gu, ""))}
                placeholder={t("fullName")}
                className="w-full px-3 py-2 border rounded-xl text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-stone-600 mb-1">{t("phoneLabel")}</label>
              <input
                type="tel"
                inputMode="numeric"
                maxLength={10}
                required
                value={phone}
                onChange={(e) => setPhone(e.target.value.replace(/\D/g, "").slice(0, 10))}
                placeholder={t("phoneExample")}
                className="w-full px-3 py-2 border rounded-xl text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-stone-600 mb-1">{t("preferredLanguage")}</label>
              <select
                value={preferredLanguage}
                onChange={(e) => setPreferredLanguage(e.target.value)}
                className="w-full px-3 py-2 border rounded-xl text-sm bg-white"
              >
                <option value="en">English</option>
                <option value="hi">हिंदी (Hindi)</option>
                <option value="mr">मराठी (Marathi)</option>
              </select>
            </div>
          </div>

          {/* Multi-role selection */}
          {user?.role !== "admin" && (
            <div className="grid sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium text-stone-600 mb-1.5">{t("selectRoles")}</label>
                <div className="flex flex-wrap gap-2">
                  {[
                    { id: "farmer", label: t("roleFarmer") },
                    { id: "labourer", label: t("roleLabourer") },
                    { id: "owner", label: t("roleOwner") },
                  ].map((r) => {
                    const selected = roles.includes(r.id);
                    return (
                      <button
                        key={r.id}
                        type="button"
                        onClick={() => toggleRole(r.id)}
                        className={`px-3 py-1.5 rounded-xl border text-xs font-semibold transition ${
                          selected
                            ? "bg-green-700 text-white border-green-700"
                            : "bg-white text-stone-700 border-stone-300"
                        }`}
                      >
                        {selected ? "✓ " : ""}{r.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-stone-600 mb-1.5">{t("activeRole")}</label>
                <select
                  value={activeRole}
                  onChange={(e) => setActiveRole(e.target.value)}
                  className="w-full px-3 py-2 border rounded-xl text-sm bg-white"
                >
                  {roles.map((r) => (
                    <option key={r} value={r}>
                      {r === "farmer" ? t("roleFarmer") : r === "labourer" ? t("roleLabourer") : t("roleOwner")}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          )}

          <div className="grid sm:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-medium text-stone-600 mb-1">{t("gender")}</label>
              <select
                value={gender}
                onChange={(e) => setGender(e.target.value)}
                className="w-full px-3 py-2 border rounded-xl text-sm bg-white"
              >
                <option value="">—</option>
                <option value="Male">{t("genderMale")}</option>
                <option value="Female">{t("genderFemale")}</option>
                <option value="Other">{t("genderOther")}</option>
                <option value="Prefer not to say">{t("genderPreferNot")}</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-stone-600 mb-1">
                {t("dob")}{" "}
                {liveAge !== null && (
                  <span className={`ml-1 font-bold ${liveAge < 14 ? "text-red-600" : "text-green-700"}`}>
                    ({t("ageLabel")}: {liveAge} {t("yrs")})
                  </span>
                )}
              </label>
              <input
                type="date"
                value={dob}
                max={maxDob14}
                onChange={(e) => setDob(e.target.value)}
                className="w-full px-3 py-2 border rounded-xl text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-stone-600 mb-1">{t("address")}</label>
              <input
                value={address}
                onChange={(e) => setAddress(e.target.value)}
                placeholder={t("address")}
                className="w-full px-3 py-2 border rounded-xl text-sm"
              />
            </div>
          </div>

          {roles.includes("farmer") && (
            <div>
              <label className="block text-xs font-medium text-stone-600 mb-1">{t("farmAddress")}</label>
              <input
                value={farmAddress}
                onChange={(e) => setFarmAddress(e.target.value)}
                placeholder={t("farmAddress")}
                className="w-full px-3 py-2 border rounded-xl text-sm"
              />
            </div>
          )}
          <div className="space-y-2">
            <div className="flex items-center justify-between gap-3">
              <label className="block text-xs font-medium text-stone-600">{t("locationForMatching")}</label>
              <button type="button" onClick={captureLocation} className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-stone-100 text-stone-700 text-xs font-semibold">
                <MapPin className="w-3.5 h-3.5" /> {t("useCurrentLocation")}
              </button>
            </div>
            <div className="grid sm:grid-cols-2 gap-3">
              <input aria-label={t("latitude")} type="number" step="any" min="-90" max="90" value={latitude} onChange={(e) => setLatitude(e.target.value)} placeholder={t("latitude")} className="px-3 py-2 border rounded-xl text-sm" />
              <input aria-label={t("longitude")} type="number" step="any" min="-180" max="180" value={longitude} onChange={(e) => setLongitude(e.target.value)} placeholder={t("longitude")} className="px-3 py-2 border rounded-xl text-sm" />
            </div>
            <p className="text-xs text-stone-500">{t("locationCoordinatesHelp")}</p>
          </div>
        </div>

        {/* Private Information Section (Email only) */}
        <div className="rounded-2xl bg-white p-6 border border-amber-200 shadow-sm space-y-4">
          <div>
            <h3 className="font-bold text-stone-900 flex items-center gap-2">
              <Lock className="w-4 h-4 text-amber-600" /> {t("privateHeading")}
            </h3>
            <p className="text-xs text-stone-500">{t("privateDesc")}</p>
          </div>

          <div>
            <label className="block text-xs font-medium text-stone-600 mb-1">{t("emailLabel")}</label>
            <input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder={t("emailExampleShort")}
              className="w-full px-3 py-2 border rounded-xl text-sm"
            />
          </div>

          <button type="submit" className="px-5 py-2.5 rounded-xl bg-green-700 hover:bg-green-800 text-white text-sm font-semibold">
            {t("saveProfile")}
          </button>
        </div>
      </form>

      {/* Labourer Skills & Experience */}
      {roles.includes("labourer") && (
        <form onSubmit={saveLabourer} className="rounded-2xl bg-white p-6 border border-stone-200 shadow-sm space-y-4">
          <h3 className="font-bold text-stone-900">{t("labourerSection")}</h3>
          <div className="grid sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-stone-600 mb-1">{t("skillsLabel")}</label>
              <input
                value={skills}
                onChange={(e) => setSkills(e.target.value)}
                placeholder={t("skillsExample")}
                className="w-full px-3 py-2 border rounded-xl text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-stone-600 mb-1">{t("experienceLabel")}</label>
              <input
                type="number"
                min="0"
                value={experienceYears}
                onChange={(e) => setExperienceYears(e.target.value)}
                className="w-full px-3 py-2 border rounded-xl text-sm"
              />
            </div>
          </div>
          <div className="grid grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-medium text-stone-600 mb-1">{t("dailyWageLabel")}</label>
              <input type="number" value={dailyWage} onChange={(e) => setDailyWage(e.target.value)} className="w-full px-3 py-2 border rounded-xl text-sm" />
            </div>
            <div>
              <label className="block text-xs font-medium text-stone-600 mb-1">{t("villageLabel")}</label>
              <input value={village} onChange={(e) => setVillage(e.target.value)} className="w-full px-3 py-2 border rounded-xl text-sm" />
            </div>
            <div>
              <label className="block text-xs font-medium text-stone-600 mb-1">{t("districtLabel")}</label>
              <input value={district} onChange={(e) => setDistrict(e.target.value)} className="w-full px-3 py-2 border rounded-xl text-sm" />
            </div>
          </div>
          <div className="grid sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-stone-600 mb-1">{t("availableFrom")}</label>
              <input type="time" required value={availableFrom} onChange={(e) => setAvailableFrom(e.target.value)} className="w-full px-3 py-2 border rounded-xl text-sm" />
            </div>
            <div>
              <label className="block text-xs font-medium text-stone-600 mb-1">{t("availableUntil")}</label>
              <input type="time" required value={availableUntil} onChange={(e) => setAvailableUntil(e.target.value)} className="w-full px-3 py-2 border rounded-xl text-sm" />
            </div>
          </div>
          <div>
            <label className="block text-xs font-medium text-stone-600 mb-1">{t("availabilityLabel")}</label>
            <div className="flex flex-wrap gap-2">
              <input
                type="date"
                min={new Date().toISOString().slice(0, 10)}
                value={availabilityDate}
                onChange={(e) => setAvailabilityDate(e.target.value)}
                className="px-3 py-2 border rounded-xl text-sm"
              />
              <button
                type="button"
                onClick={addAvailabilityDate}
                disabled={!availabilityDate || availabilityDates.includes(availabilityDate)}
                className="px-4 py-2 rounded-xl bg-stone-800 text-white text-sm font-semibold disabled:opacity-50"
              >
                {t("addDate")}
              </button>
            </div>
            {availabilityDates.length > 0 ? (
              <div className="flex flex-wrap gap-2 mt-3">
                {availabilityDates.map((date) => (
                  <span key={date} className="inline-flex items-center gap-1 px-2 py-1 rounded-full bg-green-50 text-green-800 text-xs border border-green-200">
                    {date}
                    <button
                      type="button"
                      onClick={() => setAvailabilityDates((dates) => dates.filter((item) => item !== date))}
                      className="font-bold hover:text-red-600"
                      aria-label={`${t("removeDate")} ${date}`}
                    >
                      ×
                    </button>
                  </span>
                ))}
              </div>
            ) : (
              <p className="text-xs text-stone-500 mt-2">{t("availabilityHelp")}</p>
            )}
          </div>
          <button type="submit" className="px-5 py-2.5 rounded-xl bg-green-700 hover:bg-green-800 text-white text-sm font-semibold">
            {t("saveLabourer")}
          </button>
        </form>
      )}

      {/* Machinery Owner Equipments */}
      {roles.includes("owner") && (
        <div className="rounded-2xl bg-white p-6 border border-stone-200 shadow-sm space-y-4">
          <h3 className="font-bold text-stone-900">{t("ownerSection")}</h3>
          <form onSubmit={addEquipment} className="grid sm:grid-cols-3 gap-3">
            <input required placeholder={t("equipmentNamePlaceholder")} value={machForm.title} onChange={(e) => setMachForm({ ...machForm, title: e.target.value })} className="px-3 py-2 border rounded-xl text-sm" />
            <input required placeholder={t("categoryPlaceholder")} value={machForm.category} onChange={(e) => setMachForm({ ...machForm, category: e.target.value })} className="px-3 py-2 border rounded-xl text-sm" />
            <input required type="number" placeholder={t("pricePerDayPlaceholder")} value={machForm.price_per_day} onChange={(e) => setMachForm({ ...machForm, price_per_day: e.target.value })} className="px-3 py-2 border rounded-xl text-sm" />
            <input placeholder={t("villageLabel")} value={machForm.village} onChange={(e) => setMachForm({ ...machForm, village: e.target.value })} className="px-3 py-2 border rounded-xl text-sm" />
            <input placeholder={t("districtLabel")} value={machForm.district} onChange={(e) => setMachForm({ ...machForm, district: e.target.value })} className="px-3 py-2 border rounded-xl text-sm" />
            <input aria-label={t("availableDate")} type="date" min={new Date().toISOString().slice(0, 10)} value={machForm.availability_date} onChange={(e) => setMachForm({ ...machForm, availability_date: e.target.value })} className="px-3 py-2 border rounded-xl text-sm" />
            <input aria-label={t("availableFrom")} required type="time" value={machForm.available_from} onChange={(e) => setMachForm({ ...machForm, available_from: e.target.value })} className="px-3 py-2 border rounded-xl text-sm" />
            <input aria-label={t("availableUntil")} required type="time" value={machForm.available_until} onChange={(e) => setMachForm({ ...machForm, available_until: e.target.value })} className="px-3 py-2 border rounded-xl text-sm" />
            <button type="submit" className="px-4 py-2 rounded-xl bg-green-700 text-white text-sm font-semibold flex items-center justify-center gap-1">
              <Plus className="w-4 h-4" /> {t("addEquipment")}
            </button>
          </form>

          {myMachinery.length === 0 ? (
            <p className="text-xs text-stone-500">{t("noEquipmentYet")}</p>
          ) : (
            <div className="space-y-2">
              {myMachinery.map((m) => (
                <div key={m.id} className="p-3 rounded-xl bg-stone-50 border border-stone-200 flex items-center justify-between">
                  <div>
                    <p className="font-semibold text-sm text-stone-900">{m.title} ({m.category})</p>
                    <p className="text-xs text-stone-500">₹{m.price_per_day}{t("perDay")} • {m.village || "—"}, {m.district || "—"} • {m.available_from?.slice(0, 5) || "08:00"}–{m.available_until?.slice(0, 5) || "17:00"}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => deleteEquipment(m.id)}
                    className="p-2 rounded-lg text-red-600 hover:bg-red-50"
                    aria-label={t("deleteEquipment")}
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
