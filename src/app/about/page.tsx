import type { Metadata } from "next";
import Link from "next/link";
import { SITE_URL } from "@/lib/siteUrl";

export const metadata: Metadata = {
  title: { absolute: "About RouteLab: GPX route editor and effort analyser" },
  description:
    "How RouteLab works: edit GPX routes, read elevation and grade, and compare activities by flat-equivalent effort (Minetti cost of transport). Free, and your files stay in your browser.",
  alternates: { canonical: "/about" },
};

const FAQ = [
  {
    q: "Is RouteLab free?",
    a: "Yes. There is nothing to install and no account to create.",
  },
  {
    q: "Are my GPX files uploaded?",
    a: "No. Files are read and processed in your browser. The one exception is the optional Share link, which uploads the active route (and, if you choose, imported routes as distance and elevation only, with no coordinates) and deletes it after 90 days.",
  },
  {
    q: "What is flat-equivalent effort?",
    a: "RouteLab uses the Minetti cost-of-transport model to convert distance and grade into the flat distance that would take the same effort. A steep climb counts for more than the same distance on the flat.",
  },
  {
    q: "How do I compare two activities?",
    a: "Open a route as the reference, import another GPX activity, and select a section on the elevation chart. RouteLab shows how far that effort would carry you along the reference route's terrain.",
  },
  {
    q: "Which files and exports are supported?",
    a: "GPX files open directly, and you can drop several at once. Charts export as images and stats as CSV.",
  },
];

const jsonLd = {
  "@context": "https://schema.org",
  "@type": "FAQPage",
  mainEntity: FAQ.map(({ q, a }) => ({
    "@type": "Question",
    name: q,
    acceptedAnswer: { "@type": "Answer", text: a },
  })),
};

export default function About() {
  return (
    // The app shell clips overflow on html/body, so this page scrolls itself.
    <main className="bg-background text-foreground h-[100dvh] overflow-y-auto">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd).replace(/</g, "\\u003c") }}
      />
      <article className="mx-auto flex max-w-2xl flex-col gap-8 px-6 py-12">
        <header className="flex flex-col gap-3">
          <p className="eyebrow text-muted-foreground text-xs">By Adventurizer</p>
          <h1 className="font-display text-4xl font-bold tracking-wide uppercase">
            Route<span className="text-primary">Lab</span>
          </h1>
          <p className="text-muted-foreground">
            RouteLab is a free GPX route editor and analyser. Plan routes on the map, read the elevation profile and grade, and see how far your
            effort carries you along real terrain.
          </p>
          <Link href="/" className="w-fit text-sm font-medium underline underline-offset-4">
            Open RouteLab
          </Link>
        </header>

        <section className="flex flex-col gap-3">
          <h2 className="font-display text-2xl font-semibold uppercase">What you can do</h2>
          <ul className="text-muted-foreground list-disc space-y-2 pl-5">
            <li>Draw routes that snap to paths and roads, drag points, and add waypoints.</li>
            <li>Open several GPX files, then rename, recolor, reorder, duplicate, hide and export them.</li>
            <li>Select a section on the elevation chart for distance, gain and loss, grade and flat-equivalent effort.</li>
            <li>Import other activities and compare them against a reference route, including equal-effort and cascade views.</li>
            <li>Switch between satellite, OpenStreetMap, topographic and cycling maps, with hillshade and 3D terrain.</li>
            <li>Share a read-only link to a route that expires after 90 days.</li>
          </ul>
        </section>

        <section className="flex flex-col gap-4">
          <h2 className="font-display text-2xl font-semibold uppercase">Questions</h2>
          {FAQ.map(({ q, a }) => (
            <div key={q}>
              <h3 className="font-semibold">{q}</h3>
              <p className="text-muted-foreground mt-1">{a}</p>
            </div>
          ))}
        </section>

        <footer className="text-muted-foreground text-xs">
          <a href={SITE_URL} className="underline underline-offset-4">
            {SITE_URL.replace(/^https?:\/\//, "")}
          </a>
        </footer>
      </article>
    </main>
  );
}
