import "@fontsource/sora/600.css";
import "@fontsource/sora/700.css";
import "@fontsource/sora/800.css";
import "@fontsource/manrope/400.css";
import "@fontsource/manrope/600.css";
import "@fontsource/manrope/700.css";

import { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { motion, useScroll, useSpring, useTransform } from "framer-motion";
import { ChevronDown, Instagram, MessageCircle } from "lucide-react";
import logoMroWhite from "@/assets/logo-mro-white.png";
import ToolThumbCard from "@/components/ferramentass/ToolThumbCard";
import ToolDetailModal from "@/components/ferramentass/ToolDetailModal";
import {
  FERRAMENTASS_LOGO_URL,
  INSTAGRAM_TOOL,
  WHATSAPP_TOOL,
  type ToolSpec,
} from "@/lib/ferramentassData";
import {
  fetchFerramentassPixelConfig,
  fireFerramentassPixelEvent,
  trackFerramentassEvent,
  type FerramentassPixelConfig,
} from "@/lib/ferramentassTracking";

export default function Ferramentass() {
  const navigate = useNavigate();
  const pageRef = useRef<HTMLDivElement>(null);
  const trackedRef = useRef(false);

  const [selectedTool, setSelectedTool] = useState<ToolSpec | null>(null);
  const [pixelConfig, setPixelConfig] = useState<FerramentassPixelConfig | null>(null);
  const [logoSrc, setLogoSrc] = useState(FERRAMENTASS_LOGO_URL);

  const { scrollYProgress } = useScroll({
    target: pageRef,
    offset: ["start start", "end end"],
  });
  const smoothProgress = useSpring(scrollYProgress, { stiffness: 110, damping: 24, mass: 0.35 });

  // Full-page 3D transforms driven by scroll
  const gridRotateX = useTransform(smoothProgress, [0, 0.5, 1], [68, 54, 40]);
  const gridY = useTransform(smoothProgress, [0, 1], [0, -140]);
  const gridScale = useTransform(smoothProgress, [0, 1], [1.1, 1.35]);

  const ringRotateZ = useTransform(smoothProgress, [0, 1], [0, 110]);
  const ringRotateX = useTransform(smoothProgress, [0, 1], [58, 22]);
  const ringY = useTransform(smoothProgress, [0, 1], [-40, 180]);

  const igAuraX = useTransform(smoothProgress, [0, 1], [-40, 60]);
  const waAuraX = useTransform(smoothProgress, [0, 1], [40, -60]);

  const heroZ = useTransform(smoothProgress, [0, 0.35], [0, -45]);
  const heroRotateX = useTransform(smoothProgress, [0, 0.35], [0, 10]);
  const heroOpacity = useTransform(smoothProgress, [0, 0.45], [1, 0.45]);

  const igBandRotateY = useTransform(smoothProgress, [0.35, 0.72, 1], [-12, 0, 8]);
  const waBandRotateY = useTransform(smoothProgress, [0.35, 0.72, 1], [12, 0, -8]);
  const bandRotateX = useTransform(smoothProgress, [0.35, 0.72, 1], [14, 0, -8]);

  useEffect(() => {
    document.title = "MRO Ferramentas — Instagram & WhatsApp";
    if (trackedRef.current) return;
    trackedRef.current = true;

    void trackFerramentassEvent("visit", window.location.pathname);
    void fetchFerramentassPixelConfig().then((cfg) => {
      setPixelConfig(cfg);
      fireFerramentassPixelEvent(cfg, "PageView");
    });
  }, []);

  const handleOpenTool = (tool: ToolSpec) => {
    setSelectedTool(tool);
    const eventType = tool.id === "instagram" ? "click_instagram" : "click_whatsapp";
    void trackFerramentassEvent(eventType, window.location.pathname);
    fireFerramentassPixelEvent(pixelConfig, "ViewContent", {
      content_name: tool.thumbTitle,
      content_category: tool.id,
    });
  };

  const handleVisitFullSite = (tool: ToolSpec) => {
    const eventType = tool.id === "instagram" ? "site_instagram" : "site_whatsapp";
    void trackFerramentassEvent(eventType, window.location.pathname);
    fireFerramentassPixelEvent(pixelConfig, "Lead", {
      content_name: tool.thumbTitle,
      content_category: tool.id,
    });
    if (tool.fullSiteExternal) {
      window.open(tool.fullSiteHref, "_blank", "noopener,noreferrer");
    } else {
      setSelectedTool(null);
      navigate(tool.fullSiteHref);
    }
  };

  return (
    <div ref={pageRef} className="ferramentass-page relative min-h-[155vh] selection:bg-[hsl(var(--fm-ig-accent))] selection:text-[hsl(var(--fm-ig-accent-ink))]">
      {/* Fixed 3D depth backdrop that reacts continuously to scroll */}
      <div className="fixed inset-0 pointer-events-none overflow-hidden fm-stage-perspective" aria-hidden="true">
        <motion.div
          style={{ x: igAuraX }}
          className="absolute -top-32 -left-24 w-[420px] h-[420px] sm:w-[560px] sm:h-[560px] rounded-full blur-[130px] opacity-25 bg-[hsl(var(--fm-ig-accent))]"
        />
        <motion.div
          style={{ x: waAuraX }}
          className="absolute top-1/4 -right-24 w-[420px] h-[420px] sm:w-[560px] sm:h-[560px] rounded-full blur-[130px] opacity-25 bg-[hsl(var(--fm-wa-accent-bright))]"
        />

        <motion.div
          style={{
            rotateX: gridRotateX,
            y: gridY,
            scale: gridScale,
          }}
          className="fm-grid-plane absolute inset-[-25%] origin-center"
        />

        <motion.div
          style={{
            rotateZ: ringRotateZ,
            rotateX: ringRotateX,
            y: ringY,
          }}
          className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 w-[520px] h-[520px] sm:w-[820px] sm:h-[820px] rounded-full border border-[hsl(var(--fm-grid-line)/0.1)]"
        />
      </div>

      {/* Top logo bar */}
      <header className="relative z-20 pt-7 sm:pt-10 px-4">
        <div className="max-w-6xl mx-auto flex flex-col items-center">
          <img
            src={logoSrc}
            onError={() => setLogoSrc(logoMroWhite)}
            alt="MRO — Mais Resultados Online"
            className="h-12 sm:h-16 w-auto object-contain drop-shadow-[0_6px_24px_hsl(0_0%_0%/0.65)]"
          />
        </div>
      </header>

      {/* Main 3D Stage */}
      <main className="relative z-10 max-w-6xl mx-auto px-4 sm:px-6 pt-8 sm:pt-12 pb-20 space-y-14 sm:space-y-24">
        <section className="fm-stage-perspective text-center">
          <motion.div
            style={{ z: heroZ, rotateX: heroRotateX, opacity: heroOpacity }}
            className="fm-preserve-3d max-w-3xl mx-auto space-y-4"
          >
            <p className="text-xs sm:text-sm font-bold uppercase tracking-[0.26em] text-[hsl(var(--fm-ig-accent))]">
              Escolha sua plataforma
            </p>
            <h1 className="fm-display text-4xl sm:text-6xl font-extrabold tracking-tight leading-[1.06]">
              Nossas Ferramentas de Automação e IA
            </h1>
            <p className="text-sm sm:text-lg text-[hsl(var(--fm-canvas-muted))] max-w-2xl mx-auto">
              Toque em uma das opções abaixo para explorar tudo o que cada ferramenta entrega ao seu negócio.
            </p>
          </motion.div>
        </section>

        {/* Two Hero 3D Thumb Buttons */}
        <section aria-label="Ferramentas disponíveis">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 sm:gap-8 items-stretch">
            <ToolThumbCard tool={INSTAGRAM_TOOL} scrollProgress={smoothProgress} onOpen={handleOpenTool} />
            <ToolThumbCard tool={WHATSAPP_TOOL} scrollProgress={smoothProgress} onOpen={handleOpenTool} />
          </div>
          <div className="mt-8 flex justify-center">
            <span className="pointer-events-none inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.2em] text-[hsl(var(--fm-canvas-muted))]">
              <ChevronDown className="w-4 h-4 animate-bounce" />
              Role para explorar em 3D
            </span>
          </div>
        </section>

        {/* Scroll-driven 3D Perspective Deep-Dive Strip */}
        <section className="pt-4 sm:pt-8 space-y-6">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 sm:gap-8">
            <button
              type="button"
              onClick={() => handleOpenTool(INSTAGRAM_TOOL)}
              aria-label="Abrir todos os 14 recursos do Instagram"
              className="group fm-card-perspective relative block w-full text-left cursor-pointer rounded-3xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[hsl(var(--fm-ig-accent))]"
            >
              <motion.div
                style={{ rotateY: igBandRotateY, rotateX: bandRotateX }}
                className="pointer-events-none rounded-3xl p-6 sm:p-8 border border-[hsl(var(--fm-ig-accent)/0.35)] bg-[hsl(var(--fm-ig-surface)/0.92)] text-[hsl(var(--fm-ig-ink))] space-y-5 transition-transform duration-200 group-active:scale-[0.985] will-change-transform"
              >
                <div className="flex items-center gap-3">
                  <span className="w-10 h-10 rounded-xl flex items-center justify-center bg-[hsl(var(--fm-ig-accent))] text-[hsl(var(--fm-ig-accent-ink))]">
                    <Instagram className="w-5 h-5" />
                  </span>
                  <div>
                    <p className="text-[11px] font-extrabold uppercase tracking-[0.2em] text-[hsl(var(--fm-ig-accent))]">
                      {INSTAGRAM_TOOL.brandName}
                    </p>
                    <h2 className="fm-display text-xl sm:text-2xl font-extrabold">
                      {INSTAGRAM_TOOL.thumbTitle}
                    </h2>
                  </div>
                </div>
                <ul className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-sm text-[hsl(var(--fm-ig-muted))]">
                  {INSTAGRAM_TOOL.features.slice(0, 8).map((f) => (
                    <li
                      key={f.number}
                      className="rounded-xl px-3.5 py-2.5 border border-[hsl(var(--fm-ig-border))] bg-[hsl(var(--fm-ig-bg)/0.7)] text-[hsl(var(--fm-ig-ink))] font-semibold text-xs sm:text-sm"
                    >
                      <span className="text-[hsl(var(--fm-ig-accent))] mr-1.5">{f.number}.</span>
                      {f.title}
                    </li>
                  ))}
                </ul>
                <span className="block w-full text-center py-3.5 px-5 rounded-2xl fm-display font-extrabold text-sm bg-[hsl(var(--fm-ig-accent))] text-[hsl(var(--fm-ig-accent-ink))] group-hover:brightness-105 transition">
                  Abrir todos os 14 recursos do Instagram
                </span>
              </motion.div>
            </button>

            <button
              type="button"
              onClick={() => handleOpenTool(WHATSAPP_TOOL)}
              aria-label="Abrir todos os 12 recursos do WhatsApp"
              className="group fm-card-perspective relative block w-full text-left cursor-pointer rounded-3xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[hsl(var(--fm-wa-accent))]"
            >
              <motion.div
                style={{ rotateY: waBandRotateY, rotateX: bandRotateX }}
                className="pointer-events-none rounded-3xl p-6 sm:p-8 border border-[hsl(var(--fm-wa-accent)/0.4)] bg-[hsl(var(--fm-wa-bg))] text-[hsl(var(--fm-wa-ink))] space-y-5 transition-transform duration-200 group-active:scale-[0.985] will-change-transform"
              >
                <div className="flex items-center gap-3">
                  <span className="w-10 h-10 rounded-xl flex items-center justify-center bg-[hsl(var(--fm-wa-accent))] text-[hsl(var(--fm-wa-accent-ink))]">
                    <MessageCircle className="w-5 h-5" />
                  </span>
                  <div>
                    <p className="text-[11px] font-extrabold uppercase tracking-[0.2em] text-[hsl(var(--fm-wa-accent))]">
                      {WHATSAPP_TOOL.brandName}
                    </p>
                    <h2 className="fm-display text-xl sm:text-2xl font-extrabold">
                      {WHATSAPP_TOOL.thumbTitle}
                    </h2>
                  </div>
                </div>
                <ul className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-sm">
                  {WHATSAPP_TOOL.features.slice(0, 8).map((f) => (
                    <li
                      key={f.number}
                      className="rounded-xl px-3.5 py-2.5 border border-[hsl(var(--fm-wa-border))] bg-[hsl(var(--fm-wa-surface))] text-[hsl(var(--fm-wa-ink))] font-semibold text-xs sm:text-sm"
                    >
                      <span className="text-[hsl(var(--fm-wa-accent))] mr-1.5">{f.number}.</span>
                      {f.title}
                    </li>
                  ))}
                </ul>
                <span className="block w-full text-center py-3.5 px-5 rounded-2xl fm-display font-extrabold text-sm bg-[hsl(var(--fm-wa-accent))] text-[hsl(var(--fm-wa-accent-ink))] group-hover:brightness-105 transition">
                  Abrir todos os 12 recursos do WhatsApp
                </span>
              </motion.div>
            </button>
          </div>
        </section>
      </main>

      <ToolDetailModal
        tool={selectedTool}
        onClose={() => setSelectedTool(null)}
        onVisitFullSite={handleVisitFullSite}
      />
    </div>
  );
}