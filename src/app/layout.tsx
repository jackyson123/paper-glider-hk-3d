import type { Metadata, Viewport } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "紙藝滑翔機：飛越維港 · Paper Glider HK 3D",
  description:
    "一摺一拋，揸住紙飛機飛越維港立體紙雕。3 款摺機、3 個模式、12 個會彈起嘅香港地標。Built with Next.js and Three.js.",
  applicationName: "Paper Glider HK 3D",
  authors: [{ name: "Jacky", url: "https://github.com/jackyson123" }],
  keywords: ["paper glider", "紙飛機", "維港", "香港", "papercraft", "Three.js", "Next.js", "arcade"],
  openGraph: {
    title: "紙藝滑翔機：飛越維港 · Paper Glider HK 3D",
    description: "一摺一拋，飛越維港紙雕。",
    type: "website",
  },
  icons: { icon: "/icon.svg" },
};

export const viewport: Viewport = {
  themeColor: "#FBF7EE",
  width: "device-width",
  initialScale: 1,
  maximumScale: 1,
  userScalable: false,
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="zh-Hant-HK">
      <body>{children}</body>
    </html>
  );
}
