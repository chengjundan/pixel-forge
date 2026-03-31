import type { Metadata } from "next";
import { ArtworkDetailClient } from "@/components/gallery/ArtworkDetailClient";

interface Props {
  params: Promise<{ id: string }>;
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { id } = await params;

  const title = `Pixel Art - ${id} | Pixel Forge`;
  const description = "Check out this pixel art created with Pixel Forge!";

  return {
    title,
    description,
    openGraph: {
      title,
      description,
      type: "article",
    },
    twitter: {
      card: "summary_large_image",
      title,
      description,
    },
  };
}

export default async function ArtworkDetailPage({ params }: Props) {
  const { id } = await params;
  return <ArtworkDetailClient artworkId={id} />;
}
