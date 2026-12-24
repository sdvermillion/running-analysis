import type { Metadata } from "next";
import Link from "next/link";
import RouteTool from "@/components/RouteTool";
import { loadShare } from "@/lib/share/load";

// A shared link is for whoever was sent it, not for search engines.
export const metadata: Metadata = { robots: { index: false, follow: false } };

function Gone({ title, body }: { title: string; body: string }) {
  return (
    <main className="bg-background text-foreground grid h-[100dvh] place-items-center p-6">
      <div className="max-w-sm text-center">
        <h1 className="font-display text-3xl font-bold">{title}</h1>
        <p className="text-muted-foreground mt-2 text-sm">{body}</p>
        <Link href="/" className="mt-5 inline-block text-sm font-medium underline underline-offset-4">
          Open RouteLab
        </Link>
      </div>
    </main>
  );
}

export default async function SharedRoute({ params }: PageProps<"/s/[id]">) {
  const { id } = await params;
  const found = await loadShare(id);
  if (found.status === "missing") {
    return <Gone title="Link not found" body="This link doesn't exist, or its owner stopped sharing it." />;
  }
  if (found.status === "expired") {
    return <Gone title="Link expired" body="Shared links are kept for 90 days. Ask for a new one." />;
  }
  return <RouteTool share={found.share.snapshot} />;
}
