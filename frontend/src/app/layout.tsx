import type { Metadata } from "next";
import "./globals.css";
import { AudioFocus } from '@/components/AudioFocus';

export const metadata: Metadata = {
  title: "BaatCheet · A little closer, one voice note at a time",
  description: "Record a little of your day. Review it in Hindi and English, and keep your family's conversation going."
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="en"><body><AudioFocus/>{children}</body></html>;
}
