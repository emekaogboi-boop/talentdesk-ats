import { ArticleCover } from "@/components/article-cover";
import { ArrowLeft, ArrowRight } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { ArticleCard, ArticleMeta } from "@/components/journal";
import { SiteFooter } from "@/components/careers-sections";
import { SiteHeader } from "@/components/site-header";
import { Spinner } from "@/components/ui";
import { ARTICLES, formatPublished, getArticle, getSiblings, type Article, type ArticleBlock } from "@/lib/articles";

type ArticlePageProps = { params: Promise<{ slug: string }> };

export function generateStaticParams() {
  return ARTICLES.map(({ slug }) => ({ slug }));
}

export async function generateMetadata({ params }: ArticlePageProps): Promise<Metadata> {
  const article = getArticle((await params).slug);
  if (!article) return {};
  return {
    title: `${article.title} · TalentDesk Journal`,
    description: article.dek,
    authors: [{ name: article.author }],
  };
}

function Block({ block }: { block: ArticleBlock }) {
  switch (block.type) {
    case "h2":
      return (
        <h2 className="mb-3 mt-12 font-display text-2xl font-medium leading-snug tracking-tight text-ink sm:text-[1.75rem]">
          {block.text}
        </h2>
      );
    case "quote":
      return (
        <blockquote className="my-10 border-l-2 border-brass pl-6 font-display text-xl italic leading-8 text-ink sm:text-2xl sm:leading-9">
          {block.text}
        </blockquote>
      );
    default:
      return <p className="mt-5 text-[17px] leading-8 text-ink/90">{block.text}</p>;
  }
}

function Neighbour({ article, direction }: { article: Article; direction: "previous" | "next" }) {
  return (
    <Link
      href={`/journal/${article.slug}`}
      className={`group flex flex-col rounded-xl border border-line bg-surface p-5 shadow-card transition-shadow hover:shadow-lift motion-reduce:transition-none ${
        direction === "next" ? "sm:items-end sm:text-right" : ""
      }`}
    >
      <span className="inline-flex items-center gap-1.5 font-mono text-[11px] font-medium uppercase tracking-[0.16em] text-brass-text">
        {direction === "previous" && <ArrowLeft className="size-3.5" aria-hidden />}
        {direction === "previous" ? "Older" : "Newer"}
        {direction === "next" && <ArrowRight className="size-3.5" aria-hidden />}
      </span>
      <span className="mt-2 font-display text-lg font-medium leading-snug text-ink group-hover:underline group-hover:underline-offset-4">
        {article.title}
      </span>
    </Link>
  );
}

async function ArticleContent({ params }: ArticlePageProps) {
  const article = getArticle((await params).slug);
  if (!article) notFound();

  const people = new Set(["Interviewing", "Compensation", "Candidate communication", "Onboarding"]);
  const topic = new Map(ARTICLES.map((item) => [item.slug, people.has(item.category)]));
  const related = ARTICLES.filter((item) => item.slug !== article.slug && topic.get(item.slug) === topic.get(article.slug)).slice(0, 2);
  const { newer, older } = getSiblings(article.slug);

  return (
    <>
      <article className="mx-auto w-full max-w-3xl px-4 pb-16 pt-10 sm:px-6 sm:pt-14">
        <Link
          href="/journal"
          className="inline-flex items-center gap-1.5 font-mono text-[11px] font-medium uppercase tracking-[0.16em] text-muted transition-colors hover:text-link"
        >
          <ArrowLeft className="size-3.5" aria-hidden />
          From the Desk
        </Link>

        <header className="mt-8">
          <ArticleMeta article={article} />
          <h1 className="mt-4 font-display text-4xl font-medium leading-[1.1] tracking-tight text-ink sm:text-5xl">
            {article.title}
          </h1>
          <p className="mt-5 max-w-[56ch] font-display text-xl italic leading-8 text-muted">{article.dek}</p>
          <p className="mt-6 text-sm text-muted">
            <span className="font-medium text-ink">{article.author}</span>, {article.authorRole}
            <span className="mx-2 text-brass" aria-hidden>
              ◆
            </span>
            <time dateTime={article.published}>{formatPublished(article.published)}</time>
          </p>
          <div className="brass-rule mt-8" aria-hidden />
        </header>
        <div className="my-9 overflow-hidden rounded-xl">
          <ArticleCover slug={article.slug} />
        </div>

        <div className="max-w-[68ch] font-sans">
          {article.body.map((block, index) => (
            <Block key={index} block={block} />
          ))}
        </div>

        <aside className="mt-14 max-w-[68ch] rounded-xl border border-line border-t-[3px] border-t-brass bg-surface p-6 shadow-card">
          <p className="font-display text-xl font-medium text-ink">Like how we work?</p>
          <p className="mt-2 text-sm leading-6 text-muted">
            We are a small team hiring carefully. Every application is read by a person.
          </p>
          <Link
            href="/#roles"
            className="mt-4 inline-flex items-center gap-1.5 text-sm font-medium text-link underline-offset-4 hover:underline"
          >
            See open roles
            <ArrowRight className="size-4" aria-hidden />
          </Link>
        </aside>
      </article>

      <section className="mx-auto mb-10 max-w-3xl px-4 sm:px-6">
        <h2 className="mb-4 font-display text-2xl text-ink">Related stories</h2>
        <div className="grid gap-4 sm:grid-cols-2">
          {related.map((item) => <ArticleCard key={item.slug} article={item} />)}
        </div>
      </section>
      {(newer || older) && (
        <nav aria-label="More dispatches" className="mx-auto w-full max-w-3xl px-4 pb-20 sm:px-6">
          <div className="grid gap-4 sm:grid-cols-2">
            {older ? <Neighbour article={older} direction="previous" /> : <span aria-hidden />}
            {newer ? <Neighbour article={newer} direction="next" /> : <span aria-hidden />}
          </div>
        </nav>
      )}
    </>
  );
}

export default function ArticlePage({ params }: ArticlePageProps) {
  return (
    <div className="flex min-h-screen w-full flex-col bg-canvas">
      <SiteHeader />
      <main className="w-full flex-1">
        <Suspense fallback={<Spinner label="Loading article" />}>
          <ArticleContent params={params} />
        </Suspense>
      </main>
      <SiteFooter />
    </div>
  );
}
