import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "ბედნიერი ისტორიები",
  description:
    "შინაური ცხოველები, რომლებიც საზოგადოებისა და piu.ge-ს დახმარებით დაუბრუნდნენ თავიანთ პატრონებს ან იპოვეს ახალი მზრუნველი ოჯახი.",
  alternates: {
    canonical: "https://piu.ge/istoriebi",
  },
};

export default function HappyStoriesLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return children;
}
