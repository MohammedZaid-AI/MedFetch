import { Route, Switch } from "wouter";
import { PillNav } from "./components/pill-nav";
import { ProtectedRoute } from "./components/protected-route";

import LandingPage from "./pages/index";
import ComparePage from "./pages/compare";
import UploadPage from "./pages/upload";
import PharmaciesPage from "./pages/pharmacies";
import GenericsPage from "./pages/generics";
import DashboardPage from "./pages/dashboard";
import ProfilePage from "./pages/profile";
import SignInPage from "./pages/sign-in";
import SignUpPage from "./pages/sign-up";

export default function App() {
  return (
    <>
      <PillNav />
      <main>
        <Switch>
          <Route path="/" component={LandingPage} />
          <Route path="/compare" component={ComparePage} />
          <Route path="/upload" component={UploadPage} />
          <Route path="/pharmacies" component={PharmaciesPage} />
          <Route path="/generics" component={GenericsPage} />
          <Route path="/dashboard" component={DashboardPage} />
          <Route path="/profile">
            <ProtectedRoute>
              <ProfilePage />
            </ProtectedRoute>
          </Route>
          <Route path="/sign-in" component={SignInPage} />
          <Route path="/sign-up" component={SignUpPage} />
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
