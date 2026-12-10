import React, { useState } from "react";
import { BookOpen, Globe, Landmark, Microscope, TrendingUp } from "lucide-react";
import { NewsCategory } from "../types/news";

interface EditorialImageProps {
  src?: string;
  alt: string;
  category: NewsCategory;
  kicker?: string;
  className?: string;
}

const CATEGORY_ICON_MAP: Record<NewsCategory, React.FC<{ className?: string }>> = {
  World: Globe,
  Economy: TrendingUp,
  Science: Microscope,
  Culture: BookOpen,
  Policy: Landmark,
};

const CATEGORY_SURFACE_MAP: Record<NewsCategory, string> = {
  World: "from-stone-200/80 via-stone-100 to-stone-200/60 dark:from-stone-800 dark:via-stone-900 dark:to-stone-800",
  Economy: "from-amber-100/50 via-stone-100 to-stone-200/70 dark:from-stone-800 dark:via-neutral-900 dark:to-stone-800",
  Science: "from-slate-200/80 via-stone-100 to-slate-200/60 dark:from-slate-800 dark:via-stone-900 dark:to-slate-900",
  Culture: "from-orange-100/50 via-stone-100 to-stone-200/70 dark:from-stone-800 dark:via-stone-900 dark:to-neutral-800",
  Policy: "from-stone-300/60 via-stone-100 to-stone-200/80 dark:from-neutral-800 dark:via-stone-900 dark:to-stone-800",
};

export const EditorialImage: React.FC<EditorialImageProps> = ({
  src,
  alt,
  category,
  kicker,
  className = "",
}) => {
  const [hasError, setHasError] = useState(false);
  const Icon = CATEGORY_ICON_MAP[category] || Globe;
  const surfaceGradient = CATEGORY_SURFACE_MAP[category] || CATEGORY_SURFACE_MAP.World;

  if (!src || hasError) {
    return (
      <div
        className={`relative flex flex-col items-center justify-center overflow-hidden bg-gradient-to-br ${surfaceGradient} border border-stone-200 dark:border-stone-800 p-6 text-center select-none ${className}`}
        role="img"
        aria-label={alt}
      >
        <div className="absolute inset-0 opacity-20 bg-[radial-gradient(#78716c_1px,transparent_1px)] [background-size:16px_16px]" />
        <div className="relative z-10 flex flex-col items-center gap-2.5 max-w-xs">
          <div className="flex h-10 w-10 items-center justify-center border border-stone-300 dark:border-stone-700 bg-[#FBF9F5]/80 dark:bg-stone-900/80 text-[#9A3412] dark:text-amber-500">
            <Icon className="h-5 w-5" />
          </div>
          <span className="font-mono text-[11px] uppercase tracking-widest text-stone-500 dark:text-stone-400">
            {kicker || category}
          </span>
          <span className="font-serif text-sm italic text-stone-700 dark:text-stone-300 line-clamp-2">
            {alt}
          </span>
        </div>
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={alt}
      referrerPolicy="no-referrer"
      onError={() => setHasError(true)}
      className={`block bg-stone-200 dark:bg-stone-800 ${className}`}
    />
  );
};
