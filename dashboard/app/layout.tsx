import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Coffee Chain Dashboard",
  description: "Staff and owner management dashboard",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
