import type { Metadata, Viewport } from 'next';
import { Courgette, Itim } from 'next/font/google';
import Link from 'next/link';

export const dynamic = 'force-dynamic';

const courgette = Courgette({ weight: '400', subsets: ['latin'], variable: '--font-courgette' });
const itim = Itim({ weight: '400', subsets: ['latin'], variable: '--font-itim' });

export const metadata: Metadata = {
  title: 'printi',
  description: "Send your pictures to the world's fastest photo printer!",
  authors: [{ name: 'Fons van der Plas', url: 'https://github.com/fonsp' }],
};

export const viewport: Viewport = {
  themeColor: '#FFEFEF',
  userScalable: false,
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en" className={`${courgette.variable} ${itim.variable}`}>
      <body>
        {children}
        <footer>
          <a href="https://github.com/fons-/printi/blob/master/README.md" rel="help">What is printi?</a>
          <Link href="/help">Help!</Link>
        </footer>
      </body>
    </html>
  );
}
