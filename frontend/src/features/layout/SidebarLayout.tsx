import type { ReactNode } from "react";
import type { NavTabId, SettingsData } from "../../api/types";

export interface NavItemConfig {
  id: NavTabId;
  label: string;
  subtitle: string;
  count?: number;
}

interface SidebarLayoutProps {
  navItems: NavItemConfig[];
  activeTab: NavTabId;
  onSelectTab: (id: NavTabId) => void;
  settings: SettingsData | null;
  backendHealthy: boolean;
  children: ReactNode;
}

export function SidebarLayout({
  navItems,
  activeTab,
  onSelectTab,
  settings,
  backendHealthy,
  children,
}: SidebarLayoutProps) {
  const currentItem = navItems.find((item) => item.id === activeTab) || navItems[0];
  const modeLabel = settings?.mode || "DRY-RUN";

  return (
    <div className="fr-shell">
      <aside className="fr-sidebar">
        <div className="fr-brand">
          <div className="fr-brand-row">
            <div className="fr-brand-mark">FR</div>
            <h1 className="fr-brand-title">FounderReach AI</h1>
          </div>
          <p className="fr-brand-tagline">
            Find the right founders. Start meaningful conversations.
          </p>
        </div>

        <nav className="fr-nav" aria-label="Main navigation">
          {navItems.map((item, idx) => (
            <button
              key={item.id}
              type="button"
              className={`fr-nav-item ${activeTab === item.id ? "active" : ""}`}
              onClick={() => onSelectTab(item.id)}
            >
              <span className="fr-nav-left">
                <span className="fr-nav-num">{idx + 1}.</span>
                <span>{item.label}</span>
              </span>
              {typeof item.count === "number" && (
                <span className="fr-nav-count">{item.count}</span>
              )}
            </button>
          ))}
        </nav>

        <div className="fr-sidebar-footer">
          <div className="fr-safety-chip">Test-Send Only Active</div>
          <div>
            Live SMTP &amp; Gmail network delivery are disabled. Zero paid API keys required.
          </div>
        </div>
      </aside>

      <div className="fr-main">
        <header className="fr-topbar">
          <div>
            <h2 className="fr-topbar-title">{currentItem.label}</h2>
            <p className="fr-topbar-sub">{currentItem.subtitle}</p>
          </div>
          <div className="fr-topbar-badges">
            <span className={`fr-pill ${backendHealthy ? "fr-pill-green" : "fr-pill-rose"}`}>
              {backendHealthy ? "API Online" : "API Offline"}
            </span>
            <span className="fr-pill fr-pill-green">TEST-SEND ONLY</span>
            <span className={`fr-pill ${modeLabel === "TEST-ONLY" ? "fr-pill-violet" : "fr-pill-amber"}`}>
              Mode: {modeLabel}
            </span>
            <span className="fr-pill">
              AI: {settings && (settings.groq_keys_count > 0 || settings.gemini_keys_count > 0) ? "Optional Cloud + Local" : "Deterministic Local"}
            </span>
          </div>
        </header>

        <main className="fr-content">{children}</main>
      </div>
    </div>
  );
}
