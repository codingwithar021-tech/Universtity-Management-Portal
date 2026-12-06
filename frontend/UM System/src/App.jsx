import { useCallback, useState } from "react";
import { BrowserRouter, Routes, Route, Navigate } from "react-router-dom";
import Login from "./pages/Login";
import ProtectedRoute from "./components/ProtectedRoute";
import DashboardLayout from "./components/layout/DashboardLayout";
import AppSplash from "./components/ui/AppSplash";
import { appRoutes } from "./routes/routesConfig";

export default function App() {
  const [revealApp, setRevealApp] = useState(false);
  const startReveal = useCallback(() => setRevealApp(true), []);
  return (
    <BrowserRouter>
      <div aria-hidden={!revealApp} inert={!revealApp} className={`app-route-shell min-h-screen ${revealApp ? "" : "app-route-shell-hidden"}`}>
        <Routes>
          <Route path="/login" element={<Login />} />
          {appRoutes.map((route) => (
            <Route key={route.path} path={route.path} element={
              <ProtectedRoute allowedRoles={route.roles}>
                <DashboardLayout>{route.element}</DashboardLayout>
              </ProtectedRoute>
            } />
          ))}
          <Route path="*" element={<Navigate to="/dashboard" replace />} />
        </Routes>
      </div>
      <AppSplash onRevealStart={startReveal} />
    </BrowserRouter>
  );
}
