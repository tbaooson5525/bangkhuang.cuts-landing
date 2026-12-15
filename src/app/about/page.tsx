import type { Metadata } from "next";
import { AboutView } from "@/components/about/about-view";

export const metadata: Metadata = {
  title: "About",
  description: "About Takamitsu Motoyoshi, a lifestyle photographer based in Tokyo.",
};

export default function AboutPage() {
  return <AboutView />;
}
