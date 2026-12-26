import type { Metadata } from 'next';
export const dynamic = 'force-dynamic';
export const metadata: Metadata = { title: 'BaatCheet · परिवार का संदेश', robots: { index: false, follow: false }, referrer: 'no-referrer' };
export default function CardLayout({ children }: { children: React.ReactNode }) { return children; }
