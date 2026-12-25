import type { Metadata } from "next";
import { Archivo, Literata } from "next/font/google";
import { AuthProvider } from "@/lib/auth-context";
import { ToastProvider } from "@/components/ui/Toast";
import BottomNav from "@/components/layout/BottomNav";
import "./globals.css";

const archivo = Archivo({ subsets: ["latin", "latin-ext"], axes: ["wdth"], variable: "--font-archivo", display: "swap" });
const literata = Literata({ subsets: ["latin", "latin-ext"], style: ["normal", "italic"], variable: "--font-literata", display: "swap" });

// Mode clair par défaut ; le choix de l'utilisateur est mémorisé par AuthGuard
const THEME_SCRIPT = `try{if(localStorage.getItem("colorTheme")!=="dark")document.body.classList.add("light-mode")}catch(e){document.body.classList.add("light-mode")}`;

export const metadata: Metadata = {
  title: "CogniScroll — Apprends en scrollant",
  description: "Transforme ton temps d'écran en apprentissage actif. Des leçons de culture générale approfondies, des quiz et des révisions, dans huit thèmes.",
  keywords: ["apprentissage", "culture générale", "quiz", "éducation", "micro-learning", "IA"],
  authors: [{ name: "CogniScroll" }],
  icons: {
    icon: "/cogniscroll-logo.svg",
    apple: "/cogniscroll-logo.svg",
  },
  openGraph: {
    title: "CogniScroll — Apprends en scrollant",
    description: "Transforme ton temps d'écran en apprentissage actif.",
    type: "website",
  },
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="fr" className={`${archivo.variable} ${literata.variable}`} suppressHydrationWarning>
      <head>
        <link rel="manifest" href="/manifest.json" />
        <meta name="theme-color" content="#0E5A47" />
        {/* iPhone / iPad PWA */}
        <meta name="apple-mobile-web-app-capable" content="yes" />
        <meta name="apple-mobile-web-app-status-bar-style" content="black-translucent" />
        <meta name="apple-mobile-web-app-title" content="CogniScroll" />
        <link rel="apple-touch-icon" href="/cogniscroll-logo.svg" />
        <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover" />
      </head>
      <body suppressHydrationWarning>
        <script dangerouslySetInnerHTML={{ __html: THEME_SCRIPT }} />
        <AuthProvider>
          <ToastProvider>
            {children}
            <BottomNav />
          </ToastProvider>
        </AuthProvider>
      </body>
    </html>
  );
}
