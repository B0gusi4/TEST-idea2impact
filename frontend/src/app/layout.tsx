import type { Metadata } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: 'KrokPoKroku — Fundacja Infiro | Idea2Impact 2026',
  description: 'Diagnoza zaległości z matematyki dla korepetytora i motywacja ucznia między zajęciami.',
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="pl">
      <body className="min-h-screen antialiased">{children}</body>
    </html>
  );
}
