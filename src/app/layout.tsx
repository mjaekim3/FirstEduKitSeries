import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";
import { auth } from "@/auth";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "FirstEduKit Series",
  description: "선생님을 위한 도구 모음",
};

export default async function RootLayout({ children }: LayoutProps<"/">) {
  const email = (await auth())?.user?.email;
  return (
    <html
      lang="en"
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col">
        {children}
        {email && (
          <div className="fixed top-3 right-3 z-50 rounded-full bg-black/50 px-3 py-1 text-xs text-white backdrop-blur" title="로그인한 계정">
            {email}
          </div>
        )}
      </body>
    </html>
  );
}
