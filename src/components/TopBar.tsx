import React from "react";
import { NewsCategory } from "../types/news";

export type NavSection = "Top Stories" | NewsCategory;

interface TopBarProps {
  activeSection: NavSection;
  onSelectSection: (section: NavSection) => void;
  onOpenPdfStudio: () => void;
}

const NAV_ITEMS: NavSection[] = ["Top Stories", "World", "Economy", "Science", "Culture"];

export const TopBar: React.FC<TopBarProps> = ({
  activeSection,
  onSelectSection,
  onOpenPdfStudio,
}) => {
  return (
    <header className="border-b border-stone-200 dark:border-stone-800 bg-[#FBF9F5] dark:bg-[#111110]">
      <div className="mx-auto flex max-w-[1200px] items-center justify-between gap-8 px-6 py-4">
        <a
          href="#top"
          onClick={(e) => {
            e.preventDefault();
            onSelectSection("Top Stories");
          }}
          className="font-serif text-xl font-bold tracking-tight text-stone-900 dark:text-stone-100 whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#9A3412]"
        >
          The Meridian
        </a>

        <nav
          aria-label="Primary sections"
          className="hidden md:flex items-center gap-6 text-sm font-medium text-stone-600 dark:text-stone-400"
        >
          {NAV_ITEMS.map((item) => {
            const isActive = activeSection === item;
            return (
              <button
                key={item}
                type="button"
                onClick={() => onSelectSection(item)}
                className={`relative py-1 transition-colors duration-150 whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#9A3412] ${
                  isActive
                    ? "text-stone-900 dark:text-stone-100 font-semibold"
                    : "hover:text-stone-900 dark:hover:text-stone-100"
                }`}
              >
                {item}
                {isActive && (
                  <span
                    aria-hidden="true"
                    className="absolute inset-x-0 -bottom-0.5 h-[2px] bg-[#9A3412] dark:bg-amber-500"
                  />
                )}
              </button>
            );
          })}
        </nav>

        <div className="flex items-center shrink-0">
          <button
            type="button"
            onClick={onOpenPdfStudio}
            className="px-4 py-2 text-xs font-semibold tracking-wide text-[#FBF9F5] bg-[#1C1917] dark:bg-[#F5F2EB] dark:text-[#111110] hover:bg-[#9A3412] dark:hover:bg-amber-400 transition-colors duration-150 whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#9A3412]"
          >
            Analyze PDF
          </button>
        </div>
      </div>
    </header>
  );
};
