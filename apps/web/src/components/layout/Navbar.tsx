import React, { useState, useEffect } from 'react';
import { Link, useLocation } from 'react-router-dom';
import {
  ClipboardList,
  Sun,
  Camera,
  Cpu,
  Calculator,
  LayoutDashboard,
  Layers,
  LineChart,
  FileText,
  Settings,
  Globe,
  Activity,
  Menu,
  X,
  User as UserIcon,
  Users,
  Droplets,
  ListOrdered,
  Sparkles,
} from 'lucide-react';
import { useLanguage } from '../../context/LanguageContext';
import { useAuth } from '../../context/AuthContext';

export const Navbar: React.FC = () => {
  const { t, locale, toggleLocale, isRtl } = useLanguage();
  const { user, token, isDemo } = useAuth();
  const location = useLocation();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [serviceOnline, setServiceOnline] = useState<boolean>(true);

  useEffect(() => {
    // Health probe to API
    fetch('/api/v1/health')
      .then(res => res.json())
      .then(data => {
        setServiceOnline(data.aiMicroservice?.online ?? true);
      })
      .catch(() => setServiceOnline(false));
  }, []);

  const navLinks = [
    { to: '/dashboard', label: t('navOverview'), icon: LayoutDashboard },
    { to: '/studio', label: t('navStudio'), icon: Camera },
    { to: '/physics', label: t('navPhysics'), icon: Calculator },
    { to: '/models', label: t('navModels'), icon: Cpu },
    { to: '/assets', label: t('navAssets'), icon: Layers },
    { to: '/analytics', label: t('navAnalytics'), icon: LineChart },
    { to: '/reports', label: t('navReports'), icon: FileText },
    { to: '/cleaning', label: t('navCleaning'), icon: Droplets },
    { to: '/priorities', label: t('navPriorities'), icon: ListOrdered },
    { to: '/work-orders', label: t('navWorkOrders'), icon: ClipboardList },
    { to: '/team', label: t('navTeam'), icon: Users },
    { to: '/settings', label: t('navSettings'), icon: Settings },
  ];

  return (
    <header className="sticky top-0 z-50 bg-solar-navy-deep/90 backdrop-blur-md border-b border-solar-navy-border">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex items-center justify-between h-16">
          {/* Logo */}
          <Link to="/" className="flex items-center gap-3 group">
            <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-solar-teal to-solar-amber flex items-center justify-center p-0.5 shadow-glow group-hover:scale-105 transition-transform">
              <div className="w-full h-full bg-solar-navy rounded-[10px] flex items-center justify-center">
                <Sun className="w-5 h-5 text-solar-teal animate-spin-slow" />
              </div>
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="font-extrabold text-lg tracking-tight text-white group-hover:text-solar-teal transition-colors">
                  SolarMind
                </span>
                <span className="px-1.5 py-0.5 text-[10px] font-bold tracking-wider rounded bg-solar-teal/20 text-solar-teal uppercase border border-solar-teal/30">
                  AI
                </span>
              </div>
              <p className="text-[10px] text-slate-400 hidden xl:block font-medium">
                Physics & Vision Platform
              </p>
            </div>
          </Link>

          {/* Desktop Navigation */}
          <nav className="hidden lg:flex items-center gap-0.5 xl:gap-1 overflow-x-auto">
            {navLinks.map(link => {
              const Icon = link.icon;
              const isActive =
                location.pathname === link.to || location.pathname.startsWith(`${link.to}/`);
              return (
                <Link
                  key={link.to}
                  to={link.to}
                  className={`flex items-center gap-1.5 px-2 xl:px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap transition-all ${
                    isActive
                      ? 'bg-solar-teal/15 text-solar-teal border border-solar-teal/30'
                      : 'text-slate-300 hover:text-white hover:bg-solar-navy-light/60'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  <span>{link.label}</span>
                </Link>
              );
            })}
          </nav>

          {/* Right Action Icons */}
          <div className="flex items-center gap-2.5">
            {/* System Status Pill */}
            <div
              className={`hidden sm:flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium border ${
                serviceOnline
                  ? 'bg-emerald-500/10 text-emerald-400 border-emerald-500/30'
                  : 'bg-solar-amber/10 text-solar-amber border-solar-amber/30'
              }`}
              title={serviceOnline ? 'AI & Physics Microservice is running' : 'Demo Mode Active'}
            >
              <Activity className="w-3 h-3 animate-pulse" />
              <span className="whitespace-nowrap">{serviceOnline ? 'FastAPI Online' : 'Mock Demo'}</span>
            </div>

            {/* Language Switcher */}
            <button
              onClick={toggleLocale}
              className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-bold text-slate-300 bg-solar-navy-light hover:bg-solar-teal/20 hover:text-solar-teal border border-solar-navy-border transition-all"
              title="Toggle English / العربية"
            >
              <Globe className="w-3.5 h-3.5 text-solar-teal" />
              <span>{locale === 'en' ? 'عربي' : 'EN'}</span>
            </button>

            {/* Sign-in entry: shown whenever there is no real session */}
            {!token && (
              <Link
                to="/settings"
                className="hidden md:inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-bold text-solar-teal bg-solar-teal/10 hover:bg-solar-teal/20 border border-solar-teal/30 transition-all"
              >
                <UserIcon className="w-3.5 h-3.5" />
                <span>{t('navSignIn')}</span>
              </Link>
            )}

            {/* User Account / Role Badge */}
            {user && token && (
              <div className="hidden md:flex items-center gap-2 pl-2 border-l border-solar-navy-border">
                <div className="w-7 h-7 rounded-full bg-solar-navy-light border border-solar-teal/40 flex items-center justify-center text-xs font-bold text-solar-teal">
                  {user.name.charAt(0)}
                </div>
                <div className="text-start text-xs leading-none">
                  <p className="font-semibold text-white max-w-[110px] truncate" title={user.name}>
                    {user.name.split('(')[0].trim()}
                  </p>
                  <span className="text-[10px] text-solar-teal font-mono">
                    {user.organization?.role || user.role}
                    {isDemo && <span className="text-solar-amber"> · demo</span>}
                  </span>
                  {user.organization?.name && (
                    <p className="text-[10px] text-slate-400 max-w-[120px] truncate mt-0.5">
                      {user.organization.name}
                    </p>
                  )}
                </div>
              </div>
            )}

            {/* Mobile menu button */}
            <button
              onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
              className="lg:hidden p-2 rounded-lg text-slate-300 hover:text-white hover:bg-solar-navy-light focus:outline-none"
            >
              {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
            </button>
          </div>
        </div>
      </div>

      {/* Mobile Menu Dropdown */}
      {mobileMenuOpen && (
        <div className="lg:hidden bg-solar-navy-deep border-b border-solar-navy-border px-4 pt-2 pb-4 space-y-1">
          {navLinks.map(link => {
            const Icon = link.icon;
            const isActive =
              location.pathname === link.to || location.pathname.startsWith(`${link.to}/`);
            return (
              <Link
                key={link.to}
                to={link.to}
                onClick={() => setMobileMenuOpen(false)}
                className={`flex items-center gap-3 px-3 py-2 rounded-lg text-sm font-medium ${
                  isActive
                    ? 'bg-solar-teal/15 text-solar-teal border border-solar-teal/30'
                    : 'text-slate-300 hover:text-white hover:bg-solar-navy-light'
                }`}
              >
                <Icon className="w-4 h-4" />
                <span>{link.label}</span>
              </Link>
            );
          })}
        </div>
      )}
    </header>
  );
};
