import type { Metadata } from "next";
import PrivacyContent from "./PrivacyContent";

export const metadata: Metadata = {
  title: "კონფიდენციალურობის პოლიტიკა",
  description:
    "piu.ge-ს პერსონალურ მონაცემთა დაცვისა და კონფიდენციალურობის პოლიტიკა. შეიტყვეთ, როგორ ვიცავთ თქვენს მონაცემებს.",
  alternates: {
    canonical: "https://piu.ge/privacy",
  },
};

export default function PrivacyPage() {
  return <PrivacyContent />;
}
