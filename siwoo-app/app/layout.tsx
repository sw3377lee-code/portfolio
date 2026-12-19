import type { Metadata } from "next";
import "./globals.css";
export const metadata: Metadata = { title: "시우의 포트폴리오", description: "게임과 새로운 도전을 좋아하는 이시우의 포트폴리오" };
export default function RootLayout({ children }: { children: React.ReactNode }) {
  return <html lang="ko"><body>{children}</body></html>;
}
