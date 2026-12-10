import { notFound } from "next/navigation";
import WatchPlayerPage from "@/components/watch-player-page";

type WatchSearchParams = {
  detailPath?: string;
  type?: string;
  sea?: string;
  eps?: string;
  title?: string;
};

export default async function WatchPage({
  searchParams,
}: {
  searchParams: Promise<WatchSearchParams>;
}) {
  const params = await searchParams;
  if (!params.detailPath) notFound();

  return (
    <WatchPlayerPage
      detailPath={params.detailPath}
      type={Number(params.type) || 1}
      sea={Number(params.sea) || 0}
      eps={Number(params.eps) || 0}
      title={params.title ?? "Now watching"}
    />
  );
}
