import { motion, useReducedMotion } from 'framer-motion';
import { Briefcase, CheckCircle2, FileSignature, Gift, GraduationCap, Instagram, Sparkles, Target, Zap } from 'lucide-react';
import { serviceBonusCopy, type SalesLang, type ServiceBonusCopy } from '@/lib/salesCopy';

const serviceIcons = [Sparkles, Instagram, Target, Zap, FileSignature] as const;

/**
 * Bônus exibido logo abaixo dos valores: mostra que dá para faturar
 * prestando serviço com a MRO e que existe um módulo tutorial incluso.
 * Apenas apresentação — não mexe em preço, checkout nem provisionamento.
 */
export function MroServiceBonus({ onCta, lang = 'pt', copy }: { onCta?: () => void; lang?: SalesLang; copy?: Partial<ServiceBonusCopy> }) {
  const reducedMotion = useReducedMotion();
  // `copy` troca só os textos informados nesta página; as demais seguem com o texto padrão.
  const t = { ...serviceBonusCopy[lang], ...copy };

  return (
    <section className="py-16 md:py-24 px-4 border-t border-border bg-secondary/20">
      <div className="max-w-6xl mx-auto">
        <header className="text-center mb-10 md:mb-14">
          <span className="inline-flex items-center gap-2 bg-primary text-primary-foreground font-black uppercase text-xs sm:text-sm px-4 py-2 rounded-full mb-6">
            <Gift className="w-4 h-4" /> {t.badge}
          </span>
          <h2 className="mro-sales-title text-3xl md:text-5xl uppercase leading-tight">
            {t.titlePrefix}<span className="text-primary">{t.titleHighlight}</span>
            <br />
            {t.titleSuffix}
          </h2>
          <p className="text-muted-foreground text-lg max-w-2xl mx-auto mt-5">
            {t.subtitle}
          </p>

          <div className="mt-6 inline-flex items-center gap-3 border border-primary/50 bg-card rounded-xl px-5 py-3 text-left">
            <GraduationCap className="w-7 h-7 text-primary shrink-0" />
            <p className="text-sm sm:text-base text-foreground">
              {t.tutorialPrefix}<strong className="text-primary">{t.tutorialHighlight}</strong>{t.tutorialSuffix}
            </p>
          </div>
        </header>

        <div className="text-center mb-10 md:mb-12">
          <h3 className="text-2xl md:text-4xl font-black uppercase leading-tight text-foreground">
            {t.solutionsLine1}
            <br />
            <span className="text-primary">{t.solutionsLine2}</span>
          </h3>
          <p className="text-muted-foreground text-base md:text-lg max-w-2xl mx-auto mt-4">
            {t.solutionsSub}
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {t.services.map((service, i) => {
            const Icon = serviceIcons[i] ?? Sparkles;
            return (
              <motion.article
                key={service.title}
                initial={reducedMotion ? false : { opacity: 0, y: 20 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true, amount: 0.2 }}
                transition={{ delay: reducedMotion ? 0 : i * 0.05 }}
                className="mro-feature border border-border bg-card rounded-lg p-6 flex flex-col"
              >
                <div className="flex items-center gap-3 mb-4">
                  <span className="bg-primary text-primary-foreground rounded-lg p-2.5 inline-flex">
                    <Icon size={20} />
                  </span>
                  <h4 className="text-lg md:text-xl font-bold text-foreground">{service.title}</h4>
                </div>
                <ul className="space-y-2 mb-5 flex-1">
                  {service.items.map((item) => (
                    <li key={item} className="flex items-start gap-2 text-sm text-muted-foreground">
                      <CheckCircle2 className="w-4 h-4 text-primary shrink-0 mt-0.5" />
                      {item}
                    </li>
                  ))}
                </ul>
                <p className="text-sm font-semibold text-foreground border-t border-border pt-4">{service.footer}</p>
              </motion.article>
            );
          })}

          <article className="border-2 border-primary bg-card rounded-lg p-6 flex flex-col items-center justify-center text-center">
            <Briefcase className="w-10 h-10 text-primary mb-3" />
            <p className="text-lg font-black uppercase text-foreground mb-2">{t.closingTitle}</p>
            <p className="text-sm text-muted-foreground mb-5">{t.closingSub}</p>
            {onCta && (
              <button
                type="button"
                onClick={onCta}
                className="bg-primary text-primary-foreground font-black uppercase text-sm px-6 py-3 rounded-full hover:opacity-90 transition-opacity"
              >
                {t.cta}
              </button>
            )}
          </article>
        </div>
      </div>
    </section>
  );
}
