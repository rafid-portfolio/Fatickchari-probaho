import React, { useEffect, useRef, useState } from "react";
import { ArrowRight, Bookmark, Check, Copy, Send, X } from "lucide-react";
import { Article } from "../types/news";
import { EditorialImage } from "./EditorialImage";

interface ArticleReaderModalProps {
  article: Article | null;
  relatedArticles: Article[];
  isBookmarked: boolean;
  onToggleBookmark: (id: string) => void;
  onSelectArticle: (article: Article) => void;
  onClose: () => void;
  editionSummary: string;
  editionLanguage: "English" | "Bengali";
}

export const ArticleReaderModal: React.FC<ArticleReaderModalProps> = ({
  article,
  relatedArticles,
  isBookmarked,
  onToggleBookmark,
  onSelectArticle,
  onClose,
  editionSummary,
  editionLanguage,
}) => {
  const scrollContainerRef = useRef<HTMLDivElement>(null);
  const [scrollProgress, setScrollProgress] = useState(0);
  const [copied, setCopied] = useState(false);
  const [question, setQuestion] = useState("");
  const [answer, setAnswer] = useState<string | null>(null);
  const [asking, setAsking] = useState(false);
  const [askError, setAskError] = useState<string | null>(null);

  useEffect(() => {
    if (!article) return;
    setScrollProgress(0);
    setAnswer(null);
    setAskError(null);
    setQuestion("");
    if (scrollContainerRef.current) {
      scrollContainerRef.current.scrollTop = 0;
    }
  }, [article]);

  useEffect(() => {
    if (!article) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [article, onClose]);

  if (!article) return null;

  const handleScroll = () => {
    const el = scrollContainerRef.current;
    if (!el) return;
    const maxScroll = el.scrollHeight - el.clientHeight;
    if (maxScroll <= 0) {
      setScrollProgress(100);
      return;
    }
    setScrollProgress(Math.min(100, Math.round((el.scrollTop / maxScroll) * 100)));
  };

  const handleCopySummary = async () => {
    const summaryText = `${article.title}\n${article.author} · ${article.date}\n\n${article.deck}\n\nKey Takeaways:\n${article.keyTakeaways
      .map((item, idx) => `${idx + 1}. ${item}`)
      .join("\n")}`;
    try {
      await navigator.clipboard.writeText(summaryText);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  };

  const handleAskDesk = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!question.trim() || asking) return;
    setAsking(true);
    setAskError(null);
    try {
      const digest = `${article.title}\n${article.deck}\n${article.paragraphs.join("\n")}`;
      const res = await fetch("/api/ask-edition", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          question: question.trim(),
          editionSummary,
          articlesDigest: digest,
          language: editionLanguage,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Unable to reach the research desk.");
      }
      setAnswer(data.answer || "No additional details available in the current dispatch.");
    } catch (err) {
      setAskError(err instanceof Error ? err.message : "Failed to submit question.");
    } finally {
      setAsking(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-stretch justify-center bg-stone-950/60 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-label={article.title}
      onClick={onClose}
    >
      <div
        ref={scrollContainerRef}
        onScroll={handleScroll}
        onClick={(e) => e.stopPropagation()}
        className="relative w-full max-w-5xl overflow-y-auto bg-[#FBF9F5] dark:bg-[#141413] text-stone-900 dark:text-stone-100 border-x border-stone-200 dark:border-stone-800 shadow-2xl"
      >
        <div className="sticky top-0 z-20 bg-[#FBF9F5]/95 dark:bg-[#141413]/95 backdrop-blur-sm border-b border-stone-200 dark:border-stone-800">
          <div className="h-[2px] w-full bg-stone-200 dark:bg-stone-800">
            <div
              className="h-full bg-[#9A3412] dark:bg-amber-500 transition-[width] duration-150"
              style={{ width: `${scrollProgress}%` }}
            />
          </div>
          <div className="flex items-center justify-between gap-4 px-6 py-3.5 md:px-10">
            <div className="flex items-center gap-2 text-xs text-stone-500 dark:text-stone-400 truncate">
              <span className="font-semibold text-[#9A3412] dark:text-amber-500 uppercase tracking-widest">
                {article.category}
              </span>
              <span aria-hidden="true">·</span>
              <span className="truncate">{article.kicker}</span>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => onToggleBookmark(article.id)}
                className="inline-flex min-h-[40px] items-center gap-2 border border-stone-200 dark:border-stone-700 px-3 py-1.5 text-xs font-medium text-stone-700 dark:text-stone-200 hover:bg-stone-100 dark:hover:bg-stone-800 transition-colors cursor-pointer whitespace-nowrap"
              >
                <Bookmark
                  className={`h-3.5 w-3.5 ${
                    isBookmarked ? "fill-[#9A3412] text-[#9A3412] dark:fill-amber-500 dark:text-amber-500" : ""
                  }`}
                />
                <span>{isBookmarked ? "Saved" : "Save"}</span>
              </button>

              <button
                type="button"
                onClick={handleCopySummary}
                className="hidden sm:inline-flex min-h-[40px] items-center gap-2 border border-stone-200 dark:border-stone-700 px-3 py-1.5 text-xs font-medium text-stone-700 dark:text-stone-200 hover:bg-stone-100 dark:hover:bg-stone-800 transition-colors cursor-pointer whitespace-nowrap"
              >
                {copied ? <Check className="h-3.5 w-3.5 text-emerald-700 dark:text-emerald-400" /> : <Copy className="h-3.5 w-3.5" />}
                <span>{copied ? "Copied" : "Copy Brief"}</span>
              </button>

              <button
                type="button"
                onClick={onClose}
                aria-label="Close article reader"
                className="inline-flex min-h-[40px] min-w-[40px] items-center justify-center border border-stone-200 dark:border-stone-700 text-stone-700 dark:text-stone-200 hover:bg-stone-100 dark:hover:bg-stone-800 transition-colors cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          </div>
        </div>

        <article className="px-6 py-10 md:px-12 md:py-12">
          <header className="max-w-3xl pb-8 border-b border-stone-200 dark:border-stone-800">
            <div className="flex flex-wrap items-center gap-2 text-xs text-stone-500 dark:text-stone-400 mb-4">
              <span className="uppercase tracking-widest font-medium text-[#9A3412] dark:text-amber-500">
                {article.kicker}
              </span>
              <span aria-hidden="true">·</span>
              <span>{article.date}</span>
              <span aria-hidden="true">·</span>
              <span>{article.readTime}</span>
            </div>

            <h1 className="font-serif text-3xl md:text-5xl font-semibold leading-[1.12] tracking-tight text-stone-900 dark:text-stone-100 [text-wrap:balance]">
              {article.title}
            </h1>

            <p className="mt-5 text-lg md:text-xl leading-relaxed text-stone-600 dark:text-stone-300">
              {article.deck}
            </p>

            <div className="mt-6 text-xs font-medium text-stone-700 dark:text-stone-300">
              By <span className="font-semibold">{article.author}</span>
            </div>
          </header>

          {article.imageUrl && (
            <figure className="my-8">
              <EditorialImage
                src={article.imageUrl}
                alt={article.title}
                category={article.category}
                kicker={article.kicker}
                className="w-full max-h-[460px] object-cover border border-stone-200 dark:border-stone-800"
              />
              <figcaption className="mt-2.5 font-serif text-xs italic text-stone-500 dark:text-stone-400">
                {article.figureCaption}
              </figcaption>
            </figure>
          )}

          <div className="mt-8 grid grid-cols-1 lg:grid-cols-12 gap-10 items-start">
            <div className="lg:col-span-8 max-w-2xl space-y-6">
              {article.paragraphs.map((para, index) => (
                <p
                  key={index}
                  className={`text-[16px] leading-[1.8] text-stone-800 dark:text-stone-200 ${
                    index === 0
                      ? "first-letter:float-left first-letter:mr-3 first-letter:mt-1 first-letter:font-serif first-letter:text-5xl first-letter:font-bold first-letter:leading-none first-letter:text-stone-900 dark:first-letter:text-stone-100"
                      : ""
                  }`}
                >
                  {para}
                </p>
              ))}

              {article.pullQuote && (
                <blockquote className="my-10 py-6 border-y border-stone-300 dark:border-stone-700 text-center">
                  <p className="font-serif text-xl md:text-2xl italic leading-relaxed text-stone-900 dark:text-stone-100">
                    “{article.pullQuote}”
                  </p>
                </blockquote>
              )}
            </div>

            <aside className="lg:col-span-4 space-y-8 border-t lg:border-t-0 lg:border-l border-stone-200 dark:border-stone-800 pt-6 lg:pt-0 lg:pl-8">
              <div>
                <h2 className="text-xs font-semibold uppercase tracking-widest text-stone-500 dark:text-stone-400 mb-4">
                  Key Takeaways
                </h2>
                <ol className="space-y-4">
                  {article.keyTakeaways.map((point, idx) => (
                    <li
                      key={idx}
                      className="pb-4 border-b border-stone-200/80 dark:border-stone-800/80 last:border-b-0 last:pb-0 text-sm leading-relaxed text-stone-700 dark:text-stone-300"
                    >
                      <span className="font-mono text-xs text-[#9A3412] dark:text-amber-500 mr-2 tabular-nums">
                        0{idx + 1}.
                      </span>
                      {point}
                    </li>
                  ))}
                </ol>
              </div>

              <div className="border border-stone-200 dark:border-stone-800 bg-[#F2EFE9]/60 dark:bg-stone-900/60 p-4">
                <h3 className="text-xs font-semibold uppercase tracking-widest text-stone-700 dark:text-stone-300 mb-2">
                  Ask the Research Desk
                </h3>
                <p className="text-xs leading-relaxed text-stone-500 dark:text-stone-400 mb-3">
                  Clarify facts, context, or implications from this report.
                </p>
                <form onSubmit={handleAskDesk} className="space-y-2.5">
                  <input
                    type="text"
                    value={question}
                    onChange={(e) => setQuestion(e.target.value)}
                    placeholder="Ask a question about this story..."
                    className="w-full border border-stone-300 dark:border-stone-700 bg-[#FBF9F5] dark:bg-stone-950 px-3 py-2 text-xs text-stone-900 dark:text-stone-100 placeholder:text-stone-400 focus:outline-none focus:border-[#9A3412]"
                  />
                  <button
                    type="submit"
                    disabled={asking || !question.trim()}
                    className="inline-flex w-full items-center justify-center gap-2 bg-[#1C1917] dark:bg-stone-100 text-[#FBF9F5] dark:text-stone-950 px-3 py-2 text-xs font-semibold hover:bg-[#9A3412] dark:hover:bg-amber-400 disabled:opacity-40 transition-colors cursor-pointer"
                  >
                    <Send className="h-3.5 w-3.5" />
                    <span>{asking ? "Consulting desk..." : "Ask Desk"}</span>
                  </button>
                </form>

                {askError && (
                  <p className="mt-3 text-xs text-red-700 dark:text-red-400">{askError}</p>
                )}
                {answer && (
                  <div className="mt-3 pt-3 border-t border-stone-200 dark:border-stone-800 text-xs leading-relaxed text-stone-700 dark:text-stone-300">
                    {answer}
                  </div>
                )}
              </div>
            </aside>
          </div>

          {relatedArticles.length > 0 && (
            <section className="mt-14 pt-8 border-t border-stone-200 dark:border-stone-800">
              <h2 className="text-xs font-semibold uppercase tracking-widest text-stone-500 dark:text-stone-400 mb-5">
                Continue Reading in This Edition
              </h2>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                {relatedArticles.slice(0, 3).map((rel) => (
                  <button
                    key={rel.id}
                    type="button"
                    onClick={() => onSelectArticle(rel)}
                    className="group text-left border border-stone-200 dark:border-stone-800 p-4 hover:bg-[#F2EFE9]/70 dark:hover:bg-stone-900 transition-colors cursor-pointer"
                  >
                    <div className="text-[11px] uppercase tracking-widest text-[#9A3412] dark:text-amber-500 font-medium mb-1.5">
                      {rel.category}
                    </div>
                    <div className="font-serif text-base font-semibold leading-snug text-stone-900 dark:text-stone-100 group-hover:underline">
                      {rel.title}
                    </div>
                    <div className="mt-3 inline-flex items-center gap-1.5 text-xs font-medium text-stone-500 dark:text-stone-400">
                      <span>Read dispatch</span>
                      <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" />
                    </div>
                  </button>
                ))}
              </div>
            </section>
          )}
        </article>
      </div>
    </div>
  );
};
