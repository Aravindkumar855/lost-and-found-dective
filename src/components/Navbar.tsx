import React, { useState } from 'react';
import { ArrowRight, Menu, X } from 'lucide-react';
import { useFindIt } from '../context/FindItContext';
import type { AppView } from '../types/findit';
import { BrandMark } from './ui/DesignSystem';

export function Navbar() {
  const {
    view,
    setView,
    currentUser,
    isFirebaseAuthenticated,
    setAuthModalOpen,
    setDiscoverTypeFilter,
  } = useFindIt();

  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const navItems: Array<{ id: AppView; label: string }> = [
    { id: 'discover', label: 'Browse Items' },
    { id: 'dashboard', label: 'Dashboard' },
    { id: 'map', label: 'Location Map' },
    { id: 'tags', label: 'Smart Tags' },
  ];

  const handleNav = (next: AppView) => {
    if (next === 'discover') setDiscoverTypeFilter('all');
    setView(next);
    setMobileMenuOpen(false);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  return (
    <header className="sticky top-0 z-40 bg-white/95 backdrop-blur-md border-b border-slate-200/90">
      <div className="max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-8">
        {/* Zone 1: Single-line Brand Wordmark */}
        <button
          type="button"
          onClick={() => handleNav('landing')}
          className="focus-visible:outline-2 rounded-lg"
          aria-label="Lost & Found Detective Home"
        >
          <BrandMark />
        </button>

        {/* Zone 2: 4 Clean Single-Line Text Navigation Links */}
        <nav
          aria-label="Primary Navigation"
          className="hidden md:flex items-center gap-7 text-sm font-medium text-slate-600"
        >
          {navItems.map((item) => {
            const active = view === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleNav(item.id)}
                className={`py-1 whitespace-nowrap shrink-0 transition-colors border-b-2 ${
                  active
                    ? 'text-[#0B1120] font-semibold border-[#4F46E5]'
                    : 'border-transparent hover:text-[#0B1120]'
                }`}
              >
                {item.label}
              </button>
            );
          })}
        </nav>

        {/* Zone 3: Sign In + Prominent Primary CTA */}
        <div className="flex items-center gap-4 shrink-0">
          <button
            type="button"
            onClick={() => setAuthModalOpen(true)}
            className="hidden sm:inline-flex text-sm font-medium text-slate-600 hover:text-[#0B1120] transition-colors whitespace-nowrap shrink-0"
          >
            {isFirebaseAuthenticated ? currentUser.name.split(' ')[0] : 'Sign In'}
          </button>

          <button
            type="button"
            onClick={() => handleNav('report-lost')}
            className="hidden sm:inline-flex items-center gap-1.5 px-4 py-2 text-sm font-semibold text-white bg-[#4F46E5] hover:bg-[#4338CA] rounded-lg transition-colors whitespace-nowrap shrink-0"
          >
            Report Lost Item
            <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
          </button>

          <button
            type="button"
            onClick={() => setMobileMenuOpen((prev) => !prev)}
            aria-label={mobileMenuOpen ? 'Close navigation menu' : 'Open navigation menu'}
            aria-expanded={mobileMenuOpen}
            className="md:hidden w-10 h-10 rounded-lg border border-slate-200 text-slate-700 hover:bg-slate-50 flex items-center justify-center"
          >
            {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
        </div>
      </div>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div className="md:hidden border-t border-slate-200 bg-white px-4 py-4 space-y-1.5 shadow-lg">
          {navItems.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => handleNav(item.id)}
              className="w-full text-left px-3.5 py-2.5 rounded-lg text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              {item.label}
            </button>
          ))}
          <button
            type="button"
            onClick={() => handleNav('report-found')}
            className="w-full text-left px-3.5 py-2.5 rounded-lg text-sm font-medium text-slate-700 hover:bg-slate-50"
          >
            Report Found Item
          </button>
          <div className="pt-2.5 mt-2 border-t border-slate-100 grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => {
                setMobileMenuOpen(false);
                setAuthModalOpen(true);
              }}
              className="px-3.5 py-2.5 text-sm font-medium text-[#0B1120] border border-slate-200 rounded-lg"
            >
              {isFirebaseAuthenticated ? 'Account' : 'Sign In'}
            </button>
            <button
              type="button"
              onClick={() => handleNav('report-lost')}
              className="px-3.5 py-2.5 text-sm font-semibold text-white bg-[#4F46E5] rounded-lg"
            >
              Report Lost
            </button>
          </div>
        </div>
      )}
    </header>
  );
}
