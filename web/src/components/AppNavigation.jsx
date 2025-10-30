import { useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { FeatureIcon } from './icons/featureIcons.jsx';
import { featureCategories } from '../constants/features.js';

function groupPagesByCategory(pages) {
  const buckets = new Map();
  pages.forEach((page) => {
    const categoryKey = page.category || 'operations';
    if (!buckets.has(categoryKey)) {
      buckets.set(categoryKey, []);
    }
    buckets.get(categoryKey).push(page);
  });

  return Array.from(buckets.entries())
    .map(([category, items]) => {
      const categoryMeta = featureCategories[category] || {
        label: category,
        order: Number.MAX_SAFE_INTEGER
      };
      const sortedItems = [...items].sort((a, b) => (a.order ?? 0) - (b.order ?? 0));
      return {
        id: category,
        label: categoryMeta.label,
        order: categoryMeta.order ?? Number.MAX_SAFE_INTEGER,
        items: sortedItems
      };
    })
    .sort((a, b) => a.order - b.order);
}

export default function AppNavigation({ activePage, pages, onSelect }) {
  const grouped = useMemo(() => groupPagesByCategory(pages), [pages]);
  const hasOnboarding = useMemo(() => pages.some((page) => page.id === 'onboarding'), [pages]);
  const [mobileOpen, setMobileOpen] = useState(false);

  useEffect(() => {
    setMobileOpen(false);
  }, [activePage]);

  useEffect(() => {
    if (typeof document === 'undefined') {
      return undefined;
    }
    if (!mobileOpen) {
      return undefined;
    }
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = previousOverflow;
    };
  }, [mobileOpen]);

  const handleSelect = (pageId) => {
    onSelect?.(pageId);
    setMobileOpen(false);
  };

  return (
    <header className="sticky top-0 z-40 border-b border-white/5 bg-gradient-to-b from-slate-950/98 via-slate-950/95 to-slate-900/90 shadow-[0_8px_32px_-8px_rgba(0,0,0,0.4)] backdrop-blur-xl">
      <div className="mx-auto flex max-w-[1600px] items-center justify-between px-4 py-3 sm:px-6 lg:px-8 lg:py-4">
        {/* Left: System Status */}
        <div className="hidden items-center gap-3 lg:flex lg:w-48">
          <div className="flex flex-col">
            <span className="text-[9px] font-medium uppercase tracking-[0.2em] text-slate-500">System Status</span>
            <div className="flex items-center gap-1.5">
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-400 shadow-[0_0_8px_rgba(52,211,153,0.6)]" />
              <span className="text-xs font-medium text-slate-300">Online</span>
            </div>
          </div>
        </div>

        {/* Center: Logo & Branding */}
        <div className="flex flex-1 items-center justify-center gap-4 lg:flex-initial">
          <div className="flex items-center gap-4">
            {/* Enhanced GBSoft Logo */}
            <motion.div
              initial={{ opacity: 0, rotate: -8 }}
              animate={{ opacity: 1, rotate: 0 }}
              transition={{ duration: 0.6 }}
              className="relative"
            >
              <div className="absolute -inset-2 rounded-2xl bg-gradient-to-br from-sky-500/30 via-indigo-500/20 to-purple-500/30 blur-xl" />
              <div className="relative flex h-14 w-14 items-center justify-center overflow-hidden rounded-2xl border border-sky-400/30 bg-gradient-to-br from-sky-500/20 via-slate-900/80 to-indigo-500/20 shadow-[0_8px_24px_-8px_rgba(56,189,248,0.5)]">
                <motion.span
                  animate={{ rotate: [0, 360] }}
                  transition={{ duration: 20, repeat: Infinity, ease: 'linear' }}
                  className="absolute inset-0 bg-[conic-gradient(from_0deg,rgba(59,130,246,0.3),transparent_70%)]"
                />
                <span className="relative text-xl font-display font-bold text-transparent bg-clip-text bg-gradient-to-br from-sky-200 via-sky-300 to-indigo-300">
                  GB
                </span>
              </div>
            </motion.div>

            {/* Company Name */}
            <div className="flex flex-col">
              <motion.h1
                initial={{ opacity: 0, x: -10 }}
                animate={{ opacity: 1, x: 0 }}
                transition={{ delay: 0.1, duration: 0.5 }}
                className="text-2xl font-display font-bold tracking-tight"
              >
                <span className="text-transparent bg-clip-text bg-gradient-to-r from-sky-300 via-sky-200 to-indigo-300">
                  GBSoft
                </span>
              </motion.h1>
              <motion.p
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                transition={{ delay: 0.2, duration: 0.5 }}
                className="text-xs font-medium uppercase tracking-[0.15em] text-slate-400"
              >
                Smart Operations
              </motion.p>
            </div>
          </div>
        </div>

        {/* Right: Menu Buttons */}
        <div className="flex items-center gap-2 lg:w-48 lg:justify-end">
          {hasOnboarding && (
            <button
              type="button"
              onClick={() => handleSelect('onboarding')}
              className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-white/10 bg-white/5 text-slate-300 transition hover:border-sky-400/40 hover:bg-sky-500/10 hover:text-sky-200"
              title="Destek Merkezi"
            >
              <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6">
                <path d="M12 6v6l4 2" />
                <circle cx="12" cy="12" r="9" />
              </svg>
            </button>
          )}
          <button
            type="button"
            onClick={() => setMobileOpen((prev) => !prev)}
            aria-expanded={mobileOpen}
            aria-controls="app-navigation-menu"
            className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-white/10 bg-white/5 text-slate-300 transition hover:border-sky-400/40 hover:bg-sky-500/10 hover:text-sky-200 focus:outline-none focus-visible:ring-2 focus-visible:ring-sky-400/70"
          >
            <span className="sr-only">Menüyü {mobileOpen ? 'kapat' : 'aç'}</span>
            <svg className="h-5 w-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6">
              {mobileOpen ? (
                <path d="M18 6 6 18M6 6l12 12" strokeLinecap="round" strokeLinejoin="round" />
              ) : (
                <>
                  <path d="M4 6h16" strokeLinecap="round" />
                  <path d="M4 12h12" strokeLinecap="round" />
                  <path d="M4 18h16" strokeLinecap="round" />
                </>
              )}
            </svg>
          </button>
        </div>
      </div>

      {/* Navigation Menu */}
      <AnimatePresence>
        {mobileOpen && (
          <>
            <motion.button
              type="button"
              aria-label="Menüyü kapat"
              onClick={() => setMobileOpen(false)}
              className="fixed inset-0 z-40 bg-slate-950/95 backdrop-blur-lg"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.15 }}
            />
            <motion.div
              id="app-navigation-menu"
              className="fixed inset-x-4 top-20 z-50 max-h-[calc(100vh-6rem)] overflow-y-auto rounded-3xl border border-white/20 bg-slate-900 p-6 shadow-[0_24px_80px_-20px_rgba(0,0,0,0.8)] sm:inset-x-6 lg:left-auto lg:right-4 lg:w-[450px] lg:max-w-[90vw]"
              initial={{ opacity: 0, y: -10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -10 }}
              transition={{ duration: 0.15, ease: 'easeOut' }}
            >
              <div className="flex flex-col gap-5">
                {/* Menu Header */}
                <div className="flex items-center justify-between border-b border-white/10 pb-4">
                  <div className="flex flex-col gap-1">
                    <span className="text-xs font-semibold uppercase tracking-[0.2em] text-sky-300">Menü</span>
                    <span className="text-sm text-slate-300">Tüm Modüller</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setMobileOpen(false)}
                    className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-white/10 bg-white/5 text-slate-300 transition hover:border-sky-400/40 hover:bg-sky-500/10 hover:text-sky-200"
                  >
                    <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6">
                      <path d="M18 6 6 18M6 6l12 12" strokeLinecap="round" strokeLinejoin="round" />
                    </svg>
                  </button>
                </div>

                {/* GBSoft Info Card */}
                <div className="rounded-2xl border border-sky-400/20 bg-gradient-to-br from-sky-500/10 via-slate-900/50 to-indigo-500/10 p-4 shadow-[0_8px_24px_-8px_rgba(56,189,248,0.3)]">
                  <div className="flex items-center gap-3">
                    <div className="flex h-12 w-12 items-center justify-center rounded-xl border border-sky-400/30 bg-gradient-to-br from-sky-500/20 to-indigo-500/20 text-sky-200 shadow-[0_4px_16px_-4px_rgba(56,189,248,0.4)]">
                      <span className="text-base font-display font-bold">GB</span>
                    </div>
                    <div className="flex flex-col gap-0.5">
                      <span className="text-sm font-semibold text-white">GBSoft Platform</span>
                      <span className="text-xs text-slate-400">Smart Operations • v1.0</span>
                    </div>
                  </div>
                  {hasOnboarding && (
                    <button
                      type="button"
                      onClick={() => handleSelect('onboarding')}
                      className="mt-3 inline-flex w-full items-center justify-center gap-2 rounded-xl border border-white/10 bg-white/5 px-4 py-2.5 text-sm font-medium text-slate-200 transition hover:border-sky-400/40 hover:bg-sky-500/10 hover:text-sky-100"
                    >
                      <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6">
                        <path d="M12 6v6l4 2" />
                        <circle cx="12" cy="12" r="9" />
                      </svg>
                      Destek Merkezi
                    </button>
                  )}
                </div>

                {/* Navigation Items */}
                <nav className="flex flex-col gap-4" aria-label="Uygulama modülleri">
                  {grouped.map((group) => (
                    <div key={group.id} className="flex flex-col gap-2">
                      <span className="text-[10px] font-semibold uppercase tracking-[0.2em] text-slate-400">
                        {group.label}
                      </span>
                      <div className="flex flex-col gap-2">
                        {group.items.map((item) => {
                          const isActive = item.id === activePage;
                          return (
                            <button
                              key={item.id}
                              type="button"
                              onClick={() => handleSelect(item.id)}
                              aria-current={isActive ? 'page' : undefined}
                              className={`group relative flex items-center justify-between rounded-xl border px-4 py-3.5 text-sm transition focus:outline-none focus-visible:ring-2 focus-visible:ring-sky-400/70 ${
                                isActive
                                  ? 'border-sky-400/40 bg-gradient-to-r from-sky-500/15 to-indigo-500/10 shadow-[0_4px_20px_-8px_rgba(56,189,248,0.5)]'
                                  : 'border-white/8 bg-white/3 hover:border-sky-400/25 hover:bg-sky-500/8'
                              }`}
                            >
                              <span className="flex items-center gap-3">
                                <span
                                  className={`inline-flex h-10 w-10 items-center justify-center rounded-xl border transition ${
                                    isActive
                                      ? 'border-sky-400/40 bg-gradient-to-br from-sky-500/25 to-indigo-500/20 text-sky-200'
                                      : 'border-white/8 bg-white/5 text-slate-400 group-hover:border-sky-400/25 group-hover:bg-sky-500/10 group-hover:text-sky-300'
                                  }`}
                                >
                                  <FeatureIcon name={item.icon} className="h-4 w-4" />
                                </span>
                                <span className="text-left">
                                  <span className={`block font-medium ${isActive ? 'text-white' : 'text-slate-200 group-hover:text-white'}`}>
                                    {item.label}
                                  </span>
                                  {item.description && (
                                    <span className="mt-0.5 block text-xs text-slate-400">{item.description}</span>
                                  )}
                                </span>
                              </span>
                              {item.badge && (
                                <span className="rounded-lg border border-white/10 bg-white/10 px-2 py-1 text-[9px] font-semibold uppercase tracking-wider text-slate-200">
                                  {item.badge}
                                </span>
                              )}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  ))}
                </nav>
              </div>
            </motion.div>
          </>
        )}
      </AnimatePresence>
    </header>
  );
}
