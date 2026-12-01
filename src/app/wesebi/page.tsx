import type { Metadata } from "next";
import WesebiContent from "./WesebiContent";

export const metadata: Metadata = {
  title: "წესები და უსაფრთხოება",
  description:
    "piu.ge-ს გამოყენების წესები, განცხადების განთავსების პირობები და თაღლითებისგან თავდაცვის უსაფრთხოების გზამკვლევი.",
  alternates: {
    canonical: "https://piu.ge/wesebi",
  },
};

export default function RulesPage() {
  return <WesebiContent />;
}
