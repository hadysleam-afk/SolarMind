import React, { useEffect } from 'react';
import { Outlet, useLocation } from 'react-router-dom';
import { Navbar } from './Navbar';
import { Footer } from './Footer';
import { CurrentInspectionChip } from '../common/CurrentInspectionChip';

export const AppLayout: React.FC = () => {
  const { pathname } = useLocation();

  // Every section opens at its own top. Without this a visitor arrived halfway down the
  // next page, at whatever offset the previous page had left behind.
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [pathname]);

  return (
    <div className="flex flex-col min-h-screen bg-solar-navy-deep text-slate-100">
      <Navbar />
      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-6">
        <Outlet />
      </main>
      <Footer />
      {/* The uploaded panel photo follows the visitor from section to section. */}
      <CurrentInspectionChip />
    </div>
  );
};
