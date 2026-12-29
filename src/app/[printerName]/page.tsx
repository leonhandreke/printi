import type { Metadata } from 'next';
import PrinterPage from './PrinterPage';

export async function generateMetadata({ params }: { params: Promise<{ printerName: string }> }): Promise<Metadata> {
  const { printerName } = await params;
  return { manifest: `/${printerName}/manifest.json` };
}

export default function Page() {
  return <PrinterPage />;
}
