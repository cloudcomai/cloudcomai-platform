export function screenFromLocation(location, passwordResetPresent = false) {
  if (passwordResetPresent) return 'reset';

  const rawPathname = String(location?.pathname || '/').toLowerCase();
  const pathname = rawPathname.length > 1 ? rawPathname.replace(/\/+$/, '') : rawPathname;
  if (pathname === '/terms') return 'terms';
  if (pathname === '/privacy') return 'privacy';

  const route = String(location?.hash || '').replace(/^#/, '').toLowerCase();
  if (route.startsWith('invite=')) return 'invite';
  if (route === 'app' || route.startsWith('app/')) return 'app';
  if (['login', 'register', 'forgot'].includes(route)) return route;
  return 'home';
}
