import { Route, Switch, useLocation } from "wouter";
import { PillNav } from "./components/pill-nav";
import { ProtectedRoute } from "./components/protected-route";

import LandingPage from "./pages/index";
import ComparePage from "./pages/compare";
import UploadPage from "./pages/upload";
import GenericsPage from "./pages/generics";
import DashboardPage from "./pages/dashboard";
import ProfilePage from "./pages/profile";
import SignInPage from "./pages/sign-in";
import SignUpPage from "./pages/sign-up";

// Partner portal
import PartnerLandingPage from "./pages/partner/index";
import PartnerLoginPage from "./pages/partner/login";
import PartnerDashboardPage from "./pages/partner/dashboard";
import PartnerInventoryPage from "./pages/partner/inventory";
import PartnerAnalyticsPage from "./pages/partner/analytics";
import PartnerSettingsPage from "./pages/partner/settings";

export default function App() {
  const [loc] = useLocation();
  const isPartner = loc.startsWith("/partner");

  return (
    <>
      {!isPartner && <PillNav />}
      <main>
        <Switch>
          {/* ── Consumer routes ── */}
          <Route path="/" component={LandingPage} />
          <Route path="/compare">
            <ProtectedRoute><ComparePage /></ProtectedRoute>
          </Route>
          <Route path="/upload">
            <ProtectedRoute><UploadPage /></ProtectedRoute>
          </Route>
          <Route path="/pharmacies">{() => { window.location.replace("/compare"); return null; }}</Route>
          <Route path="/generics">
            <ProtectedRoute><GenericsPage /></ProtectedRoute>
          </Route>
          <Route path="/dashboard">
            <ProtectedRoute><DashboardPage /></ProtectedRoute>
          </Route>
          <Route path="/profile">
            <ProtectedRoute>
              <ProfilePage />
            </ProtectedRoute>
          </Route>
          <Route path="/sign-in" component={SignInPage} />
          <Route path="/sign-up" component={SignUpPage} />

          {/* ── Partner portal routes ── */}
          <Route path="/partner" component={PartnerLandingPage} />
          <Route path="/partner/login" component={PartnerLoginPage} />
          <Route path="/partner/register" component={PartnerLoginPage} />
          <Route path="/partner/dashboard" component={PartnerDashboardPage} />
          <Route path="/partner/inventory" component={PartnerInventoryPage} />
          <Route path="/partner/analytics" component={PartnerAnalyticsPage} />
          <Route path="/partner/settings" component={PartnerSettingsPage} />

          {/* ── 404 ── */}
          <Route>
            <div style={{ minHeight: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
              <div style={{ textAlign: 'center' }}>
                <div style={{ fontSize: '80px', marginBottom: '24px', opacity: 0.3 }}>404</div>
                <h1 style={{ fontSize: '28px', fontWeight: 900, letterSpacing: '-0.03em', marginBottom: '8px' }}>Page not found</h1>
                <p style={{ color: 'var(--muted)' }}>The page you're looking for doesn't exist.</p>
              </div>
            </div>
          </Route>
        </Switch>
      </main>
    </>
  );
}
