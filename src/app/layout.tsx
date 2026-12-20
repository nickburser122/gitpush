import "@fontsource-variable/inter";
import "@fontsource-variable/jetbrains-mono";
import "./globals.css";
export const viewport = { themeColor: "#0a0d11" };
export const metadata = {
  referrer: "no-referrer" as const,
  icons: { apple: "/icon.png" },
  title: "Gitpush — Git workspace",
  description: "Review changes and push commits to GitHub and GitLab.",
};
export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
