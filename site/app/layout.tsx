import type { Metadata } from "next";
import { headers } from "next/headers";
import "./globals.css";
import "./print.css";

const title = "Puzzle Worksheets | Printable Math Puzzles";
const description =
  "Teachers can generate fresh printable worksheets for Symbol Grid, KenKen, and Golf math puzzles.";
const socialImage = {
  url: "/og.png",
  width: 1730,
  height: 909,
  alt: "Puzzle Worksheets — fresh printable math puzzles with zero prep",
};

function firstForwardedValue(value: string | null): string | undefined {
  return value?.split(",", 1)[0]?.trim() || undefined;
}

function requestOrigin(requestHeaders: Headers): URL {
  const host =
    firstForwardedValue(requestHeaders.get("x-forwarded-host")) ??
    firstForwardedValue(requestHeaders.get("host")) ??
    "localhost";
  const forwardedProtocol = firstForwardedValue(
    requestHeaders.get("x-forwarded-proto"),
  );
  const protocol =
    forwardedProtocol === "http" || forwardedProtocol === "https"
      ? forwardedProtocol
      : /^(?:localhost|127\.0\.0\.1|\[::1\])(?::\d+)?$/i.test(host)
        ? "http"
        : "https";

  try {
    const origin = new URL(`${protocol}://${host}`);
    if (
      origin.username ||
      origin.password ||
      origin.pathname !== "/" ||
      origin.search ||
      origin.hash
    ) {
      throw new TypeError("Invalid request host");
    }
    return origin;
  } catch {
    return new URL("http://localhost/");
  }
}

export function metadataForOrigin(origin: URL): Metadata {
  return {
    title,
    description,
    metadataBase: origin,
    icons: {
      icon: "/favicon.svg",
      shortcut: "/favicon.svg",
    },
    openGraph: {
      type: "website",
      title,
      description,
      siteName: "Puzzle Worksheets",
      url: origin,
      images: [socialImage],
    },
    twitter: {
      card: "summary_large_image",
      title,
      description,
      images: [socialImage],
    },
  };
}

export async function generateMetadata(): Promise<Metadata> {
  return metadataForOrigin(requestOrigin(await headers()));
}

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
