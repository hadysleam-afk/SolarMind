import React, { useState, useEffect, useRef } from 'react';
import { Link, useLocation } from 'react-router-dom';
import {
  ClipboardList,
  Sun,
  Camera,
  LayoutDashboard,
  Layers,
  LineChart,
  Upload,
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
  ChevronDown,
} from 'lucide-react';
import { useLanguage } from '../../context/LanguageContext';
import { useAuth } from '../../context/AuthContext';

type NavLink = {
  to: string;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
};

export const Navbar: React.FC = () => {
  const { t, locale, toggleLocale } = useLanguage();
  const { user, token, isDemo } = useAuth();
  const location = useLocation();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [moreOpen, setMoreOpen] = useState(false);
  // null until the service has actually answered: the bar must not claim a status it
  // has not checked.
  const [serviceOnline, setServiceOnline] = useState<boolean | null>(null);
  // How far down the page we are, and how far through it: the thin line at the bottom edge
  // of the header and the turning sun both read from this.
  const [scroll, setScroll] = useState({ y: 0, progress: 0 });
  const moreRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    // Health probe to API, refreshed so a long session does not keep showing yesterday's
    // status. A missing answer counts as offline, never as online.
    let cancelled = false;
    const read = () => {
      fetch('/api/v1/health')
        .then(res => res.json())
        .then(data => {
          if (!cancelled) setServiceOnline(data.aiMicroservice?.online === true);
        })
        .catch(() => {
          if (!cancelled) setServiceOnline(false);
        });
    };
    read();
    const timer = window.setInterval(read, 60_000);
    return () => {
      cancelled = true;
      window.clearInterval(timer);
    };
  }, []);

  useEffect(() => {
    let frame = 0;
    const read = () => {
      frame = 0;
      const doc = document.documentElement;
      const max = doc.scrollHeight - window.innerHeight;
      const y = window.scrollY || doc.scrollTop || 0;
      setScroll({ y, progress: max > 0 ? Math.min(1, Math.max(0, y / max)) : 0 });
    };
    const onScroll = () => {
      if (frame) return;
      frame = requestAnimationFrame(read);
    };
    read();
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll);
    return () => {
      if (frame) cancelAnimationFrame(frame);
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', onScroll);
    };
  }, []);

  // A section change or a click anywhere else closes both menus.
  useEffect(() => {
    setMoreOpen(false);
    setMobileMenuOpen(false);
  }, [location.pathname]);

  useEffect(() => {
    if (!moreOpen) return;
    const onClick = (event: MouseEvent) => {
      if (moreRef.current && !moreRef.current.contains(event.target as Node)) {
        setMoreOpen(false);
      }
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setMoreOpen(false);
    };
    document.addEventListener('mousedown', onClick);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onClick);
      document.removeEventListener('keydown', onKey);
    };
  }, [moreOpen]);

  const scrolled = scroll.y > 8;

  const navLinks: NavLink[] = [
    { to: '/dashboard', label: t('navOverview'), icon: LayoutDashboard },
    { to: '/studio', label: t('navStudio'), icon: Camera },
    // Physics Lab and Model Lab are engineering pages, not pilot pages: the routes stay
    // reachable, but a pilot user does not meet them in the menu.
    { to: '/assets', label: t('navAssets'), icon: Layers },
    { to: '/analytics', label: t('navAnalytics'), icon: LineChart },
    { to: '/import', label: t('navImport'), icon: Upload },
  { to: '/batch-upload', label: t('navBatchUpload'), icon: Camera },
    { to: '/reports', label: t('navReports'), icon: FileText },
    { to: '/cleaning', label: t('navCleaning'), icon: Droplets },
    { to: '/priorities', label: t('navPriorities'), icon: ListOrdered },
    { to: '/work-orders', label: t('navWorkOrders'), icon: ClipboardList },
    { to: '/team', label: t('navTeam'), icon: Users },
    { to: '/settings', label: t('navSettings'), icon: Settings },
  ];

  // The bar is a fixed-width row (the page is capped at 7xl), so the number of links it can
  // hold does not grow with the window past that cap. Five stay in the bar; the rest live in
  // "More" at every width, and the row wraps rather than ever overlapping if a translation
  // runs long.
  const primaryLinks = navLinks.slice(0, 5);
  const secondaryLinks = navLinks.slice(5);

  const isActive = (to: string) =>
    location.pathname === to || location.pathname.startsWith(`${to}/`);
  const secondaryActive = secondaryLinks.some(link => isActive(link.to));

  const linkClass = (active: boolean) =>
    `flex items-center gap-1.5 px-2 2xl:px-2.5 py-1.5 rounded-lg text-[11px] 2xl:text-xs font-semibold whitespace-nowrap transition-all border ${
      active
        ? 'bg-solar-teal/15 text-solar-teal border-solar-teal/30'
        : 'text-slate-300 hover:text-white hover:bg-solar-navy-light/60 border-transparent'
    }`;

  return (
    <header
      className={`sticky top-0 z-50 bg-solar-navy-deep/90 backdrop-blur-md border-b border-solar-navy-border transition-shadow duration-300 motion-reduce:transition-none ${
        scrolled ? 'shadow-[0_10px_30px_-18px_rgba(0,0,0,0.95)]' : 'shadow-none'
      }`}
    >
      <div className="max-w-7xl mx-auto px-3 sm:px-6 lg:px-8">
        <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 min-h-16 py-2">
          {/* Logo */}
          <Link to="/" className="flex items-center gap-2.5 group shrink-0">
            <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-solar-teal to-solar-amber flex items-center justify-center p-0.5 shadow-glow group-hover:scale-105 transition-transform">
              <div className="w-full h-full bg-solar-navy rounded-[10px] flex items-center justify-center">
                {/* The wheel turns as the page is scrolled, so the bar is never standing still. */}
                <Sun
                  className="w-5 h-5 text-solar-teal transition-transform duration-200 ease-out motion-reduce:transition-none"
                  style={{ transform: `rotate(${Math.round(scroll.y * 0.4)}deg)` }}
                />
              </div>
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <span className="font-extrabold text-lg tracking-tight text-white group-hover:text-solar-teal transition-colors">
                  SolarMind
                </span>
                <span className="px-1.5 py-0.5 text-[10px] font-bold tracking-wider rounded bg-solar-teal/20 text-solar-teal uppercase border border-solar-teal/30">
                  AI
                </span>
              </div>
              <p className="text-[10px] text-slate-400 hidden 2xl:block font-medium whitespace-nowrap">
                Physics &amp; Vision Platform
              </p>
            </div>
          </Link>

          {/* Desktop Navigation: wraps instead of overlapping, and collapses the tail into "More" */}
          <nav
            aria-label="Main"
            className="hidden xl:flex flex-1 flex-wrap items-center justify-center gap-1 min-w-0"
          >
            {primaryLinks.map(link => {
              const Icon = link.icon;
              return (
                <Link key={link.to} to={link.to} className={linkClass(isActive(link.to))}>
                  <Icon className="hidden 2xl:block w-3.5 h-3.5" />
                  <span>{link.label}</span>
                </Link>
              );
            })}

            <div className="relative" ref={moreRef}>
              <button
                type="button"
                onClick={() => setMoreOpen(open => !open)}
                aria-expanded={moreOpen}
                aria-haspopup="menu"
                className={`flex items-center gap-1 px-2 py-1.5 rounded-lg text-[11px] 2xl:text-xs font-semibold whitespace-nowrap transition-all border ${
                  moreOpen || secondaryActive
                    ? 'bg-solar-teal/15 text-solar-teal border-solar-teal/30'
                    : 'text-slate-300 hover:text-white hover:bg-solar-navy-light/60 border-transparent'
                }`}
              >
                <span>{t('navMore')}</span>
                <ChevronDown
                  className={`w-3.5 h-3.5 transition-transform duration-200 motion-reduce:transition-none ${
                    moreOpen ? 'rotate-180' : ''
                  }`}
                />
              </button>
              {moreOpen && (
                <div
                  role="menu"
                  className="absolute end-0 mt-2 z-50 w-52 rounded-xl border border-solar-navy-border bg-solar-navy-deep shadow-2xl p-1.5 space-y-0.5"
                >
                  {secondaryLinks.map(link => {
                    const Icon = link.icon;
                    return (
                      <Link
                        key={link.to}
                        to={link.to}
                        role="menuitem"
                        className={`flex items-center gap-2 px-2.5 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                          isActive(link.to)
                            ? 'bg-solar-teal/15 text-solar-teal'
                            : 'text-slate-300 hover:text-white hover:bg-solar-navy-light/60'
                        }`}
                      >
                        <Icon className="w-3.5 h-3.5" />
                        <span>{link.label}</span>
                      </Link>
                    );
                  })}
                </div>
              )}
            </div>
          </nav>

          {/* Right Action Icons: never shrinks, so the nav wraps before anything can collide */}
          <div className="flex items-center gap-2 shrink-0 ms-auto xl:ms-0">
            {/* System Status Pill: the wording only where the row has room for it */}
            <div
              className={`hidden sm:flex items-center gap-1.5 px-2 py-1 rounded-full text-[11px] font-medium border ${
                serviceOnline === null
                  ? 'bg-slate-500/10 text-slate-400 border-slate-500/30'
                  : serviceOnline
                    ? 'bg-emerald-500/10 text-emerald-400 border-emerald-500/30'
                    : 'bg-solar-amber/10 text-solar-amber border-solar-amber/30'
              }`}
              title={
                serviceOnline === null
                  ? 'Checking the model service'
                  : serviceOnline
                    ? 'AI & Physics Microservice is running'
                    : 'The model service is not answering'
              }
            >
              <Activity className={`w-3 h-3 ${serviceOnline ? 'animate-pulse' : ''}`} />
              <span className="hidden 2xl:inline whitespace-nowrap">
                {serviceOnline === null ? 'Checking' : serviceOnline ? 'FastAPI Online' : 'Service Offline'}
              </span>
            </div>

            {/* Language Switcher */}
            <button
              onClick={toggleLocale}
              className="flex items-center gap-1.5 px-2 py-1 rounded-lg text-xs font-bold text-slate-300 bg-solar-navy-light hover:bg-solar-teal/20 hover:text-solar-teal border border-solar-navy-border transition-all"
              title="Toggle English / العربية"
            >
              <Globe className="w-3.5 h-3.5 text-solar-teal" />
              <span>{locale === 'en' ? 'عربي' : 'EN'}</span>
            </button>

            {/* Sign-in entry: shown whenever there is no real session */}
            {!token && (
              <Link
                to="/settings"
                className="hidden md:inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-bold text-solar-teal bg-solar-teal/10 hover:bg-solar-teal/20 border border-solar-teal/30 transition-all whitespace-nowrap"
              >
                <UserIcon className="w-3.5 h-3.5" />
                {/* The word stays visible: an icon alone is not a door somebody can find. */}
                <span>{t('navSignIn')}</span>
              </Link>
            )}

            {/* User Account / Role Badge */}
            {user && token && (
              <div className="hidden md:flex items-center gap-2 ps-2 border-s border-solar-navy-border min-w-0">
                {/* The person's own initials: one account must never wear another's photo. */}
                <div
                  aria-hidden="true"
                  className="w-7 h-7 rounded-full shrink-0 border border-solar-teal/40 bg-solar-teal/15 text-solar-teal text-[10px] font-bold flex items-center justify-center"
                >
                  {user.name
                    .split('(')[0]
                    .trim()
                    .split(/\s+/)
                    .slice(0, 2)
                    .map(part => part.charAt(0).toUpperCase())
                    .join('')}
                </div>
                <div className="text-start text-xs leading-none min-w-0">
                  <p className="font-semibold text-white max-w-[100px] truncate" title={user.name}>
                    {user.name.split('(')[0].trim()}
                  </p>
                  <span className="text-[10px] text-solar-teal font-mono">
                    {user.organization?.role || user.role}
                    {isDemo && <span className="text-solar-amber"> · demo</span>}
                  </span>
                  {user.organization?.name && (
                    <p className="hidden 2xl:block text-[10px] text-slate-400 max-w-[120px] truncate mt-0.5">
                      {user.organization.name}
                    </p>
                  )}
                </div>
              </div>
            )}

            {/* Mobile menu button */}
            <button
              onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
              className="xl:hidden p-2 rounded-lg text-slate-300 hover:text-white hover:bg-solar-navy-light focus:outline-none"
              aria-label="Menu"
              aria-expanded={mobileMenuOpen}
            >
              {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
            </button>
          </div>
        </div>
      </div>

      {/* Mobile Menu Dropdown */}
      {mobileMenuOpen && (
        <div className="xl:hidden bg-solar-navy-deep border-b border-solar-navy-border px-3 sm:px-6 pt-2 pb-4 space-y-1 max-h-[calc(100vh-4rem)] overflow-y-auto">
          {navLinks.map(link => {
            const Icon = link.icon;
            return (
              <Link
                key={link.to}
                to={link.to}
                onClick={() => setMobileMenuOpen(false)}
                className={`flex items-center gap-3 px-3 py-2 rounded-lg text-sm font-medium ${
                  isActive(link.to)
                    ? 'bg-solar-teal/15 text-solar-teal border border-solar-teal/30'
                    : 'text-slate-300 hover:text-white hover:bg-solar-navy-light'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span className="truncate">{link.label}</span>
              </Link>
            );
          })}
        </div>
      )}

      {/* Reading progress: a thin line that fills along the bottom edge as the page is scrolled. */}
      <div className="absolute inset-x-0 bottom-0 h-[2px] overflow-hidden" aria-hidden="true">
        <div
          className="h-full bg-gradient-to-r from-solar-teal via-solar-teal to-solar-amber transition-[width,opacity] duration-150 ease-out motion-reduce:transition-none"
          style={{
            width: `${Math.round(scroll.progress * 1000) / 10}%`,
            opacity: scrolled ? 1 : 0,
          }}
        />
      </div>
    </header>
  );
};
