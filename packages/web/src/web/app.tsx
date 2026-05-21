import { Route, Switch, useLocation } from "wouter";
import { PillNav } from "./components/pill-nav";
import { ProtectedRoute } from "./components/protected-route";
import { AdminProtectedRoute } from "./components/admin-protected-route";
import { PartnerProtectedRoute } from "./components/partner-protected-route";

import LandingPage from "./pages/index";
import ComparePage from "./pages/compare";
import UploadPage from "./pages/upload";
import GenericsPage from "./pages/generics";
import DashboardPage from "./pages/dashboard";
import ProfilePage from "./pages/profile";
import SignInPage from "./pages/sign-in";
import SignUpPage from "./pages/sign-up";

// Admin portal
import AdminOverviewPage from "./pages/admin/index";
import AdminConsumersPage from "./pages/admin/consumers";
import AdminOwnersPage from "./pages/admin/owners";
import AdminPharmaciesPage from "./pages/admin/pharmacies";
import AdminInventoryPage from "./pages/admin/inventory";

// Partner portal
import PartnerLandingPage from "./pages/partner/index";
import PartnerLoginPage from "./pages/partner/login";
import PartnerDashboardPage from "./pages/partner/dashboard";
import PartnerInventoryPage from "./pages/partner/inventory";
import PartnerAnalyticsPage from "./pages/partner/analytics";
import PartnerSettingsPage from "./pages/partner/settings";
import PartnerOrdersPage from "./pages/partner/orders";

export default function App() {
  const [loc] = useLocation();
  const isPartner = loc.startsWith("/partner");
  const isAdmin = loc.startsWith("/admin");

  return (
    <>
      {!isPartner && !isAdmin && <PillNav />}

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

          {/* ── Admin portal routes — ALL guarded by AdminProtectedRoute ── */}
          <Route path="/admin">
            <AdminProtectedRoute><AdminOverviewPage /></AdminProtectedRoute>
          </Route>
          <Route path="/admin/consumers">
            <AdminProtectedRoute><AdminConsumersPage /></AdminProtectedRoute>
          </Route>
          <Route path="/admin/owners">
            <AdminProtectedRoute><AdminOwnersPage /></AdminProtectedRoute>
          </Route>
          <Route path="/admin/pharmacies">
            <AdminProtectedRoute><AdminPharmaciesPage /></AdminProtectedRoute>
          </Route>
          <Route path="/admin/inventory">
            <AdminProtectedRoute><AdminInventoryPage /></AdminProtectedRoute>
          </Route>

          {/* ── Partner portal routes ── */}
          <Route path="/partner" component={PartnerLandingPage} />
          <Route path="/partner/login" component={PartnerLoginPage} />
          <Route path="/partner/register" component={PartnerLoginPage} />
          <Route path="/partner/dashboard">
            <PartnerProtectedRoute><PartnerDashboardPage /></PartnerProtectedRoute>
          </Route>
          <Route path="/partner/inventory">
            <PartnerProtectedRoute><PartnerInventoryPage /></PartnerProtectedRoute>
          </Route>
          <Route path="/partner/orders">
            <PartnerProtectedRoute><PartnerOrdersPage /></PartnerProtectedRoute>
          </Route>
          <Route path="/partner/analytics">
            <PartnerProtectedRoute><PartnerAnalyticsPage /></PartnerProtectedRoute>
          </Route>
          <Route path="/partner/settings">
            <PartnerProtectedRoute><PartnerSettingsPage /></PartnerProtectedRoute>
          </Route>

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
