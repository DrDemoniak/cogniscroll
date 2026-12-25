'use client';

/**
 * components/layout/BottomNav.tsx
 * Navigation fixe en bas d'écran, sur mobile et une fois connecté.
 */

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import Icon, { type IconName } from '@/components/ui/Icon';
import { useAuth } from '@/lib/auth-context';

const TABS: Array<{ href: string; label: string; icon: IconName }> = [
  { href: '/dashboard', label: 'Accueil', icon: 'home' },
  { href: '/learn', label: 'Apprendre', icon: 'plus' },
  { href: '/reviews', label: 'Réviser', icon: 'cards' },
  { href: '/history', label: 'Leçons', icon: 'book' },
  { href: '/profile', label: 'Profil', icon: 'user' },
];

export default function BottomNav() {
  const pathname = usePathname();
  const { user } = useAuth();
  if (!user) return null;

  return (
    <nav className="bottom-nav" aria-label="Navigation principale">
      {TABS.map(({ href, label, icon }) => {
        const active = pathname?.startsWith(href);
        return (
          <Link key={href} href={href} className={`bottom-nav-item ${active ? 'active' : ''}`} aria-current={active ? 'page' : undefined}>
            <Icon name={icon} size={22} />
            <span className="bottom-nav-label">{label}</span>
          </Link>
        );
      })}
    </nav>
  );
}
