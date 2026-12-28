import type { Metadata } from "next";
import "./globals.css";
import { AudioFocus } from '@/components/AudioFocus';

export const metadata: Metadata = {
  title: "BaatCheet · A little closer, one voice note at a time",
  description: "Private family voice notes across 11 languages. Review the meaning, share a voice card, and keep the conversation going."
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="en"><body><AudioFocus/>{children}</body></html>;
}
