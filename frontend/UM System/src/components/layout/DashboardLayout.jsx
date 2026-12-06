import { useEffect, useState } from "react";
import { useLocation } from "react-router-dom";
import { useDispatch } from "react-redux";
import { fetchDashboardData } from "../../store/universitySlice";
import Sidebar from "./Sidebar";
import Navbar from "./Navbar";

export default function DashboardLayout({ children }) {
  const dispatch = useDispatch();
  const location = useLocation();
  const [mobileOpen, setMobileOpen] = useState(false);

  useEffect(() => {
    dispatch(fetchDashboardData());
  }, [dispatch]);

  return (
    <div className="flex h-screen overflow-hidden bg-[var(--color-bg-main)]">
      <Sidebar mobileOpen={mobileOpen} onClose={() => setMobileOpen(false)} />
      <div className="min-w-0 flex-1 overflow-hidden flex flex-col">
        <Navbar onMenuClick={() => setMobileOpen(true)} />
        <main key={location.pathname} className="page-enter min-w-0 flex-1 overflow-x-hidden overflow-y-auto p-4 sm:p-6 max-w-7xl w-full mx-auto">{children}</main>
      </div>
    </div>
  );
}
