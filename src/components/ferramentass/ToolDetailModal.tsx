import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { CheckCircle2, ExternalLink, Instagram, MessageCircle, Sparkles } from "lucide-react";
import type { ToolSpec } from "@/lib/ferramentassData";

interface ToolDetailModalProps {
  tool: ToolSpec | null;
  onClose: () => void;
  onVisitFullSite: (tool: ToolSpec) => void;
}

export default function ToolDetailModal({ tool, onClose, onVisitFullSite }: ToolDetailModalProps) {
  if (!tool) return null;
  const isIg = tool.id === "instagram";

  return (
    <Dialog open={Boolean(tool)} onOpenChange={(open) => !open && onClose()}>
      <DialogContent
        className={[
          "max-w-4xl w-[95vw] max-h-[90vh] overflow-y-auto p-0 border-2 rounded-3xl shadow-2xl",
          isIg ? "fm-modal-instagram" : "fm-modal-whatsapp",
        ].join(" ")}
      >
        {/* Header */}
        <div className="p-6 sm:p-8 border-b border-[hsl(var(--fm-border))] bg-[hsl(var(--fm-surface))]">
          <DialogHeader className="space-y-3 text-left">
            <div className="flex items-center gap-3">
              <span className="w-11 h-11 rounded-2xl flex items-center justify-center bg-[hsl(var(--fm-accent))] text-[hsl(var(--fm-accent-ink))] shrink-0">
                {isIg ? <Instagram className="w-6 h-6" /> : <MessageCircle className="w-6 h-6" />}
              </span>
              <div>
                <span className="text-[11px] font-extrabold uppercase tracking-[0.2em] text-[hsl(var(--fm-accent))] block">
                  {tool.brandName}
                </span>
                <DialogTitle className="fm-display text-2xl sm:text-3xl font-extrabold text-[hsl(var(--fm-ink))]">
                  {tool.thumbTitle}
                </DialogTitle>
              </div>
            </div>
            <p className="text-xs sm:text-sm font-bold text-[hsl(var(--fm-accent))]">{tool.tagline}</p>
            <DialogDescription className="text-sm sm:text-base leading-relaxed text-[hsl(var(--fm-muted))]">
              {tool.intro}
            </DialogDescription>
          </DialogHeader>
        </div>

        {/* Body: all features from the uploaded docs */}
        <div className="p-6 sm:p-8 space-y-8">
          <div className="space-y-5">
            <h3 className="fm-display text-xl sm:text-2xl font-extrabold text-[hsl(var(--fm-ink))]">
              {tool.sectionTitle}
            </h3>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {tool.features.map((feat) => (
                <div key={feat.number} className="contents">
                  {feat.groupLabel && (
                    <div className="md:col-span-2 rounded-2xl px-5 py-4 border border-[hsl(var(--fm-accent)/0.45)] bg-[hsl(var(--fm-accent)/0.12)] flex items-center gap-3">
                      <Sparkles className="w-5 h-5 text-[hsl(var(--fm-accent))] shrink-0" />
                      <p className="fm-display text-sm sm:text-base font-extrabold text-[hsl(var(--fm-ink))]">
                        {feat.groupLabel}
                      </p>
                    </div>
                  )}
                  <article className="rounded-2xl p-5 border border-[hsl(var(--fm-border))] bg-[hsl(var(--fm-surface))] space-y-3">
                    <div className="flex items-start gap-3">
                      <span className="w-7 h-7 rounded-lg flex items-center justify-center text-xs font-extrabold shrink-0 bg-[hsl(var(--fm-accent))] text-[hsl(var(--fm-accent-ink))]">
                        {feat.number}
                      </span>
                      <h4 className="fm-display text-base font-bold leading-snug text-[hsl(var(--fm-ink))]">
                        {feat.title}
                      </h4>
                    </div>
                    <ul className="space-y-1.5 pl-1">
                      {feat.items.map((item) => (
                        <li
                          key={item}
                          className="flex items-start gap-2 text-sm leading-relaxed text-[hsl(var(--fm-muted))]"
                        >
                          <CheckCircle2 className="w-4 h-4 mt-0.5 shrink-0 text-[hsl(var(--fm-accent))]" />
                          <span>{item}</span>
                        </li>
                      ))}
                    </ul>
                  </article>
                </div>
              ))}
            </div>
          </div>

          {/* Benefits */}
          <div className="rounded-2xl p-6 border border-[hsl(var(--fm-border))] bg-[hsl(var(--fm-surface))] space-y-4">
            <h3 className="fm-display text-lg sm:text-xl font-extrabold text-[hsl(var(--fm-ink))]">
              {tool.benefitsTitle}
            </h3>
            <ul className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {tool.benefits.map((benefit) => (
                <li
                  key={benefit}
                  className="flex items-start gap-2.5 text-sm text-[hsl(var(--fm-ink))]"
                >
                  <CheckCircle2 className="w-4 h-4 mt-0.5 shrink-0 text-[hsl(var(--fm-accent))]" />
                  <span>{benefit}</span>
                </li>
              ))}
            </ul>
          </div>

          {/* Closing + CTA */}
          <div className="rounded-2xl p-6 sm:p-7 border-2 border-[hsl(var(--fm-accent)/0.5)] bg-[hsl(var(--fm-surface))] text-center space-y-4">
            <h4 className="fm-display text-lg sm:text-2xl font-extrabold text-[hsl(var(--fm-ink))]">
              {tool.closingHeadline}
            </h4>
            <p className="text-sm sm:text-base text-[hsl(var(--fm-muted))] max-w-2xl mx-auto">
              {tool.closingText}
            </p>
            {tool.closingSubtext && (
              <p className="text-sm font-semibold text-[hsl(var(--fm-ink))]">{tool.closingSubtext}</p>
            )}

            <div className="pt-2">
              <button
                type="button"
                onClick={() => onVisitFullSite(tool)}
                className="inline-flex items-center justify-center gap-2.5 px-8 py-4 rounded-2xl fm-display text-base sm:text-lg font-extrabold bg-[hsl(var(--fm-accent))] text-[hsl(var(--fm-accent-ink))] hover:opacity-95 active:scale-[0.98] transition-all shadow-xl w-full sm:w-auto"
              >
                <span>Acessar o site completo</span>
                <ExternalLink className="w-5 h-5" />
              </button>
            </div>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}