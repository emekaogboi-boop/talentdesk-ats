import { ArticleCover } from "./article-cover";
import { ArrowRight } from "lucide-react";
import Link from "next/link";
import { articleMeta, formatPublished, type Article, ARTICLES } from "@/lib/articles";

export function ArticleMeta({ article, className = "" }: { article: Article; className?: string }) {
  return (
    <p className={`font-mono text-[11px] font-medium uppercase tracking-[0.16em] text-brass-text ${className}`}>
      {articleMeta(article)}
    </p>
  );
}

export function ArticleCard({ article, featured = false }: { article: Article; featured?: boolean }) {
  return (
    <article className={`group relative flex h-full rounded-xl border border-line bg-surface shadow-card transition-shadow hover:shadow-lift motion-reduce:transition-none ${featured ? "flex-col lg:flex-row lg:items-center" : "flex-col"}`}>
      <div className={featured ? "overflow-hidden rounded-t-xl lg:w-[54%] lg:shrink-0 lg:rounded-xl" : "overflow-hidden rounded-t-xl"}>
        <ArticleCover slug={article.slug} />
      </div>
      <div className={`flex flex-1 flex-col ${featured ? "p-6 sm:p-9" : "p-6"}`}>
        <ArticleMeta article={article} />
        <h3
          className={`mt-3 font-display font-medium tracking-tight text-ink ${
            featured ? "max-w-2xl text-3xl leading-tight sm:text-4xl" : "text-xl leading-snug"
          }`}
        >
          <Link
            href={`/journal/${article.slug}`}
            className="after:absolute after:inset-0 after:rounded-xl focus-visible:outline-none focus-visible:after:outline-2 focus-visible:after:outline-offset-2 focus-visible:after:outline-focus"
          >
            {article.title}
          </Link>
        </h3>
        <p className={`mt-3 leading-7 text-muted ${featured ? "max-w-2xl text-base sm:text-lg" : "text-sm"}`}>
          {article.dek}
        </p>
        <p className="mt-auto flex items-center justify-between gap-3 pt-6 text-sm">
          <span className="text-muted">
            <span className="font-medium text-ink">{article.author}</span>
            <span className="mx-1.5 text-brass" aria-hidden>
              ◆
            </span>
            <time dateTime={article.published}>{formatPublished(article.published)}</time>
          </span>
          <ArrowRight
            className="size-4 shrink-0 text-brass-text transition-transform group-hover:translate-x-0.5 motion-reduce:transition-none"
            aria-hidden
          />
        </p>
      </div>
    </article>
  );
}

export function JournalPreviewSection() {
  const [lead, ...rest] = ARTICLES;
  const more = rest.slice(0, 2);

  return (
    <section id="journal" aria-labelledby="journal-title" className="scroll-mt-16 border-t border-line bg-surface">
      <div className="mx-auto w-full max-w-6xl px-4 py-14 sm:px-6 sm:py-16">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="font-mono text-[11px] font-medium uppercase tracking-[0.2em] text-brass-text">Journal</p>
            <h2 id="journal-title" className="mt-2 font-display text-3xl font-medium tracking-tight text-ink sm:text-4xl">
              From the Desk
            </h2>
            <p className="mt-3 max-w-2xl text-base leading-7 text-muted">
              How we review code, interview candidates and set salary ranges.
            </p>
          </div>
          <Link
            href="/journal"
            className="inline-flex items-center gap-1.5 text-sm font-medium text-link underline-offset-4 hover:underline"
          >
            All articles
            <ArrowRight className="size-4" aria-hidden />
          </Link>
        </div>
        <div className="brass-rule mt-6" aria-hidden />
        <div className="mt-8 grid gap-4 ">
          <ArticleCard article={lead} featured />
          <div className="grid gap-4 sm:grid-cols-2">
            {more.map((article) => (
              <ArticleCard key={article.slug} article={article} />
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}
