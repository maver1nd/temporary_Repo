import type { Metadata } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: "TeckTrek'26 — Competition Results & Winner Reveal Portal",
  description:
    'Official competition results, live release countdown, and participant directory for TeckTrek’26.',
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en">
      <body className="bg-navy-bg text-text-primary font-sans antialiased selection:bg-accent-purple/30 selection:text-text-primary">
        {children}
      </body>
    </html>
  );
}
