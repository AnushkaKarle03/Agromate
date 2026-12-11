import React, { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { AuthProvider, useAuth } from "./context/AuthContext";
import { Navbar } from "./components/Navbar";
import { AuthModal } from "./components/AuthModal";
import { OverviewPage } from "./components/OverviewPage";
import { MarketplacePage } from "./components/MarketplacePage";
import { NotificationsPage } from "./components/NotificationsPage";
import { BookingsPage } from "./components/BookingsPage";
import { ProfilePage } from "./components/ProfilePage";
import { AdminPage } from "./components/AdminPage";

function Shell() {
  const { t } = useTranslation();
  const { user, authModalOpen } = useAuth();
  const [activeTab, setActiveTab] = useState("overview");

  useEffect(() => {
    if (user && user.role !== "admin" && !user.dob && !user.address && !user.gender) {
      setActiveTab("profile");
    }
  }, [user?.id]);

  const tabs = [
    { id: "overview", label: t("overview") },
    { id: "marketplace", label: `${t("findLabour")} / ${t("jobs")}` },
    ...(user
      ? [
          { id: "notifications", label: t("notificationsTitle") },
          { id: "bookings", label: t("bookings") },
          { id: "profile", label: t("myProfile") },
        ]
      : []),
    ...(user?.role === "admin" ? [{ id: "admin", label: t("adminPanel") }] : []),
  ];

  return (
    <div className="min-h-screen flex flex-col bg-stone-50">
      {/* Main content blurs when AuthModal is open */}
      <div className={`flex-1 flex flex-col transition duration-200 ${authModalOpen ? "blur-sm pointer-events-none select-none" : ""}`}>
        <Navbar activeTab={activeTab} setActiveTab={setActiveTab} />

        {/* Sub-navigation bar */}
        <nav className="bg-white border-b border-stone-200">
          <div className="max-w-7xl mx-auto px-4 flex gap-1 overflow-x-auto py-2">
            {tabs.map((tab) => (
              <button
                key={tab.id}
                onClick={() => setActiveTab(tab.id)}
                className={`px-4 py-2 rounded-xl text-sm font-semibold whitespace-nowrap transition ${
                  activeTab === tab.id
                    ? "bg-green-100 text-green-900"
                    : "text-stone-600 hover:bg-stone-100"
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </nav>

        <main className="flex-1 max-w-7xl w-full mx-auto px-4 py-6">
          {activeTab === "overview" && <OverviewPage setActiveTab={setActiveTab} />}
          {activeTab === "marketplace" && <MarketplacePage />}
          {activeTab === "notifications" && user && <NotificationsPage />}
          {activeTab === "bookings" && user && <BookingsPage />}
          {activeTab === "profile" && user && <ProfilePage />}
          {activeTab === "admin" && user?.role === "admin" && <AdminPage />}
        </main>

        <footer className="bg-stone-900 text-stone-400 text-xs text-center py-4">
          {t("footerText")}
        </footer>
      </div>

      <AuthModal />
    </div>
  );
}

export default function App() {
  return (
    <AuthProvider>
      <Shell />
    </AuthProvider>
  );
}
