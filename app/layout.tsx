import type { Metadata } from 'next';
import { Geist, Geist_Mono, MuseoModerno } from 'next/font/google';
import { BRAND } from '@/lib/schemas/common';
import './globals.css';

// The DSW (Devsomeware) type: Geist for text, Geist Mono for labels, Museo Moderno 700 for display (08 §4).
const geistSans = Geist({ subsets: ['latin'], display: 'swap', variable: '--font-geist-sans' });
const geistMono = Geist_Mono({ subsets: ['latin'], display: 'swap', variable: '--font-geist-mono' });
const museoModerno = MuseoModerno({
  subsets: ['latin'],
  display: 'swap',
  weight: '700',
  variable: '--font-museo-moderno',
});

// Dark is DSW's own look and the default; a saved choice from ThemeToggle wins. Runs before first paint, so no flash
// (node_modules/next/dist/docs/01-app/02-guides/preventing-flash-before-hydration.md, "Themes"). The catch is that
// guide's: localStorage throws in some private windows, and the page then stays dark.
const themeScript = `(function(){try{if(localStorage.getItem("theme")==="light")document.documentElement.dataset.theme="light"}catch(e){}})()`;

export const metadata: Metadata = {
  title: { default: BRAND.product, template: `%s · ${BRAND.product}` },
  description: `Courses, live classes and tests on ${BRAND.product}.`,
};

export default function RootLayout({ children }: LayoutProps<'/'>) {
  return (
    <html
      lang="en"
      data-theme="dark"
      suppressHydrationWarning
      className={`${geistSans.variable} ${geistMono.variable} ${museoModerno.variable}`}
    >
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeScript }} />
      </head>
      <body>{children}</body>
    </html>
  );
}
