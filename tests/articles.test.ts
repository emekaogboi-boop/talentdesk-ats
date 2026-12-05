import { describe, expect, it } from "vitest";
import { ARTICLES, articleMeta, getArticle, getSiblings, readingMinutes } from "@/lib/articles";

describe("journal articles", () => {
  it("publishes eight articles with unique slugs, newest first", () => {
    expect(ARTICLES).toHaveLength(8);
    expect(new Set(ARTICLES.map((a) => a.slug)).size).toBe(8);
    const dates = ARTICLES.map((a) => a.published);
    expect(dates).toEqual([...dates].sort().reverse());
  });

  it("formats the metadata line as category, reading time and author", () => {
    const article = ARTICLES[0];
    expect(articleMeta(article)).toBe(`${article.category} · ${readingMinutes(article)} min read · ${article.author}`);
    expect(readingMinutes(article)).toBeGreaterThanOrEqual(3);
  });

  it("looks up articles and their neighbours", () => {
    expect(getArticle("not-a-real-article")).toBeUndefined();
    const [first, second] = ARTICLES;
    expect(getSiblings(first.slug)).toEqual({ newer: undefined, older: second });
    expect(getSiblings(second.slug).newer).toBe(first);
  });
});
