import { useCallback, useEffect, useRef, useState } from "react";
import * as DialogPrimitive from "@radix-ui/react-dialog";
import { Dialog, DialogDescription, DialogHeader, DialogOverlay, DialogPortal, DialogTitle } from "@/components/ui/dialog";
import { ArrowDown, CheckCircle2, ExternalLink, Instagram, MessageCircle, Sparkles, X } from "lucide-react";
import type { ToolSpec } from "@/lib/ferramentassData";

interface ToolDetailModalProps {
  tool: ToolSpec | null;
  onClose: () => void;
  onVisitFullSite: (tool: ToolSpec) => void;
}

export default function ToolDetailModal({ tool, onClose, onVisitFullSite }: ToolDetailModalProps) {
  const scrollRef = useRef<HTMLDivElement>(null);
  const ctaRef = useRef<HTMLDivElement>(null);
  const [showScrollHint, setShowScrollHint] = useState(true);
  const [ctaReached, setCtaReached] = useState(false);

  const updateScrollState = useCallback(() => {
    const el = scrollRef.current;
    if (!el) return;
    const remaining = el.scrollHeight - el.scrollTop - el.clientHeight;
    const nearBottom = remaining <= 80;

    let ctaVisible = nearBottom;
    if (ctaRef.current) {
      const ctaRect = ctaRef.current.getBoundingClientRect();
      const containerRect = el.getBoundingClientRect();
      ctaVisible = nearBottom || ctaRect.top <= containerRect.bottom - 48;
    }

    setCtaReached(ctaVisible);
    setShowScrollHint(!ctaVisible && remaining > 40);
  }, []);

  useEffect(() => {
    if (!tool) return;
    setCtaReached(false);
    setShowScrollHint(true);
    const frame = window.requestAnimationFrame(() => {
      if (scrollRef.current) scrollRef.current.scrollTop = 0;
      updateScrollState();
    });
    window.addEventListener("resize", updateScrollState);
    return () => {
      window.cancelAnimationFrame(frame);
      window.removeEventListener("resize", updateScrollState);
    };
  }, [tool, updateScrollState]);

  const handleScrollDown = () => {
    const el = scrollRef.current;
    if (!el) return;
    el.scrollBy({ top: Math.max(260, el.clientHeight * 0.65), behavior: "smooth" });
  };

  if (!tool) return null;
  const isIg = tool.id === "instagram";

  return (
    <Dialog open={Boolean(tool)} onOpenChange={(open) => !open && onClose()}>
      <DialogPortal>
        <DialogOverlay className="backdrop-blur-sm" />
        <DialogPrimitive.Content
          className={[
            "fixed left-1/2 top-1/2 z-50 -translate-x-1/2 -translate-y-1/2 flex flex-col w-[94vw] max-w-4xl max-h-[90dvh] overflow-hidden border-2 rounded-3xl shadow-2xl p-0 focus:outline-none data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0 data-[state=closed]:zoom-out-95 data-[state=open]:zoom-in-95",
            isIg ? "fm-modal-instagram" : "fm-modal-whatsapp",
          ].join(" ")}
        >
          {/* Fixed top bar with prominent X close icon */}
          <div className="shrink-0 relative px-5 py-4 sm:px-8 sm:py-5 border-b border-[hsl(var(--fm-border))] bg-[hsl(var(--fm-surface))] pr-16 sm:pr-20">
            <DialogHeader className="space-y-1.5 text-left">
              <div className="flex items-center gap-3">
                <span className="w-10 h-10 sm:w-11 sm:h-11 rounded-2xl flex items-center justify-center bg-[hsl(var(--fm-accent))] text-[hsl(var(--fm-accent-ink))] shrink-0">
                  {isIg ? <Instagram className="w-5 h-5 sm:w-6 sm:h-6" /> : <MessageCircle className="w-5 h-5 sm:w-6 sm:h-6" />}
                </span>
                <div className="min-w-0">
                  <span className="text-[11px] font-extrabold uppercase tracking-[0.2em] text-[hsl(var(--fm-accent))] block truncate">
                    {tool.brandName}
                  </span>
                  <DialogTitle className="fm-display text-xl sm:text-3xl font-extrabold text-[hsl(var(--fm-ink))] leading-tight">
                    {tool.thumbTitle}
                  </DialogTitle>
                </div>
              </div>
            </DialogHeader>

            <DialogPrimitive.Close
              aria-label="Fechar janela"
              className="absolute right-4 top-4 sm:right-6 sm:top-5 w-10 h-10 sm:w-11 sm:h-11 rounded-full flex items-center justify-center border border-[hsl(var(--fm-border))] bg-[hsl(var(--fm-bg))] text-[hsl(var(--fm-ink))] hover:border-[hsl(var(--fm-accent))] hover:text-[hsl(var(--fm-accent))] active:scale-95 transition focus:outline-none focus:ring-2 focus:ring-[hsl(var(--fm-accent))]"
            >
              <X className="w-5 h-5" />
            </DialogPrimitive.Close>
          </div>

          {/* Scrollable content area */}
          <div
            ref={scrollRef}
            onScroll={updateScrollState}
            className="flex-1 overflow-y-auto overscroll-contain p-5 sm:p-8 space-y-7 sm:space-y-8"
          >
            <div className="space-y-2">
              <p className="text-xs sm:text-sm font-bold text-[hsl(var(--fm-accent))]">{tool.tagline}</p>
              <DialogDescription className="text-sm sm:text-base leading-relaxed text-[hsl(var(--fm-muted))]">
                {tool.intro}
              </DialogDescription>
            </div>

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
          <div
            ref={ctaRef}
            className="rounded-2xl p-5 sm:p-7 border-2 border-[hsl(var(--fm-accent)/0.55)] bg-[hsl(var(--fm-surface))] text-center space-y-4"
          >
            <h4 className="fm-display text-lg sm:text-2xl font-extrabold text-[hsl(var(--fm-ink))]">
              {tool.closingHeadline}
            </h4>
            <p className="text-sm sm:text-base text-[hsl(var(--fm-muted))] max-w-2xl mx-auto">
              {tool.closingText}
            </p>
            {tool.closingSubtext && (
              <p className="text-sm font-semibold text-[hsl(var(--fm-ink))]">{tool.closingSubtext}</p>
            )}

            <div className="pt-2 flex flex-col sm:flex-row items-stretch sm:items-center justify-center gap-3">
              <button
                type="button"
                onClick={() => onVisitFullSite(tool)}
                data-reflective={ctaReached ? "true" : "false"}
                className="fm-cta-button inline-flex items-center justify-center gap-2.5 px-6 sm:px-8 py-4 rounded-2xl fm-display text-sm sm:text-lg font-extrabold bg-[hsl(var(--fm-accent))] text-[hsl(var(--fm-accent-ink))] hover:brightness-105 active:scale-[0.98] transition-all shadow-xl w-full sm:w-auto"
              >
                <span>Acessar o site completo</span>
                <ExternalLink className="w-5 h-5 shrink-0" />
              </button>
              <button
                type="button"
                onClick={onClose}
                data-reflective={ctaReached ? "true" : "false"}
                className="fm-cta-button inline-flex items-center justify-center gap-2 px-6 py-4 rounded-2xl fm-display text-sm sm:text-base font-bold border border-[hsl(var(--fm-border))] bg-[hsl(var(--fm-bg))] text-[hsl(var(--fm-ink))] hover:border-[hsl(var(--fm-accent))] active:scale-[0.98] transition-all w-full sm:w-auto"
              >
                <X className="w-4 h-4 shrink-0" />
                <span>Fechar</span>
              </button>
            </div>
          </div>
          </div>

          {/* Scroll-down indicator overlay when more content exists below */}
          {showScrollHint && (
            <div className="pointer-events-none absolute inset-x-0 bottom-0 z-20 flex justify-center pt-10 pb-3 sm:pb-4 bg-gradient-to-t from-[hsl(var(--fm-bg))] via-[hsl(var(--fm-bg)/0.88)] to-transparent">
              <button
                type="button"
                onClick={handleScrollDown}
                className="pointer-events-auto inline-flex items-center gap-2 px-4 py-2 rounded-full border border-[hsl(var(--fm-accent)/0.6)] bg-[hsl(var(--fm-surface)/0.96)] text-[hsl(var(--fm-ink))] shadow-lg hover:border-[hsl(var(--fm-accent))] active:scale-95 transition text-xs sm:text-sm font-bold"
              >
                <ArrowDown className="w-4 h-4 text-[hsl(var(--fm-accent))] animate-bounce shrink-0" />
                <span>Role para baixo para ver mais</span>
              </button>
            </div>
          )}
        </DialogPrimitive.Content>
      </DialogPortal>
    </Dialog>
  );
}