import { useState } from 'react';
import { NavLink, Outlet, useNavigate } from 'react-router-dom';
import {
  Shield,
  Home,
  Mic,
  LayoutDashboard,
  Activity,
  FolderKanban,
  FileText,
  FileDown,
  Settings,
  LogIn,
  LogOut,
  Menu,
  X,
  ExternalLink,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext.jsx';

export function Layout() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const [mobileOpen, setMobileOpen] = useState(false);

  const handleQuickExit = () => {
    sessionStorage.clear();
    window.location.replace('https://www.google.com');
  };

  const handleLogout = () => {
    logout();
    navigate('/login');
  };

  const navItems = [
    { to: '/', label: 'Home', icon: Home, public: true },
    { to: '/support', label: 'Victim Support Portal', icon: Mic, public: true },
    {
      to: '/therapist',
      label: 'Therapist Dashboard',
      icon: LayoutDashboard,
      roles: ['therapist', 'supervisor', 'admin'],
    },
    {
      to: '/sessions',
      label: 'Active Sessions',
      icon: Activity,
      roles: ['therapist', 'supervisor', 'admin'],
    },
    {
      to: '/cases',
      label: 'Case Management',
      icon: FolderKanban,
      roles: ['therapist', 'supervisor', 'admin'],
    },
    {
      to: '/reports',
      label: 'Case Report Viewer',
      icon: FileText,
      roles: ['therapist', 'supervisor', 'admin'],
    },
    {
      to: '/exports',
      label: 'PDF Export',
      icon: FileDown,
      roles: ['therapist', 'supervisor', 'admin'],
    },
    {
      to: '/admin',
      label: 'Admin Dashboard',
      icon: Settings,
      roles: ['admin', 'supervisor'],
    },
  ];

  const visibleNav = navItems.filter((item) => {
    if (item.public) return true;
    if (!user) return false;
    return item.roles.includes(user.role);
  });

  const renderLinks = () => (
    <nav className="space-y-1" aria-label="Primary navigation">
      {visibleNav.map((item) => {
        const Icon = item.icon;
        return (
          <NavLink
            key={item.to}
            to={item.to}
            end={item.to === '/'}
            onClick={() => setMobileOpen(false)}
            className={({ isActive }) =>
              `flex items-center gap-3 px-3.5 py-2.5 rounded-lg text-sm font-medium transition-colors ${
                isActive
                  ? 'bg-[#164B8C] text-white'
                  : 'text-[#1E293B] hover:bg-[#EFF6FF] hover:text-[#164B8C]'
              }`
            }
          >
            <Icon className="w-4 h-4 shrink-0" />
            <span>{item.label}</span>
          </NavLink>
        );
      })}
    </nav>
  );

  return (
    <div className="min-h-screen flex bg-white text-[#1E293B]">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:flex-col lg:w-64 border-r border-slate-200 bg-white shrink-0">
        <div className="p-5 border-b border-slate-200">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-lg bg-[#164B8C] text-white flex items-center justify-center shrink-0">
              <Shield className="w-5 h-5" />
            </div>
            <div>
              <div className="text-base font-bold text-[#164B8C] leading-tight">NHAA</div>
              <div className="text-[11px] text-slate-500 leading-tight">
                National Helpline Against Atrocities
              </div>
            </div>
          </div>
        </div>

        <div className="flex-1 p-4 overflow-y-auto">
          <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400 px-3 mb-2">
            Navigation
          </div>
          {renderLinks()}

          {!user && (
            <div className="mt-6 p-3.5 rounded-xl bg-[#EFF6FF] border border-blue-200">
              <p className="text-xs text-slate-700 leading-relaxed">
                Authorized therapists, supervisors, and administrators can sign in to review cases and export reports.
              </p>
              <NavLink
                to="/login"
                className="mt-3 w-full nhaa-btn-primary text-xs py-2"
              >
                <LogIn className="w-3.5 h-3.5" />
                <span>Staff Sign In</span>
              </NavLink>
            </div>
          )}
        </div>

        <div className="p-4 border-t border-slate-200 space-y-3">
          {user ? (
            <div className="bg-[#EFF6FF] rounded-lg p-3">
              <div className="text-xs font-semibold text-[#164B8C] truncate">{user.fullName}</div>
              <div className="text-[11px] text-slate-600 capitalize">
                {user.role} {user.licenseId ? `• ${user.licenseId}` : ''}
              </div>
              <button
                type="button"
                onClick={handleLogout}
                className="mt-2.5 w-full inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-md bg-white border border-slate-200 text-xs font-medium text-slate-700 hover:bg-slate-50"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span>Sign Out</span>
              </button>
            </div>
          ) : (
            <div className="text-[11px] text-slate-500 px-1">
              Confidential • Consent-First • Human Oversight
            </div>
          )}
        </div>
      </aside>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-slate-900/40"
            onClick={() => setMobileOpen(false)}
          />
          <div className="relative w-72 max-w-[85vw] bg-white h-full shadow-xl flex flex-col z-10">
            <div className="p-4 border-b border-slate-200 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Shield className="w-5 h-5 text-[#164B8C]" />
                <span className="font-bold text-[#164B8C]">NHAA Helpline</span>
              </div>
              <button
                type="button"
                onClick={() => setMobileOpen(false)}
                className="p-1.5 rounded-lg hover:bg-slate-100"
                aria-label="Close navigation menu"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="p-4 flex-1 overflow-y-auto">{renderLinks()}</div>
            <div className="p-4 border-t border-slate-200">
              {user ? (
                <button
                  type="button"
                  onClick={() => {
                    setMobileOpen(false);
                    handleLogout();
                  }}
                  className="w-full nhaa-btn-outline"
                >
                  <LogOut className="w-4 h-4" />
                  <span>Sign Out ({user.role})</span>
                </button>
              ) : (
                <NavLink
                  to="/login"
                  onClick={() => setMobileOpen(false)}
                  className="w-full nhaa-btn-primary"
                >
                  <LogIn className="w-4 h-4" />
                  <span>Staff Login</span>
                </NavLink>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Main Content */}
      <div className="flex-1 flex flex-col min-w-0">
        <header className="h-14 border-b border-slate-200 bg-white px-4 lg:px-6 flex items-center justify-between sticky top-0 z-30">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              className="lg:hidden p-2 rounded-lg border border-slate-200 hover:bg-slate-50"
              aria-label="Open navigation menu"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="text-sm text-slate-600 hidden sm:block">
              <span className="font-semibold text-[#164B8C]">NHAA</span> — Every Voice Matters. Every Story Deserves to Be Heard.
            </div>
          </div>

          <div className="flex items-center gap-2.5">
            {!user && (
              <NavLink
                to="/login"
                className="hidden sm:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 text-xs font-medium text-[#164B8C] hover:bg-[#EFF6FF]"
              >
                <LogIn className="w-3.5 h-3.5" />
                <span>Therapist / Staff Login</span>
              </NavLink>
            )}
            <button
              type="button"
              onClick={handleQuickExit}
              title="Immediately leave this page and clear session state"
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-medium border border-slate-200"
            >
              <span>Quick Safe Exit</span>
              <ExternalLink className="w-3.5 h-3.5" />
            </button>
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-7xl w-full mx-auto">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
