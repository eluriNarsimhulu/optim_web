import { useState } from 'react';
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import {
  LayoutDashboard,
  ScanEye,
  Users,
  FolderHeart,
  History,
  Settings,
  LogOut,
  ChevronLeft,
  ChevronRight,
  Menu,
  X,
  Bell,
  ChevronDown,
  UserCheck,
} from 'lucide-react';
import { BrandLogo } from '../components/BrandLogo';
import { useAuth } from '../features/auth/AuthContext';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { useToast } from '../components/Toast';

const NAV_ITEMS = [
  { to: '/dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { to: '/analysis', label: 'Glaucoma Analysis', icon: ScanEye },
  { to: '/patients', label: 'Patients', icon: Users },
  { to: '/ehr', label: 'EHR', icon: FolderHeart },
  { to: '/history', label: 'Analysis History', icon: History },
  { to: '/settings', label: 'Settings', icon: Settings },
];

function getPageTitle(pathname: string): string {
  if (pathname.startsWith('/analysis')) return 'Glaucoma Analysis';
  if (pathname.startsWith('/patients')) return 'Patients';
  if (pathname.startsWith('/ehr/')) return 'Patient EHR Profile';
  if (pathname.startsWith('/ehr')) return 'Electronic Health Records';
  if (pathname.startsWith('/history/')) return 'Analysis Report';
  if (pathname.startsWith('/history')) return 'Analysis History';
  if (pathname.startsWith('/settings')) return 'Settings';
  return 'Dashboard';
}

export function AppLayout() {
  const { user, logout } = useAuth();
  const { showToast } = useToast();
  const navigate = useNavigate();
  const location = useLocation();

  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [confirmLogout, setConfirmLogout] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);
  const [avatarError, setAvatarError] = useState(false);

  const pageTitle = getPageTitle(location.pathname);
  const initials =
    user?.name
      ?.split(' ')
      .filter(Boolean)
      .slice(0, 2)
      .map((s) => s[0].toUpperCase())
      .join('') || 'DR';

  const handleLogout = async () => {
    setLoggingOut(true);
    try {
      await logout();
      showToast('Signed out successfully');
      navigate('/login', { replace: true });
    } finally {
      setLoggingOut(false);
      setConfirmLogout(false);
    }
  };

  const renderNavLinks = (isMobile = false) => (
    <nav className="flex-1 space-y-1 overflow-y-auto px-3 py-4">
      {NAV_ITEMS.map((item) => {
        const Icon = item.icon;
        return (
          <NavLink
            key={item.to}
            to={item.to}
            onClick={() => isMobile && setMobileOpen(false)}
            title={collapsed && !isMobile ? item.label : undefined}
            className={({ isActive }) =>
              `group flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition-colors ${isActive
                ? 'bg-blue-600 text-white'
                : 'text-slate-300 hover:bg-white/10 hover:text-white'
              } ${collapsed && !isMobile ? 'justify-center px-2' : ''}`
            }
          >
            <Icon className="h-5 w-5 shrink-0" />
            {(!collapsed || isMobile) && <span className="truncate">{item.label}</span>}
          </NavLink>
        );
      })}
    </nav>
  );

  return (
    <div className="flex min-h-screen bg-slate-50">
      {/* Desktop collapsible sidebar */}
      <aside
        className={`sticky top-0 hidden h-screen shrink-0 md:flex flex-col bg-slate-900 transition-all duration-200 ${collapsed ? 'w-20' : 'w-64'
          }`}
      >
        <div
          className={`flex h-[84px] shrink-0 items-center border-b border-white/10 px-4 pt-3 pb-2 ${collapsed ? 'justify-center' : 'justify-between'
            }`}
        >
          <BrandLogo compact={collapsed} />
          {!collapsed && (
            <button
              type="button"
              onClick={() => setCollapsed(true)}
              className="rounded-lg p-1.5 text-slate-400 hover:bg-white/10 hover:text-white"
              aria-label="Collapse sidebar"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
          )}
        </div>

        {collapsed && (
          <div className="flex justify-center border-b border-white/10 py-2">
            <button
              type="button"
              onClick={() => setCollapsed(false)}
              className="rounded-lg p-1.5 text-slate-400 hover:bg-white/10 hover:text-white"
              aria-label="Expand sidebar"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>
        )}

        {renderNavLinks(false)}

        <div className="border-t border-white/10 p-3">
          <button
            type="button"
            onClick={() => setConfirmLogout(true)}
            title={collapsed ? 'Logout' : undefined}
            className={`flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium border border-white/15 text-slate-200 transition-colors hover:border-rose-400/50 hover:bg-rose-500/15 hover:text-rose-200 ${collapsed ? 'justify-center px-2' : ''
              }`}
          >
            <LogOut className="h-5 w-5 shrink-0" />
            {!collapsed && <span>Log out</span>}
          </button>
        </div>
      </aside>

      {/* Mobile slide-over drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-40 flex md:hidden">
          <div
            className="fixed inset-0 bg-slate-900/40 backdrop-blur-sm"
            onClick={() => setMobileOpen(false)}
          />
          <aside className="relative z-10 flex w-72 max-w-[85vw] flex-col bg-slate-900 shadow-elevated">
            <div className="flex h-[72px] items-center justify-between border-b border-white/10 px-4 pt-2 pb-1">
              <BrandLogo />
              <button
                type="button"
                onClick={() => setMobileOpen(false)}
                className="rounded-lg p-1.5 text-slate-300 hover:bg-white/10"
                aria-label="Close navigation menu"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            {renderNavLinks(true)}
            <div className="border-t border-white/10 p-3">
              <button
                type="button"
                onClick={() => {
                  setMobileOpen(false);
                  setConfirmLogout(true);
                }}
                className="flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium border border-white/15 text-slate-200 hover:bg-rose-500/15"
              >
                <LogOut className="h-5 w-5 shrink-0" />
                <span>Log out</span>
              </button>
            </div>
          </aside>
        </div>
      )}

      {/* Main content area */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Top Navbar */}
        <header className="sticky top-0 z-30 flex h-16 items-center justify-between border-b border-slate-200/80 bg-white/95 px-4 backdrop-blur sm:px-6">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              className="rounded-xl p-2 text-slate-600 hover:bg-slate-100 md:hidden"
              aria-label="Open menu"
            >
              <Menu className="h-5 w-5" />
            </button>
            <div className="md:hidden">
              <span className="mt-0.5 inline-flex items-center rounded-xl bg-slate-900 px-2.5 py-1.5">
                <BrandLogo compact />
              </span>
            </div>
            <div className="hidden sm:block">
              <div className="flex items-center gap-2">
                <span className="text-xs font-semibold uppercase tracking-wider text-teal-600 md:hidden">
                  Optim
                </span>
                <span className="text-slate-300 md:hidden">/</span>
                <h1 className="font-display text-lg font-bold text-slate-900">{pageTitle}</h1>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2.5">
            {/* Notifications popover */}
            <div className="relative">
              <button
                type="button"
                onClick={() => {
                  setNotifOpen((o) => !o);
                  setDropdownOpen(false);
                }}
                className="relative rounded-xl border border-slate-200/80 bg-white p-2 text-slate-600 hover:bg-slate-50"
                aria-label="Clinical status notifications"
              >
                <Bell className="h-4 w-4" />
                <span className="absolute right-1.5 top-1.5 h-2 w-2 rounded-full bg-teal-500" />
              </button>
              {notifOpen && (
                <div className="absolute right-0 mt-2 w-72 rounded-2xl border border-slate-200 bg-white p-4 shadow-elevated">
                  <p className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                    Workspace Status
                  </p>
                  <div className="mt-2.5 flex items-start gap-2.5 rounded-xl bg-teal-50/70 p-3 text-xs text-teal-900">
                    <UserCheck className="mt-0.5 h-4 w-4 shrink-0 text-teal-600" />
                    <div>
                      <p className="font-semibold">Verified Clinician Session</p>
                      <p className="mt-0.5 text-teal-700">
                        All patient records and analyses are scoped exclusively to your account.
                      </p>
                    </div>
                  </div>
                </div>
              )}
            </div>

            {/* Doctor account dropdown */}
            <div className="relative">
              <button
                type="button"
                onClick={() => {
                  setDropdownOpen((o) => !o);
                  setNotifOpen(false);
                }}
                className="flex items-center gap-2.5 rounded-xl border border-slate-200/80 bg-white py-1.5 pl-1.5 pr-3 hover:bg-slate-50"
              >
                {user?.profilePicture && !avatarError ? (
                  <img
                    src={user.profilePicture}
                    alt={user.name}
                    onError={() => setAvatarError(true)}
                    className="h-8 w-8 rounded-lg object-cover"
                    referrerPolicy="no-referrer"
                  />
                ) : (
                  <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-gradient-to-br from-blue-600 to-teal-600 text-xs font-bold text-white">
                    {initials}
                  </div>
                )}
                <div className="hidden text-left sm:block">
                  <p className="max-w-[140px] truncate text-xs font-semibold text-slate-800">
                    {user?.name || 'Clinician'}
                  </p>
                  <p className="max-w-[140px] truncate text-[11px] text-slate-500">
                    {user?.email || ''}
                  </p>
                </div>
                <ChevronDown className="h-4 w-4 text-slate-400" />
              </button>

              {dropdownOpen && (
                <div className="absolute right-0 mt-2 w-56 rounded-2xl border border-slate-200 bg-white p-1.5 shadow-elevated">
                  <div className="border-b border-slate-100 px-3 py-2">
                    <p className="truncate text-xs font-semibold text-slate-900">{user?.name}</p>
                    <p className="truncate text-[11px] text-slate-500">{user?.email}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setDropdownOpen(false);
                      navigate('/settings');
                    }}
                    className="mt-1 flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-100"
                  >
                    <Settings className="h-4 w-4 text-slate-500" />
                    Account &amp; Settings
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setDropdownOpen(false);
                      setConfirmLogout(true);
                    }}
                    className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-xs font-medium text-rose-600 transition-colors hover:bg-rose-50 hover:text-rose-700"
                  >
                    <LogOut className="h-4 w-4" />
                    Logout
                  </button>
                </div>
              )}
            </div>
          </div>
        </header>

        {/* Page body */}
        <main className="flex-1 p-4 sm:p-6 lg:p-8">
          <div className="mx-auto max-w-7xl space-y-5">
            {user?.isDemo && (
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-amber-200 bg-amber-50/90 px-4 py-3 text-xs text-amber-900 shadow-sm">
                <p>
                  <span className="font-semibold">Shared Demo Account:</span> This public workspace
                  is shared across visitors. Only use synthetic or anonymized data — do not upload
                  real patient information.
                </p>
                <span className="rounded-full bg-amber-100 px-2.5 py-0.5 text-[11px] font-semibold text-amber-800">
                  Demo Mode
                </span>
              </div>
            )}
            <Outlet />
          </div>
        </main>
      </div>

      <ConfirmDialog
        open={confirmLogout}
        title="Sign out of Optim"
        message="Are you sure you want to end your current clinical session?"
        confirmLabel="Logout"
        isLoading={loggingOut}
        onConfirm={handleLogout}
        onCancel={() => setConfirmLogout(false)}
      />
    </div>
  );
}