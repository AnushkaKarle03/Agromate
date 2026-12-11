import React, { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { X, MapPin, Star, User as UserIcon } from "lucide-react";
import { apiFetch } from "../api/client";

export function PublicProfileModal({ userId, onClose }) {
  const { t } = useTranslation();
  const [profile, setProfile] = useState(null);
  const [err, setErr] = useState("");

  useEffect(() => {
    if (!userId) return;
    setProfile(null);
    setErr("");
    apiFetch(`/auth/users/${userId}/public`)
      .then((d) => setProfile(d.profile))
      .catch((e) => setErr(e.message));
  }, [userId]);

  if (!userId) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md rounded-2xl bg-white p-6 shadow-2xl border border-stone-200 space-y-4"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex justify-between items-start">
          <h3 className="font-bold text-lg text-stone-900">{t("publicProfileTitle")}</h3>
          <button onClick={onClose} className="p-1 rounded-lg text-stone-500 hover:bg-stone-100" aria-label={t("closeModal")}>
            <X className="w-5 h-5" />
          </button>
        </div>

        {err && <p className="text-sm text-red-600">{err}</p>}
        {!profile && !err && <p className="text-sm text-stone-500">{t("loadingProfile")}</p>}

        {profile && (
          <div className="space-y-4">
            <div className="flex items-center gap-4">
              {profile.profile_photo_url ? (
                <img src={profile.profile_photo_url} alt={profile.name} className="w-16 h-16 rounded-full object-cover border" />
              ) : (
                <div className="w-16 h-16 rounded-full bg-green-100 text-green-800 flex items-center justify-center font-bold text-xl">
                  {profile.name ? profile.name.charAt(0).toUpperCase() : <UserIcon className="w-6 h-6" />}
                </div>
              )}
              <div>
                <h4 className="font-bold text-stone-900 text-base">{profile.name}</h4>
                <div className="flex flex-wrap gap-1.5 mt-1">
                  {(profile.roles?.length ? profile.roles : [profile.role]).map((r) => (
                    <span key={r} className="px-2 py-0.5 rounded bg-green-100 text-green-800 text-xs font-bold uppercase">
                      {t(`role${r[0].toUpperCase()}${r.slice(1)}`, { defaultValue: r })}
                    </span>
                  ))}
                  {profile.age !== null && (
                    <span className="px-2 py-0.5 rounded bg-stone-100 text-stone-700 text-xs font-medium">
                      {t("ageLabel")}: {profile.age}
                    </span>
                  )}
                  {profile.gender && (
                    <span className="px-2 py-0.5 rounded bg-stone-100 text-stone-700 text-xs font-medium">
                      {t(profile.gender === "Prefer not to say" ? "genderPreferNot" : `gender${profile.gender}`, { defaultValue: profile.gender })}
                    </span>
                  )}
                </div>
              </div>
            </div>

            {profile.address && (
              <p className="text-xs text-stone-600 flex items-center gap-1.5">
                <MapPin className="w-4 h-4 text-green-700" /> {t("address")}: {profile.address}
              </p>
            )}
            {(profile.roles?.includes("farmer") || profile.role === "farmer") && profile.farm_address && (
              <p className="text-xs text-stone-600 flex items-center gap-1.5">
                <MapPin className="w-4 h-4 text-amber-600" /> {t("farmAddress")}: {profile.farm_address}
              </p>
            )}

            {(profile.roles?.includes("labourer") || profile.role === "labourer") && profile.labourer_profile && (
              <div className="p-3 rounded-xl bg-stone-50 border border-stone-200 space-y-2 text-xs">
                <div className="flex justify-between">
                  <span className="font-semibold">{t("experiencePrefix")} {profile.labourer_profile.experience_years || 0} {t("yrs")}</span>
                  <span className="font-bold text-green-700">₹{profile.labourer_profile.daily_wage}{t("perDay")}</span>
                </div>
                <div className="flex flex-wrap gap-1">
                  {(profile.labourer_profile.skills || []).map((s) => (
                    <span key={s} className="px-2 py-0.5 rounded-full bg-green-100 text-green-800 font-medium">{s}</span>
                  ))}
                </div>
                <p className="text-amber-600 flex items-center gap-1">
                  <Star className="w-3.5 h-3.5 fill-amber-500" /> {t("ratingPrefix")} {profile.labourer_profile.avg_rating || t("newBadge")}
                </p>
                <p className="text-stone-600">
                  {t("availableOn")}: {profile.labourer_profile.availability_dates?.length
                    ? profile.labourer_profile.availability_dates.join(", ")
                    : t("availableAnyDay")}
                </p>
              </div>
            )}

            {(profile.roles?.includes("owner") || profile.role === "owner") && profile.machinery && profile.machinery.length > 0 && (
              <div className="p-3 rounded-xl bg-stone-50 border border-stone-200 space-y-1.5 text-xs">
                <p className="font-semibold text-stone-800">{t("listedEquipmentsTitle")}</p>
                {profile.machinery.map((m) => (
                  <p key={m.id} className="text-stone-600">• {m.title} ({m.category}) — ₹{m.price_per_day}{t("perDay")}</p>
                ))}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
