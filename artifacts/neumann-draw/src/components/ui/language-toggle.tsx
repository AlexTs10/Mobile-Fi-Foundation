import { type Language } from "@/hooks/use-language";

interface LanguageToggleProps {
  language: Language;
  onChange: (lang: Language) => void;
  className?: string;
}

export function LanguageToggle({ language, onChange, className = "" }: LanguageToggleProps) {
  return (
    <div className={`flex items-center gap-0 rounded-full border border-slate-300 overflow-hidden bg-white/80 backdrop-blur-sm shadow-sm ${className}`}>
      <button
        type="button"
        onClick={() => onChange("en")}
        className={`px-3 py-1 text-xs font-semibold transition-all ${
          language === "en"
            ? "bg-primary text-primary-foreground"
            : "text-slate-500 hover:text-slate-700 hover:bg-slate-100"
        }`}
      >
        EN
      </button>
      <div className="w-px h-4 bg-slate-300" />
      <button
        type="button"
        onClick={() => onChange("es")}
        className={`px-3 py-1 text-xs font-semibold transition-all ${
          language === "es"
            ? "bg-primary text-primary-foreground"
            : "text-slate-500 hover:text-slate-700 hover:bg-slate-100"
        }`}
      >
        ES
      </button>
    </div>
  );
}
