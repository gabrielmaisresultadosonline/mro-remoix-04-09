import { Bot, Brain, CalendarClock, CheckCircle2, Headset, Image as ImageIcon, LineChart, Target } from 'lucide-react';

const steps = [
  { icon: Brain, title: 'Estratégia do mês', text: 'A I.A entende o seu negócio e monta o planejamento de conteúdo do mês inteiro.' },
  { icon: ImageIcon, title: 'Criação dos conteúdos', text: 'Posts únicos, carrosséis e imagens para o Instagram saem prontos, com legenda.' },
  { icon: CalendarClock, title: 'Programação', text: 'Publicações e Stories ficam agendados nos melhores horários, sem você precisar postar.' },
  { icon: Target, title: 'Prospecção e engajamento', text: 'Curtidas, seguir e deixar de seguir, reações a Stories e contato com o público certo.' },
  { icon: LineChart, title: 'Acompanhamento', text: 'Você vê o crescimento da conta e os resultados de cada ação em um só lugar.' },
];

const facts = [
  'Não precisa entender de marketing',
  'Não precisa saber criar artes',
  'Não precisa ter equipe',
  'Funciona no seu notebook ou computador',
];

/**
 * Declara que a MRO faz a gestão de marketing inteira de forma automática e com suporte.
 * Apenas apresentação — não mexe em preço, checkout nem provisionamento.
 */
export function MroAutomaticManagement({ onCta }: { onCta?: () => void }) {
  return (
    <section className="py-16 md:py-24 px-4 border-t border-border bg-background">
      <div className="max-w-6xl mx-auto">
        <header className="text-center mb-10 md:mb-14">
          <span className="inline-flex items-center gap-2 bg-primary text-primary-foreground font-black uppercase text-xs sm:text-sm px-4 py-2 rounded-full mb-6">
            <Bot className="w-4 h-4" /> Tudo automático + suporte
          </span>
          <h2 className="mro-sales-title text-3xl md:text-5xl uppercase leading-tight">
            Uma gestão de marketing completa,
            <br />
            <span className="text-primary">mesmo sem conhecimento nenhum</span>
          </h2>
          <p className="text-muted-foreground text-lg max-w-3xl mx-auto mt-5">
            Agora a MRO também cria os conteúdos. A ferramenta faz o processo inteiro sozinha, do planejamento à publicação:
            você liga, configura uma vez e ela trabalha por você.
          </p>
        </header>

        <ol className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
          {steps.map((step, i) => (
            <li key={step.title} className="rounded-2xl border border-border bg-card p-5">
              <div className="flex items-center justify-between">
                <span className="flex h-11 w-11 items-center justify-center rounded-full bg-primary/15">
                  <step.icon className="h-6 w-6 text-primary" />
                </span>
                <span className="text-sm font-black text-muted-foreground">{i + 1}</span>
              </div>
              <h3 className="mt-4 text-lg font-black text-foreground">{step.title}</h3>
              <p className="mt-2 text-sm leading-relaxed text-muted-foreground">{step.text}</p>
              <p className="mt-3 text-xs font-bold uppercase tracking-wide text-primary">Automático</p>
            </li>
          ))}
        </ol>

        <div className="mt-8 grid gap-4 lg:grid-cols-2">
          <div className="rounded-2xl border border-primary/50 bg-card p-6">
            <h3 className="text-xl font-black uppercase text-foreground">A ferramenta faz tudo por você</h3>
            <ul className="mt-4 grid gap-3 sm:grid-cols-2">
              {facts.map((fact) => (
                <li key={fact} className="flex items-start gap-2 text-sm sm:text-base text-foreground">
                  <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-primary" /> {fact}
                </li>
              ))}
            </ul>
          </div>
          <div className="rounded-2xl border border-primary/50 bg-card p-6">
            <h3 className="flex items-center gap-2 text-xl font-black uppercase text-foreground">
              <Headset className="h-6 w-6 text-primary" /> Suporte incluso
            </h3>
            <p className="mt-4 text-sm sm:text-base leading-relaxed text-muted-foreground">
              Você não fica sozinho: nossa equipe acompanha você na instalação e no uso da ferramenta,
              e os tutoriais mostram cada passo. É só seguir e deixar a MRO trabalhar.
            </p>
          </div>
        </div>

        {onCta && (
          <div className="mt-10 text-center">
            <button type="button" onClick={onCta} className="rounded-full bg-primary px-8 py-4 text-base sm:text-lg font-black uppercase text-primary-foreground shadow-lg transition-transform hover:scale-[1.02]">
              Quero a MRO trabalhando por mim
            </button>
          </div>
        )}
      </div>
    </section>
  );
}
