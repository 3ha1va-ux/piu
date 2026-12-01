import type { Metadata } from "next";
import RchevebiContent from "./RchevebiContent";

export const metadata: Metadata = {
  title: "რჩევები და გზამკვლევი",
  description:
    "რა უნდა გააკეთოთ თუ ცხოველი დაგეკარგათ ან იპოვეთ? ნაბიჯ-ნაბიჯ გზამკვლევი, თავშესაფრების კონტაქტები და ცხელი ხაზები.",
  alternates: {
    canonical: "https://piu.ge/rchevebi",
  },
};

export default function TipsPage() {
  return <RchevebiContent />;
}
