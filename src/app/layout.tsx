import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "DueDesk — Invoice Follow-Up Assistant",
  description:
    "Review and approve Claude-drafted invoice reminders, send on schedule, and track client payment responses.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body className="min-h-screen antialiased">{children}</body>
    </html>
  );
}
