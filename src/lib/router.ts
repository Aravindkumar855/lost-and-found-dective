import type { AppView } from '../types/findit';

export interface ParsedRoute {
  view: AppView;
  reportId: string | null;
}

const STATIC_PATH_TO_VIEW: Record<string, AppView> = {
  '/': 'landing',
  '/catalog': 'discover',
  '/dashboard': 'dashboard',
  '/map': 'map',
  '/tags': 'tags',
  '/report/lost': 'report-lost',
  '/report/found': 'report-found',
  '/settings': 'settings',
  '/admin': 'admin',
};

const VIEW_TO_STATIC_PATH: Record<Exclude<AppView, 'item-detail' | 'not-found'>, string> = {
  landing: '/',
  discover: '/catalog',
  dashboard: '/dashboard',
  map: '/map',
  tags: '/tags',
  'report-lost': '/report/lost',
  'report-found': '/report/found',
  settings: '/settings',
  admin: '/admin',
};

export function normalizePathname(rawPath: string): string {
  if (!rawPath || typeof rawPath !== 'string') return '/';
  const withoutQuery = rawPath.split(/[?#]/)[0] || '/';
  const trimmed = withoutQuery.trim();
  if (!trimmed || trimmed === '/') return '/';
  const withLeading = trimmed.startsWith('/') ? trimmed : `/${trimmed}`;
  return withLeading.replace(/\/+$/, '') || '/';
}

export function parseRouteFromPath(rawPath: string): ParsedRoute {
  const path = normalizePathname(rawPath);

  const staticView = STATIC_PATH_TO_VIEW[path];
  if (staticView) {
    return { view: staticView, reportId: null };
  }

  const itemMatch = path.match(/^\/items\/([A-Za-z0-9_-]{3,80})$/);
  if (itemMatch?.[1]) {
    return { view: 'item-detail', reportId: itemMatch[1] };
  }

  return { view: 'not-found', reportId: null };
}

export function buildPathForView(view: AppView, reportId?: string | null): string | null {
  if (view === 'not-found') return null;
  if (view === 'item-detail') {
    return reportId ? `/items/${encodeURIComponent(reportId)}` : '/catalog';
  }
  return VIEW_TO_STATIC_PATH[view];
}
