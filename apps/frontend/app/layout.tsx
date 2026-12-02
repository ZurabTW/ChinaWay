import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import './shell.css';

export const metadata: Metadata = { title: 'Trust Way', icons: { icon: 'data:,' } };

export default function RootLayout({ children }: { children: ReactNode }) {
  return <html lang="ru"><body>{children}</body></html>;
}
