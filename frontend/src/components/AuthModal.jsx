import React, { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { X, Phone, Lock, User, ShieldCheck, Mail, Calendar } from "lucide-react";
import { apiFetch } from "../api/client";
import { useAuth } from "../context/AuthContext";

const PHONE_REGEX = /^\d{10}$/;
const PASSWORD_REGEX = /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[^A-Za-z0-9]).{8,}$/;
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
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

export function AuthModal() {
  const { t, i18n } = useTranslation();
  const { authModalOpen, authModalMode, closeAuthModal, loginSuccess } = useAuth();
  const [mode, setMode] = useState(authModalMode || "login");
  const [channel, setChannel] = useState("sms");
  const [name, setName] = useState("");
  const [dob, setDob] = useState("");
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
  const [preferredLanguage, setPreferredLanguage] = useState(i18n.language || "en");
  const [password, setPassword] = useState("");
  const [role, setRole] = useState("farmer");
  const [otp, setOtp] = useState("");
  const [otpSent, setOtpSent] = useState(false);
  const [devOtpHint, setDevOtpHint] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (authModalOpen) {
      setMode(authModalMode || "login");
      setError("");
    }
  }, [authModalOpen, authModalMode]);

  if (!authModalOpen) return null;

  const maxDob14 = getMaxDobFor14();

  const resetOtp = () => {
    setOtp("");
    setOtpSent(false);
    setDevOtpHint("");
    setError("");
  };

  const handleLangChange = (lang) => {
    setPreferredLanguage(lang);
    i18n.changeLanguage(lang);
    localStorage.setItem("agromate_lang", lang);
  };

  const validateContact = () => {
    if (mode === "register" || channel === "sms") {
      if (!PHONE_REGEX.test(phone.trim())) {
        return t("phoneMustBe10Digits");
      }
    }
    if (channel === "email" && !EMAIL_REGEX.test(email.trim())) {
      return t("validEmailRequired");
    }
    return null;
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");

    if (mode === "register") {
      if (!NAME_REGEX.test(name.trim())) {
        setError(t("nameLettersRequired"));
        return;
      }
      const age = computeAge(dob);
      if (age === null || age < 14) {
        setError(t("ageMustBe14"));
        return;
      }
    }

    const contactErr = validateContact();
    if (contactErr) {
      setError(contactErr);
      return;
    }

    if (mode === "register" && !PASSWORD_REGEX.test(password)) {
      setError(t("passwordRequirements"));
      return;
    }

    const contactPayload =
      channel === "sms"
        ? { channel: "sms", phone: phone.trim() }
        : { channel: "email", email: email.trim().toLowerCase() };

    setBusy(true);
    try {
      if (!otpSent) {
        await apiFetch("/auth/request-otp", {
          method: "POST",
          body: JSON.stringify({ ...contactPayload, purpose: mode }),
        });
        setOtpSent(true);
        setDevOtpHint(t(channel === "sms" ? "otpSentPhone" : "otpSentEmail"));
      } else if (mode === "register") {
        const data = await apiFetch("/auth/register", {
          method: "POST",
          body: JSON.stringify({
            ...contactPayload,
            name: name.trim(),
            dob,
            phone: phone.trim(),
            preferred_language: preferredLanguage,
            password,
            role,
            otp,
          }),
        });
        loginSuccess(data.token, data.user);
      } else {
        const data = await apiFetch("/auth/verify-otp", {
          method: "POST",
          body: JSON.stringify({ ...contactPayload, otp }),
        });
        loginSuccess(data.token, data.user);
      }
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  const quickDemoLogin = async (demoPhone) => {
    setError("");
    setBusy(true);
    try {
      const data = await apiFetch("/auth/login", {
        method: "POST",
        body: JSON.stringify({ channel: "sms", phone: demoPhone, password: "Demo@123" }),
      });
      loginSuccess(data.token, data.user);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-md p-4"
      onClick={closeAuthModal}
    >
      <div
        className="w-full max-w-md rounded-2xl bg-white p-6 shadow-2xl border border-stone-200 max-h-[90vh] overflow-y-auto"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between mb-4">
          <div className="flex items-center gap-2">
            <div className="h-9 w-9 rounded-xl bg-green-700 text-white flex items-center justify-center font-bold">
              A
            </div>
            <div>
              <h2 className="text-lg font-bold text-stone-900">
                {mode === "login" ? t("verifySignIn") : t("verifyCreateAccount")}
              </h2>
              <p className="text-xs text-stone-500">{t("chooseOtpSubtitle")}</p>
            </div>
          </div>
          <button
            onClick={closeAuthModal}
            className="rounded-lg p-1.5 text-stone-500 hover:bg-stone-100"
            aria-label={t("closeModal")}
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Login / Register Tabs */}
        <div className="grid grid-cols-2 gap-2 bg-stone-100 p-1 rounded-xl mb-4">
          <button
            type="button"
            onClick={() => { setMode("login"); resetOtp(); }}
            className={`py-2 text-sm font-semibold rounded-lg transition ${
              mode === "login" ? "bg-white text-green-800 shadow-sm" : "text-stone-600"
            }`}
          >
            {t("loginTab")}
          </button>
          <button
            type="button"
            onClick={() => { setMode("register"); resetOtp(); }}
            className={`py-2 text-sm font-semibold rounded-lg transition ${
              mode === "register" ? "bg-white text-green-800 shadow-sm" : "text-stone-600"
            }`}
          >
            {t("registerTab")}
          </button>
        </div>

        {/* Choose Phone (SMS) or Email OTP */}
        <div className="grid grid-cols-2 gap-2 mb-4">
          <button
            type="button"
            onClick={() => { setChannel("sms"); resetOtp(); }}
            className={`py-2 px-3 rounded-xl border text-xs font-semibold flex items-center justify-center gap-1.5 ${
              channel === "sms"
                ? "bg-green-50 border-green-600 text-green-800"
                : "border-stone-300 text-stone-600"
            }`}
          >
            <Phone className="w-3.5 h-3.5" /> {t("phoneOtpOption")}
          </button>
          <button
            type="button"
            onClick={() => { setChannel("email"); resetOtp(); }}
            className={`py-2 px-3 rounded-xl border text-xs font-semibold flex items-center justify-center gap-1.5 ${
              channel === "email"
                ? "bg-green-50 border-green-600 text-green-800"
                : "border-stone-300 text-stone-600"
            }`}
          >
            <Mail className="w-3.5 h-3.5" /> {t("emailOtpOption")}
          </button>
        </div>

        {error && (
          <div className="mb-3 rounded-lg bg-red-50 border border-red-200 px-3 py-2 text-sm text-red-700">
            {error}
          </div>
        )}
        {devOtpHint && (
          <div className="mb-3 rounded-lg bg-amber-50 border border-amber-200 px-3 py-2 text-sm text-amber-800 font-medium">
            {devOtpHint}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-3">
          {mode === "register" && (
            <>
              <div>
                <label className="block text-xs font-medium text-stone-700 mb-1">{t("fullName")}</label>
                <div className="relative">
                  <User className="w-4 h-4 text-stone-400 absolute left-3 top-3" />
                  <input
                    type="text"
                    required
                    disabled={otpSent}
                    value={name}
                    onChange={(e) => setName(e.target.value.replace(/[^\p{L}\p{M}\s]/gu, ""))}
                    placeholder={t("nameExample")}
                    className="w-full pl-9 pr-3 py-2.5 border border-stone-300 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-green-600 disabled:bg-stone-100"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-stone-700 mb-1">{t("dob")} ({t("registrationAgeHint")})</label>
                <div className="relative">
                  <Calendar className="w-4 h-4 text-stone-400 absolute left-3 top-3" />
                  <input
                    type="date"
                    required
                    disabled={otpSent}
                    max={maxDob14}
                    value={dob}
                    onChange={(e) => setDob(e.target.value)}
                    className="w-full pl-9 pr-3 py-2.5 border border-stone-300 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-green-600 disabled:bg-stone-100"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-stone-700 mb-1">{t("roleLabel")}</label>
                <div className="grid grid-cols-3 gap-2">
                  {[
                    { id: "farmer", label: t("roleFarmer") },
                    { id: "labourer", label: t("roleLabourer") },
                    { id: "owner", label: t("roleOwner") },
                  ].map((r) => (
                    <button
                      key={r.id}
                      type="button"
                      disabled={otpSent}
                      onClick={() => setRole(r.id)}
                      className={`py-2 px-2 rounded-xl border text-xs font-semibold ${
                        role === r.id
                          ? "bg-green-700 text-white border-green-700"
                          : "bg-white text-stone-700 border-stone-300"
                      }`}
                    >
                      {r.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Private Information Section */}
              <div className="p-3 rounded-xl bg-stone-50 border border-stone-200 space-y-2.5">
                <p className="text-xs font-bold text-stone-700 flex items-center gap-1">
                  <Lock className="w-3.5 h-3.5 text-amber-600" /> {t("privateInformation")}
                </p>
                <div>
                  <label className="block text-xs font-medium text-stone-600 mb-1">{t("phoneLabel")}</label>
                  <input
                    type="tel"
                    inputMode="numeric"
                    maxLength={10}
                    required
                    disabled={otpSent}
                    value={phone}
                    onChange={(e) => setPhone(e.target.value.replace(/\D/g, "").slice(0, 10))}
                    placeholder={t("phoneExample")}
                    className="w-full px-3 py-2 border border-stone-300 rounded-xl text-sm bg-white disabled:bg-stone-100"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-stone-600 mb-1">{t("preferredLanguage")}</label>
                  <select
                    disabled={otpSent}
                    value={preferredLanguage}
                    onChange={(e) => handleLangChange(e.target.value)}
                    className="w-full px-3 py-2 border border-stone-300 rounded-xl text-sm bg-white disabled:bg-stone-100"
                  >
                    <option value="en">English</option>
                    <option value="hi">हिंदी (Hindi)</option>
                    <option value="mr">मराठी (Marathi)</option>
                  </select>
                </div>
              </div>
            </>
          )}

          {mode === "login" && channel === "sms" && (
            <div>
              <label className="block text-xs font-medium text-stone-700 mb-1">{t("phoneLabel")}</label>
              <div className="relative">
                <Phone className="w-4 h-4 text-stone-400 absolute left-3 top-3" />
                <input
                  type="tel"
                  inputMode="numeric"
                  required
                  disabled={otpSent}
                  maxLength={10}
                  value={phone}
                  onChange={(e) => setPhone(e.target.value.replace(/\D/g, "").slice(0, 10))}
                  placeholder="9000000001"
                  className="w-full pl-9 pr-3 py-2.5 border border-stone-300 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-green-600 disabled:bg-stone-100"
                />
              </div>
            </div>
          )}

          {channel === "email" && (
            <div>
              <label className="block text-xs font-medium text-stone-700 mb-1">{t("emailLabel")}</label>
              <div className="relative">
                <Mail className="w-4 h-4 text-stone-400 absolute left-3 top-3" />
                <input
                  type="email"
                  required
                  disabled={otpSent}
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder={t("emailExample")}
                  className="w-full pl-9 pr-3 py-2.5 border border-stone-300 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-green-600 disabled:bg-stone-100"
                />
              </div>
            </div>
          )}

          {mode === "register" && (
            <div>
              <label className="block text-xs font-medium text-stone-700 mb-1">{t("passwordLabel")}</label>
              <div className="relative">
                <Lock className="w-4 h-4 text-stone-400 absolute left-3 top-3" />
                <input
                  type="password"
                  required
                  disabled={otpSent}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder={t("passwordExample")}
                  className="w-full pl-9 pr-3 py-2.5 border border-stone-300 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-green-600 disabled:bg-stone-100"
                />
              </div>
            </div>
          )}

          {otpSent && (
            <div>
              <div className="flex justify-between items-center mb-1">
                <label className="block text-xs font-medium text-stone-700">{t("enterOtpLabel")}</label>
                <button type="button" onClick={resetOtp} className="text-xs text-green-700 hover:underline">
                  {t("changeBtn")}
                </button>
              </div>
              <div className="relative">
                <ShieldCheck className="w-4 h-4 text-stone-400 absolute left-3 top-3" />
                <input
                  type="text"
                  required
                  maxLength={6}
                  value={otp}
                  onChange={(e) => setOtp(e.target.value.replace(/\D/g, "").slice(0, 6))}
                  placeholder={t("otpExample")}
                  className="w-full pl-9 pr-3 py-2.5 border border-stone-300 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-green-600"
                />
              </div>
            </div>
          )}

          <button
            type="submit"
            disabled={busy}
            className="w-full py-3 rounded-xl bg-green-700 hover:bg-green-800 text-white font-semibold text-sm transition disabled:opacity-50"
          >
            {busy
              ? t("pleaseWait")
              : !otpSent
              ? channel === "sms"
                ? t("sendOtpSms")
                : t("sendOtpEmail")
              : mode === "register"
              ? t("verifyCreateBtn")
              : t("verifySignInBtn")}
          </button>
        </form>

        {mode === "login" && (
          <div className="mt-4 pt-3 border-t border-stone-200 text-xs text-stone-500">
            <p className="font-semibold text-stone-700 mb-1">{t("quickDemoSignIn")}</p>
            <div className="flex flex-wrap gap-1.5">
              {[
                { label: t("roleFarmer"), phone: "9000000001" },
                { label: t("roleLabourer"), phone: "9000000002" },
                { label: t("roleOwner"), phone: "9000000004" },
                { label: t("adminRole"), phone: "9000000000" },
              ].map((d) => (
                <button
                  key={d.phone}
                  type="button"
                  onClick={() => quickDemoLogin(d.phone)}
                  className="px-2 py-1 rounded bg-stone-100 hover:bg-stone-200 text-stone-700 font-medium"
                >
                  {d.label}: {d.phone}
                </button>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
