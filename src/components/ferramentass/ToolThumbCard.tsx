import { useRef } from "react";
import {
  motion,
  useMotionValue,
  useSpring,
  useTransform,
  type MotionValue,
} from "framer-motion";
import { ArrowUpRight, Bot, Instagram, Layers, MessageCircle, Sparkles, TrendingUp, Zap } from "lucide-react";
import type { ToolSpec } from "@/lib/ferramentassData";

interface ToolThumbCardProps {
  tool: ToolSpec;
  scrollProgress: MotionValue<number>;
  onOpen: (tool: ToolSpec) => void;
}

export default function ToolThumbCard({ tool, scrollProgress, onOpen }: ToolThumbCardProps) {
  const isIg = tool.id === "instagram";
  const cardRef = useRef<HTMLButtonElement>(null);

  const pointerX = useMotionValue(0);
  const pointerY = useMotionValue(0);
  const smoothPointerX = useSpring(pointerX, { stiffness: 180, damping: 22 });
  const smoothPointerY = useSpring(pointerY, { stiffness: 180, damping: 22 });

  // Scroll-driven 3D motion: counter-rotates and glides smoothly in depth as user scrolls
  const scrollRotateY = useTransform(scrollProgress, [0, 0.35, 0.75, 1], isIg ? [7, 0, -6, -10] : [-7, 0, 6, 10]);
  const scrollRotateX = useTransform(scrollProgress, [0, 0.35, 0.75, 1], [6, 0, -5, -9]);
  const scrollY = useTransform(scrollProgress, [0, 0.45, 1], isIg ? [0, -14, 18] : [14, -18, 8]);
  const scrollScale = useTransform(scrollProgress, [0, 0.35, 0.85, 1], [0.97, 1, 0.99, 0.96]);

  const combinedRotateX = useTransform([scrollRotateX, smoothPointerY], ([sx, py]) => Number(sx) + Number(py));
  const combinedRotateY = useTransform([scrollRotateY, smoothPointerX], ([sy, px]) => Number(sy) + Number(px));

  const handlePointerMove = (e: React.PointerEvent<HTMLButtonElement>) => {
    if (e.pointerType !== "mouse" || !cardRef.current) return;
    const rect = cardRef.current.getBoundingClientRect();
    const nx = (e.clientX - rect.left) / rect.width - 0.5;
    const ny = (e.clientY - rect.top) / rect.height - 0.5;
    pointerX.set(nx * 14);
    pointerY.set(-ny * 12);
  };

  const handlePointerLeave = () => {
    pointerX.set(0);
    pointerY.set(0);
  };

  return (
    <motion.button
      ref={cardRef}
      type="button"
      onClick={() => onOpen(tool)}
      onPointerMove={handlePointerMove}
      onPointerLeave={handlePointerLeave}
      style={{ y: scrollY }}
      aria-label={`Abrir tudo sobre ${tool.thumbTitle}`}
      className={[
        "group fm-card-perspective relative block w-full h-full text-left rounded-3xl cursor-pointer select-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-offset-[hsl(var(--fm-canvas))]",
        isIg
          ? "focus-visible:ring-[hsl(var(--fm-ig-accent))]"
          : "focus-visible:ring-[hsl(var(--fm-wa-accent))]",
      ].join(" ")}
    >
      <motion.div
        style={{
          rotateX: combinedRotateX,
          rotateY: combinedRotateY,
          scale: scrollScale,
        }}
        className={[
          "pointer-events-none relative w-full h-full rounded-3xl p-6 sm:p-8 overflow-hidden flex flex-col justify-between transition-[box-shadow,transform] duration-200 group-active:scale-[0.985] will-change-transform",
          isIg ? "fm-thumb-instagram" : "fm-thumb-whatsapp",
        ].join(" ")}
      >
        <div className="fm-thumb-sheen" aria-hidden="true" />

        {/* Top visual thumbnail stage */}
        <div
          className={[
            "relative rounded-2xl p-5 mb-6 overflow-hidden border transition-transform duration-300 group-hover:scale-[1.01]",
            isIg
              ? "bg-[hsl(var(--fm-ig-bg)/0.9)] border-[hsl(var(--fm-ig-border))]"
              : "bg-[hsl(var(--fm-wa-ink))] text-[hsl(var(--fm-wa-bg))] border-[hsl(var(--fm-wa-ink)/0.14)]",
          ].join(" ")}
        >
        <div className="flex items-center justify-between gap-3 mb-5">
          <div
            className={[
              "w-12 h-12 rounded-2xl flex items-center justify-center shadow-lg",
              isIg
                ? "bg-[hsl(var(--fm-ig-accent))] text-[hsl(var(--fm-ig-accent-ink))]"
                : "bg-[hsl(var(--fm-wa-accent-bright))] text-[hsl(var(--fm-wa-ink))]",
            ].join(" ")}
          >
            {isIg ? <Instagram className="w-6 h-6" /> : <MessageCircle className="w-6 h-6" />}
          </div>
          <span
            className={[
              "text-[11px] font-bold tracking-[0.18em] uppercase px-3 py-1 rounded-full border",
              isIg
                ? "border-[hsl(var(--fm-ig-accent)/0.45)] text-[hsl(var(--fm-ig-accent))] bg-[hsl(var(--fm-ig-accent)/0.1)]"
                : "border-[hsl(var(--fm-wa-accent-bright)/0.5)] text-[hsl(var(--fm-wa-accent-bright))] bg-[hsl(var(--fm-wa-accent-bright)/0.12)]",
            ].join(" ")}
          >
            {tool.brandName}
          </span>
        </div>

        {/* Layered 3D preview bars inside thumb */}
        <div className="grid grid-cols-3 gap-2.5">
          {(isIg
            ? [
                { icon: TrendingUp, label: "Prospecção", stat: "Públicos" },
                { icon: Bot, label: "IA + CRM", stat: "24h ativo" },
                { icon: Sparkles, label: "Conteúdo IA", stat: "Posts + Reels" },
              ]
            : [
                { icon: Zap, label: "API Meta", stat: "Oficial" },
                { icon: Bot, label: "Agente IA", stat: "ChatGPT 24h" },
                { icon: Layers, label: "CRM Kanban", stat: "Disparos" },
              ]
          ).map(({ icon: Icon, label, stat }) => (
            <div
              key={label}
              className={[
                "rounded-xl p-3 border transition-transform duration-300 group-hover:-translate-y-0.5",
                isIg
                  ? "bg-[hsl(var(--fm-ig-surface))] border-[hsl(var(--fm-ig-border))]"
                  : "bg-[hsl(0_0%_100%/0.07)] border-[hsl(0_0%_100%/0.12)]",
              ].join(" ")}
            >
              <Icon
                className={[
                  "w-4 h-4 mb-2",
                  isIg ? "text-[hsl(var(--fm-ig-accent))]" : "text-[hsl(var(--fm-wa-accent-bright))]",
                ].join(" ")}
              />
              <p className="text-[11px] font-bold leading-tight">{label}</p>
              <p className="text-[10px] opacity-70 mt-0.5">{stat}</p>
            </div>
          ))}
        </div>
        </div>

        {/* Title & copy */}
        <div className="space-y-3">
          <h2 className="fm-display text-2xl sm:text-3xl font-extrabold tracking-tight leading-tight">
            {tool.thumbTitle}
          </h2>
          <p
            className={[
              "text-xs sm:text-sm font-semibold tracking-wide",
              isIg ? "text-[hsl(var(--fm-ig-accent))]" : "text-[hsl(var(--fm-wa-accent))]",
            ].join(" ")}
          >
            {tool.tagline}
          </p>
          <p
            className={[
              "text-sm leading-relaxed line-clamp-3",
              isIg ? "text-[hsl(var(--fm-ig-muted))]" : "text-[hsl(var(--fm-wa-muted))]",
            ].join(" ")}
          >
            {tool.intro}
          </p>
        </div>

        {/* Action footer */}
        <div
          className={[
            "mt-6 pt-5 border-t flex items-center justify-between gap-4",
            isIg ? "border-[hsl(var(--fm-ig-border))]" : "border-[hsl(var(--fm-wa-border))]",
          ].join(" ")}
        >
          <div>
            <span className="text-xs font-semibold opacity-75 block">
              {tool.features.length} recursos completos
            </span>
            <span className="text-sm font-extrabold">Ver tudo o que a ferramenta faz</span>
          </div>
          <span
            className={[
              "w-11 h-11 rounded-full flex items-center justify-center shrink-0 transition-transform duration-300 group-hover:scale-110 group-hover:rotate-6",
              isIg
                ? "bg-[hsl(var(--fm-ig-accent))] text-[hsl(var(--fm-ig-accent-ink))]"
                : "bg-[hsl(var(--fm-wa-accent))] text-[hsl(var(--fm-wa-accent-ink))]",
            ].join(" ")}
          >
            <ArrowUpRight className="w-5 h-5" />
          </span>
        </div>
      </motion.div>
    </motion.button>
  );
}