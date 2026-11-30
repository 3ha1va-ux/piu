import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "პირადი კაბინეტი",
  description: "მართეთ თქვენი პროფილი და განცხადებები piu.ge-ზე.",
  robots: {
    index: false,
    follow: false,
  },
};

export default function ProfileLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return children;
}
