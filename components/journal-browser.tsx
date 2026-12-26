"use client";

import { useState } from "react";
import { ARTICLES } from "@/lib/articles";
import { ArticleCard } from "./journal";

export function JournalBrowser() {
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState("");
  const term = query.trim().toLowerCase();
  const [lead, ...rest] = ARTICLES.filter((story) =>
    (!category || story.category === category) &&
    [story.title, story.dek, story.author, story.category, ...story.body.map((block) => block.text)]
      .some((value) => value.toLowerCase().includes(term)));
  const field = "min-w-0 rounded-xl border border-line bg-surface px-4 py-3 text-sm text-ink focus-visible:outline-focus";
  return (
    <>
      <div className="mb-7 grid gap-3 sm:grid-cols-[1fr_auto_auto]">
        <input type="search" aria-label="Search articles" className={field} placeholder="Search stories, authors or topics" value={query} onChange={(e) => setQuery(e.target.value)} />
        <select className={field} aria-label="Article category" value={category} onChange={(e) => setCategory(e.target.value)}>
          <option value="">All topics</option>
          {[...new Set(ARTICLES.map((story) => story.category))].sort().map((name) => <option key={name}>{name}</option>)}
        </select>
        <button className="text-sm font-semibold text-link" onClick={() => {setQuery(""); setCategory("");}}>Reset</button>
      </div>
      <p role="status" className="mb-4 text-sm text-muted">{lead ? (rest.length ? (rest.length+1) + " stories" : "1 story") : "No matches. Try a different topic or reset the filters."}</p>
      {lead && <ArticleCard article={lead} featured />}
      {rest.length > 0 && <>
        <h2 className="mt-14 font-display text-3xl text-ink">More stories</h2>
        <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {rest.map((article) => <ArticleCard key={article.slug} article={article} />)}
        </div>
      </>}
    </>
  );
}
