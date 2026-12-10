import React, { useRef, useState } from "react";
import { FileText, Loader2, Trash2, Upload, X } from "lucide-react";
import { NewsEdition, SavedEditionRecord } from "../types/news";

interface PdfAnalyzerModalProps {
  isOpen: boolean;
  onClose: () => void;
  onEditionCreated: (record: SavedEditionRecord) => void;
  savedEditions: SavedEditionRecord[];
  activeEditionId: string;
  onSelectEdition: (id: string) => void;
  onDeleteEdition: (id: string) => void;
}

function readFileAsBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") {
        resolve(reader.result);
      } else {
        reject(new Error("Could not read PDF file contents."));
      }
    };
    reader.onerror = () => reject(new Error("Failed to read file from disk."));
    reader.readAsDataURL(file);
  });
}

export const PdfAnalyzerModal: React.FC<PdfAnalyzerModalProps> = ({
  isOpen,
  onClose,
  onEditionCreated,
  savedEditions,
  activeEditionId,
  onSelectEdition,
  onDeleteEdition,
}) => {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [language, setLanguage] = useState<"English" | "Bengali">("English");
  const [editorialFocus, setEditorialFocus] = useState("");
  const [isDragging, setIsDragging] = useState(false);
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!isOpen) return null;

  const handleFilePick = (file: File | undefined) => {
    if (!file) return;
    if (file.type !== "application/pdf" && !file.name.toLowerCase().endsWith(".pdf")) {
      setError("Please select a valid PDF document (.pdf).");
      return;
    }
    if (file.size > 20 * 1024 * 1024) {
      setError("PDF exceeds 20 MB upload limit. Please use a smaller document.");
      return;
    }
    setError(null);
    setSelectedFile(file);
  };

  const handleAnalyzeSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedFile || isAnalyzing) return;

    setIsAnalyzing(true);
    setError(null);

    try {
      const base64Data = await readFileAsBase64(selectedFile);
      const response = await fetch("/api/analyze-pdf", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          fileName: selectedFile.name,
          base64Data,
          language,
          editorialFocus: editorialFocus.trim(),
        }),
      });

      const payload = await response.json();
      if (!response.ok) {
        throw new Error(payload.error || "PDF analysis failed.");
      }

      const edition = payload.edition as NewsEdition;
      const newRecord: SavedEditionRecord = {
        id: `pdf-${Date.now()}`,
        sourceFileName: payload.sourceFileName || selectedFile.name,
        analyzedAt: payload.analyzedAt || new Date().toISOString(),
        language,
        edition,
      };

      onEditionCreated(newRecord);
      setSelectedFile(null);
      setEditorialFocus("");
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unexpected error analyzing PDF.");
    } finally {
      setIsAnalyzing(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-stone-950/60 backdrop-blur-[2px] p-4"
      role="dialog"
      aria-modal="true"
      aria-label="PDF to Broadsheet Edition Studio"
      onClick={() => !isAnalyzing && onClose()}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-2xl max-h-[90vh] overflow-y-auto bg-[#FBF9F5] dark:bg-[#141413] text-stone-900 dark:text-stone-100 border border-stone-300 dark:border-stone-700 shadow-2xl"
      >
        <div className="flex items-center justify-between gap-4 border-b border-stone-200 dark:border-stone-800 px-6 py-4">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-widest text-[#9A3412] dark:text-amber-500">
              Editorial Document Desk
            </p>
            <h2 className="font-serif text-xl font-semibold text-stone-900 dark:text-stone-100">
              Transform a PDF into a Broadsheet Edition
            </h2>
          </div>
          <button
            type="button"
            onClick={() => !isAnalyzing && onClose()}
            disabled={isAnalyzing}
            aria-label="Close PDF studio"
            className="inline-flex min-h-[40px] min-w-[40px] items-center justify-center border border-stone-200 dark:border-stone-700 text-stone-600 dark:text-stone-300 hover:bg-stone-100 dark:hover:bg-stone-800 disabled:opacity-40 cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleAnalyzeSubmit} className="p-6 space-y-6">
          <div
            onDragOver={(e) => {
              e.preventDefault();
              setIsDragging(true);
            }}
            onDragLeave={() => setIsDragging(false)}
            onDrop={(e) => {
              e.preventDefault();
              setIsDragging(false);
              handleFilePick(e.dataTransfer.files?.[0]);
            }}
            onClick={() => !isAnalyzing && fileInputRef.current?.click()}
            className={`border border-dashed p-8 text-center transition-colors cursor-pointer ${
              isDragging
                ? "border-[#9A3412] bg-[#9A3412]/5"
                : "border-stone-300 dark:border-stone-700 bg-[#F2EFE9]/60 dark:bg-stone-900/50 hover:border-stone-500 dark:hover:border-stone-500"
            }`}
          >
            <input
              ref={fileInputRef}
              type="file"
              accept="application/pdf,.pdf"
              onChange={(e) => handleFilePick(e.target.files?.[0])}
              className="hidden"
            />
            <div className="mx-auto mb-3 flex h-11 w-11 items-center justify-center border border-stone-300 dark:border-stone-700 bg-[#FBF9F5] dark:bg-stone-950 text-[#9A3412] dark:text-amber-500">
              {selectedFile ? <FileText className="h-5 w-5" /> : <Upload className="h-5 w-5" />}
            </div>
            {selectedFile ? (
              <div>
                <p className="text-sm font-semibold text-stone-900 dark:text-stone-100">
                  {selectedFile.name}
                </p>
                <p className="mt-1 font-mono text-xs text-stone-500 dark:text-stone-400 tabular-nums">
                  {(selectedFile.size / (1024 * 1024)).toFixed(2)} MB · Click to replace PDF
                </p>
              </div>
            ) : (
              <div>
                <p className="text-sm font-medium text-stone-900 dark:text-stone-100">
                  Drop your PDF report, whitepaper, or briefing here
                </p>
                <p className="mt-1 text-xs text-stone-500 dark:text-stone-400">
                  Or click to browse local files (up to 20 MB)
                </p>
              </div>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold uppercase tracking-widest text-stone-600 dark:text-stone-400 mb-2">
                Edition Language
              </label>
              <div className="grid grid-cols-2 border border-stone-300 dark:border-stone-700 p-1 bg-[#F2EFE9] dark:bg-stone-900">
                <button
                  type="button"
                  onClick={() => setLanguage("English")}
                  className={`py-2 text-xs font-semibold transition-colors cursor-pointer ${
                    language === "English"
                      ? "bg-[#FBF9F5] dark:bg-stone-800 text-stone-900 dark:text-stone-100 shadow-xs"
                      : "text-stone-600 dark:text-stone-400 hover:text-stone-900 dark:hover:text-stone-100"
                  }`}
                >
                  English
                </button>
                <button
                  type="button"
                  onClick={() => setLanguage("Bengali")}
                  className={`py-2 text-xs font-semibold transition-colors cursor-pointer ${
                    language === "Bengali"
                      ? "bg-[#FBF9F5] dark:bg-stone-800 text-stone-900 dark:text-stone-100 shadow-xs"
                      : "text-stone-600 dark:text-stone-400 hover:text-stone-900 dark:hover:text-stone-100"
                  }`}
                >
                  Bengali (বাংলা)
                </button>
              </div>
            </div>

            <div>
              <label
                htmlFor="editorial-focus"
                className="block text-xs font-semibold uppercase tracking-widest text-stone-600 dark:text-stone-400 mb-2"
              >
                Editorial Angle (Optional)
              </label>
              <input
                id="editorial-focus"
                type="text"
                value={editorialFocus}
                onChange={(e) => setEditorialFocus(e.target.value)}
                placeholder="e.g. Economic risks, policy shifts..."
                className="w-full border border-stone-300 dark:border-stone-700 bg-[#FBF9F5] dark:bg-stone-950 px-3 py-2 text-sm text-stone-900 dark:text-stone-100 placeholder:text-stone-400 focus:outline-none focus:border-[#9A3412]"
              />
            </div>
          </div>

          {error && (
            <div className="border border-red-300 dark:border-red-900 bg-red-50 dark:bg-red-950/40 px-4 py-3 text-xs text-red-800 dark:text-red-300">
              {error}
            </div>
          )}

          <div className="flex items-center justify-end gap-3 pt-2">
            <button
              type="button"
              onClick={onClose}
              disabled={isAnalyzing}
              className="px-4 py-2.5 text-xs font-semibold border border-stone-300 dark:border-stone-700 text-stone-700 dark:text-stone-300 hover:bg-stone-100 dark:hover:bg-stone-800 disabled:opacity-40 cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={!selectedFile || isAnalyzing}
              className="inline-flex items-center gap-2 bg-[#9A3412] text-[#FBF9F5] px-5 py-2.5 text-xs font-semibold tracking-wide hover:bg-[#7C2D12] disabled:opacity-40 transition-colors cursor-pointer"
            >
              {isAnalyzing && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
              <span>{isAnalyzing ? "Analyzing PDF & Composing Edition..." : "Publish Edition from PDF"}</span>
            </button>
          </div>
        </form>

        <div className="border-t border-stone-200 dark:border-stone-800 px-6 py-5 bg-[#F2EFE9]/50 dark:bg-stone-900/40">
          <h3 className="text-xs font-semibold uppercase tracking-widest text-stone-500 dark:text-stone-400 mb-3">
            Available Editions
          </h3>
          <div className="space-y-2">
            <div
              className={`flex items-center justify-between gap-4 border px-3.5 py-2.5 ${
                activeEditionId === "default"
                  ? "border-[#9A3412] bg-[#FBF9F5] dark:bg-stone-900"
                  : "border-stone-200 dark:border-stone-800 bg-[#FBF9F5]/60 dark:bg-stone-950/60"
              }`}
            >
              <button
                type="button"
                onClick={() => {
                  onSelectEdition("default");
                  onClose();
                }}
                className="flex-1 text-left cursor-pointer"
              >
                <div className="text-sm font-semibold text-stone-900 dark:text-stone-100">
                  The Meridian Morning Edition (Curated Broadsheet)
                </div>
                <div className="text-xs text-stone-500 dark:text-stone-400">
                  Default Edition · Dec 10, 2026
                </div>
              </button>
              <span className="text-[11px] font-mono uppercase text-stone-500 dark:text-stone-400">
                {activeEditionId === "default" ? "Active" : "Switch"}
              </span>
            </div>

            {savedEditions.map((rec) => (
              <div
                key={rec.id}
                className={`flex items-center justify-between gap-4 border px-3.5 py-2.5 ${
                  activeEditionId === rec.id
                    ? "border-[#9A3412] bg-[#FBF9F5] dark:bg-stone-900"
                    : "border-stone-200 dark:border-stone-800 bg-[#FBF9F5]/60 dark:bg-stone-950/60"
                }`}
              >
                <button
                  type="button"
                  onClick={() => {
                    onSelectEdition(rec.id);
                    onClose();
                  }}
                  className="flex-1 text-left min-w-0 cursor-pointer"
                >
                  <div className="text-sm font-semibold text-stone-900 dark:text-stone-100 truncate">
                    {rec.edition.editionTitle}
                  </div>
                  <div className="text-xs text-stone-500 dark:text-stone-400 truncate">
                    {rec.sourceFileName} · {rec.language} · {new Date(rec.analyzedAt).toLocaleDateString()}
                  </div>
                </button>
                <div className="flex items-center gap-2 shrink-0">
                  <span className="text-[11px] font-mono uppercase text-stone-500 dark:text-stone-400">
                    {activeEditionId === rec.id ? "Active" : "Load"}
                  </span>
                  <button
                    type="button"
                    onClick={() => onDeleteEdition(rec.id)}
                    aria-label={`Delete ${rec.edition.editionTitle}`}
                    className="p-1.5 text-stone-400 hover:text-red-700 dark:hover:text-red-400 transition-colors cursor-pointer"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};
