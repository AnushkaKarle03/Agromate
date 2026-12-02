import React, { useState } from "react";
import { X, Phone, Lock, User, ShieldCheck, Mail } from "lucide-react";
import { apiFetch } from "../api/client";
import { useAuth } from "../context/AuthContext";

const PHONE_REGEX = /^\d{10}$/;
const PASSWORD_REGEX = /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[^A-Za-z0-9]).{8,}$/;
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const NAME_REGEX = /^[A-Za-z\s]{2,120}$/;

export function AuthModal() {
  const { authModalOpen, closeAuthModal, loginSuccess } = useAuth();
  const [mode, setMode] = useState("login"); // 'login' | 'register'
  const [channel, setChannel] = useState("sms"); // 'sms' | 'email'
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [role, setRole] = useState("farmer");
  const [otp, setOtp] = useState("");
  const [otpSent, setOtpSent] = useState(false);
  const [devOtpHint, setDevOtpHint] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  if (!authModalOpen) return null;

  const resetOtp = () => {
    setOtp("");
    setOtpSent(false);
    setDevOtpHint("");
    setError("");
  };

  const validateContact = () => {
    if (channel === "sms" && !PHONE_REGEX.test(phone.trim())) {
      return "Phone number must be exactly 10 digits.";
    }
    if (channel === "email" && !EMAIL_REGEX.test(email.trim())) {
      return "Please enter a valid email address.";
    }
    return null;
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");

    if (mode === "register" && !NAME_REGEX.test(name.trim())) {
      setError("Name must contain only letters and spaces (min 2 characters).");
      return;
    }

    const contactErr = validateContact();
    if (contactErr) {
      setError(contactErr);
      return;
    }

    if (mode === "register" && !PASSWORD_REGEX.test(password)) {
      setError("Password needs 8+ chars, 1 uppercase, 1 lowercase, 1 number & 1 special character.");
      return;
    }

    const contactPayload =
      channel === "sms"
        ? { channel: "sms", phone: phone.trim() }
        : { channel: "email", email: email.trim().toLowerCase() };

    setBusy(true);
    try {
      if (!otpSent) {
        const data = await apiFetch("/auth/request-otp", {
          method: "POST",
          body: JSON.stringify({ ...contactPayload, purpose: mode }),
        });
        setOtpSent(true);
        setDevOtpHint(
          `OTP sent to your ${channel === "sms" ? "phone number" : "email"}. Please check your device.`
        );
      } else if (mode === "register") {
        const data = await apiFetch("/auth/register", {
          method: "POST",
          body: JSON.stringify({ ...contactPayload, name, password, role, otp }),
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
                {mode === "login" ? "Verify & Sign In" : "Verify & Create Account"}
              </h2>
              <p className="text-xs text-stone-500">Choose Phone (SMS) or Email for OTP verification</p>
            </div>
          </div>
          <button
            onClick={closeAuthModal}
            className="rounded-lg p-1.5 text-stone-500 hover:bg-stone-100"
            aria-label="Close modal"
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
            Login
          </button>
          <button
            type="button"
            onClick={() => { setMode("register"); resetOtp(); }}
            className={`py-2 text-sm font-semibold rounded-lg transition ${
              mode === "register" ? "bg-white text-green-800 shadow-sm" : "text-stone-600"
            }`}
          >
            Register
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
            <Phone className="w-3.5 h-3.5" /> Phone (SMS OTP)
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
            <Mail className="w-3.5 h-3.5" /> Email (Email OTP)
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
                <label className="block text-xs font-medium text-stone-700 mb-1">Full Name</label>
                <div className="relative">
                  <User className="w-4 h-4 text-stone-400 absolute left-3 top-3" />
                  <input
                    type="text"
                    required
                    disabled={otpSent}
                    value={name}
                    onChange={(e) => setName(e.target.value.replace(/[^A-Za-z\s]/g, ""))}
                    placeholder="e.g. Ramesh Patil"
                    className="w-full pl-9 pr-3 py-2.5 border border-stone-300 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-green-600 disabled:bg-stone-100"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-stone-700 mb-1">Role</label>
                <div className="grid grid-cols-3 gap-2">
                  {[
                    { id: "farmer", label: "Farmer" },
                    { id: "labourer", label: "Labourer" },
                    { id: "owner", label: "Machine Owner" },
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
            </>
          )}

          {channel === "sms" ? (
            <div>
              <label className="block text-xs font-medium text-stone-700 mb-1">Phone Number (10 digits)</label>
              <div className="relative">
                <Phone className="w-4 h-4 text-stone-400 absolute left-3 top-3" />
                <input
                  type="tel"
                  required
                  disabled={otpSent}
                  maxLength={10}
                  value={phone}
                  onChange={(e) => setPhone(e.target.value.replace(/\D/g, "").slice(0, 10))}
                  placeholder="e.g. 9000000001"
                  className="w-full pl-9 pr-3 py-2.5 border border-stone-300 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-green-600 disabled:bg-stone-100"
                />
              </div>
            </div>
          ) : (
            <div>
              <label className="block text-xs font-medium text-stone-700 mb-1">Email Address</label>
              <div className="relative">
                <Mail className="w-4 h-4 text-stone-400 absolute left-3 top-3" />
                <input
                  type="email"
                  required
                  disabled={otpSent}
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="e.g. ramesh@example.com"
                  className="w-full pl-9 pr-3 py-2.5 border border-stone-300 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-green-600 disabled:bg-stone-100"
                />
              </div>
            </div>
          )}

          {mode === "register" && (
            <div>
              <label className="block text-xs font-medium text-stone-700 mb-1">Password</label>
              <div className="relative">
                <Lock className="w-4 h-4 text-stone-400 absolute left-3 top-3" />
                <input
                  type="password"
                  required
                  disabled={otpSent}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Min 8 chars, A-Z, a-z, 0-9, @#$..."
                  className="w-full pl-9 pr-3 py-2.5 border border-stone-300 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-green-600 disabled:bg-stone-100"
                />
              </div>
            </div>
          )}

          {otpSent && (
            <div>
              <div className="flex justify-between items-center mb-1">
                <label className="block text-xs font-medium text-stone-700">Enter 6-digit OTP</label>
                <button type="button" onClick={resetOtp} className="text-xs text-green-700 hover:underline">
                  Change {channel === "sms" ? "Phone" : "Email"}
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
                  placeholder="123456"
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
              ? "Please wait..."
              : !otpSent
              ? `Send OTP via ${channel === "sms" ? "SMS" : "Email"}`
              : mode === "register"
              ? "Verify OTP & Create Account"
              : "Verify OTP & Sign In"}
          </button>
        </form>

        {mode === "login" && (
          <div className="mt-4 pt-3 border-t border-stone-200 text-xs text-stone-500">
            <p className="font-semibold text-stone-700 mb-1">Quick Demo Sign-In:</p>
            <div className="flex flex-wrap gap-1.5">
              {[
                { label: "Farmer", phone: "9000000001" },
                { label: "Labourer", phone: "9000000002" },
                { label: "Owner", phone: "9000000004" },
                { label: "Admin", phone: "9000000000" },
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
