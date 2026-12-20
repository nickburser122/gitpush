import { readFileSync } from "node:fs";
import "@fontsource-variable/inter";
import "@fontsource-variable/jetbrains-mono";
import "./globals.css";
import "./appearance.css";
export const metadata = {
  referrer: "no-referrer" as const,
  icons: { apple: "/icon.png" },
  title: "Gitpush — Git workspace",
  description: "Review changes and push commits to GitHub and GitLab.",
};
export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <script
          dangerouslySetInnerHTML={{
            __html: readFileSync("public/appearance.js", "utf8"),
          }}
        />
      </head>
      <body>{children}</body>
    </html>
  );
}
