import localFont from "next/font/local";

// Fontsource Variable 5.3.1, Latin subset. OFL licenses are bundled in ./fonts.
export const spaceGrotesk = localFont({
  src: "./fonts/space-grotesk-latin-wght-normal.woff2",
  weight: "600",
  variable: "--font-space-grotesk",
  display: "swap",
});

export const hankenGrotesk = localFont({
  src: "./fonts/hanken-grotesk-latin-wght-normal.woff2",
  weight: "400 700",
  variable: "--font-hanken-grotesk",
  display: "swap",
});
