import React, { createContext, useContext, useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { apiFetch } from "../api/client";

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const { i18n } = useTranslation();
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [authModalMode, setAuthModalMode] = useState("login");

  const applyUserLanguage = (u) => {
    if (u?.preferred_language) {
      i18n.changeLanguage(u.preferred_language);
      localStorage.setItem("agromate_lang", u.preferred_language);
    }
  };

  const refreshUser = async () => {
    const token = localStorage.getItem("agromate_token");
    if (!token) {
      setUser(null);
      setLoading(false);
      return;
    }
    try {
      const data = await apiFetch("/auth/me");
      setUser(data.user);
      applyUserLanguage(data.user);
    } catch {
      setUser(null);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    refreshUser();
  }, []);

  useEffect(() => {
    const handleAuthExpired = () => {
      localStorage.removeItem("agromate_token");
      setUser(null);
      setAuthModalMode("login");
      setAuthModalOpen(true);
    };
    window.addEventListener("agromate:auth-expired", handleAuthExpired);
    return () => window.removeEventListener("agromate:auth-expired", handleAuthExpired);
  }, []);

  const loginSuccess = (token, userData) => {
    localStorage.setItem("agromate_token", token);
    setUser(userData);
    applyUserLanguage(userData);
    setAuthModalOpen(false);
  };

  const logout = () => {
    localStorage.removeItem("agromate_token");
    setUser(null);
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        loading,
        authModalOpen,
        authModalMode,
        openAuthModal: (mode = "login") => {
          setAuthModalMode(mode);
          setAuthModalOpen(true);
        },
        closeAuthModal: () => setAuthModalOpen(false),
        loginSuccess,
        logout,
        refreshUser,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  return useContext(AuthContext);
}
