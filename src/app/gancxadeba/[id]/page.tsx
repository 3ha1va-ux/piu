import type { Metadata } from "next";
import { notFound } from "next/navigation";
import SiteHeader from "@/components/SiteHeader";
import SiteFooter from "@/components/SiteFooter";
import ListingDetailView from "@/components/ListingDetailView";
import { getListingById } from "@/lib/getListing";
import { markerCaption } from "@/lib/markerStyles";

// Edge ISR cache: handles viral traffic spikes (1,000+ req/s) at $0 cost.
// Owner edits/deletions call revalidatePath() to refresh immediately.
export const revalidate = 60;
export const dynamicParams = true;

export async function generateStaticParams() {
  return [];
}

type PageProps = {
  params: Promise<{ id: string }>;
};

export async function generateMetadata({
  params,
}: PageProps): Promise<Metadata> {
  const { id } = await params;
  const listing = await getListingById(decodeURIComponent(id));
  if (!listing) return { title: "განცხადება" };

  const toneLabel =
    listing.tone === "lost"
      ? "🚨 დაიკარგა!"
      : listing.tone === "found"
      ? "🎉 ნაპოვნია!"
      : "🏡 ჩუქდება!";
  const rewardLabel = listing.reward ? ` · 🎁 ჯილდო: ${listing.reward}` : "";
  const title = `${toneLabel} ${listing.animal} "${listing.name || "უცნობი"}" · ${listing.place}${rewardLabel}`;
  const description =
    listing.description ||
    `${markerCaption(listing.animal, listing.tone)} — ${listing.place}. დაეხმარეთ პატრონთან დაბრუნებაში!`;
  const coverIdx = listing.mainPhotoIndex ?? 0;
  const rawPhoto =
    listing.photoUrls?.[coverIdx] ||
    listing.photoUrls?.[0] ||
    listing.photoIconUrl;
  const photoUrl = rawPhoto
    ? rawPhoto.startsWith("http")
      ? rawPhoto
      : `https://piu.ge${rawPhoto}`
    : "https://piu.ge/og-image.jpg";
  const pageUrl = `https://piu.ge/gancxadeba/${encodeURIComponent(listing.id)}`;

  return {
    title,
    description,
    alternates: {
      canonical: pageUrl,
    },
    openGraph: {
      title,
      description,
      url: pageUrl,
      siteName: "piu.ge — დაკარგული ცხოველების პლატფორმა",
      locale: "ka_GE",
      type: "article",
      images: [
        {
          url: photoUrl,
          width: 1200,
          height: 630,
          alt: listing.name || listing.animal,
        },
      ],
    },
    twitter: {
      card: "summary_large_image",
      title,
      description,
      images: [photoUrl],
    },
  };
}

export default async function ListingDetailPage({ params }: PageProps) {
  const { id } = await params;
  const listing = await getListingById(decodeURIComponent(id));
  if (!listing) notFound();

  const coverPhoto =
    listing.photoUrls?.[listing.mainPhotoIndex ?? 0] ||
    listing.photoUrls?.[0] ||
    listing.photoIconUrl;

  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "ItemPage",
    name: `${listing.kind} ${listing.animal} "${listing.name}"`,
    description:
      listing.description ||
      `${listing.kind} ${listing.animal} — ${listing.place}`,
    image: coverPhoto,
    mainEntity: {
      "@type": "Thing",
      name: listing.name,
      category: listing.animal,
      description: listing.description,
      location: {
        "@type": "Place",
        name: listing.place,
        geo: {
          "@type": "GeoCoordinates",
          latitude: listing.lat,
          longitude: listing.lng,
        },
      },
    },
  };

  return (
    <div className="flex min-h-screen flex-col bg-[linear-gradient(180deg,#e5efe9_0%,#eef4f0_260px,#eef4f0_100%)]">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify(jsonLd).replace(/</g, "\\u003c"),
        }}
      />
      <SiteHeader />

      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-4 sm:px-6 md:py-5">
        <ListingDetailView listing={listing} />
      </main>

      <SiteFooter />
    </div>
  );
}
