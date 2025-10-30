import { useCallback, useEffect, useMemo, useState } from 'react';

const listeners = new Set();

function readLocation() {
  const { pathname, search, hash } = window.location;
  return {
    pathname,
    search,
    hash,
    key: `${pathname}${search}${hash}`
  };
}

function notifyListeners() {
  const nextLocation = readLocation();
  listeners.forEach((listener) => {
    try {
      listener(nextLocation);
    } catch (error) {
      console.error('[useRoute] listener failed', error);
    }
  });
}

export function navigateTo(path, options = {}) {
  const target = typeof path === 'string' ? path : '/';
  const method = options.replace ? 'replaceState' : 'pushState';
  window.history[method]({}, '', target);
  notifyListeners();
}

export function useRoute() {
  const [location, setLocation] = useState(() => readLocation());

  useEffect(() => {
    const handle = (nextLocation) => {
      setLocation(nextLocation);
    };

    listeners.add(handle);
    return () => {
      listeners.delete(handle);
    };
  }, []);

  useEffect(() => {
    const handlePop = () => {
      notifyListeners();
    };

    window.addEventListener('popstate', handlePop);
    window.addEventListener('hashchange', handlePop);

    return () => {
      window.removeEventListener('popstate', handlePop);
      window.removeEventListener('hashchange', handlePop);
    };
  }, []);

  const navigate = useCallback((path, options) => {
    navigateTo(path, options);
  }, []);

  const query = useMemo(() => new URLSearchParams(location.search), [location.search]);
  const segments = useMemo(() => location.pathname.split('/').filter(Boolean), [location.pathname]);

  return {
    location,
    pathname: location.pathname,
    search: location.search,
    hash: location.hash,
    query,
    segments,
    navigate
  };
}
