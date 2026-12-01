export type ToolId = "instagram" | "whatsapp";

export interface ToolFeature {
  number: number;
  title: string;
  items: string[];
  groupLabel?: string;
}

export interface ToolSpec {
  id: ToolId;
  thumbTitle: string;
  brandName: string;
  tagline: string;
  intro: string;
  sectionTitle: string;
  highlights: string[];
  features: ToolFeature[];
  benefitsTitle: string;
  benefits: string[];
  closingHeadline: string;
  closingText: string;
  closingSubtext?: string;
  fullSiteHref: string;
  fullSiteExternal: boolean;
}

export const FERRAMENTASS_LOGO_URL = "https://maisresultadosonline.com.br/assets/logo-mro-Cqe3By7y.png";

export const INSTAGRAM_TOOL: ToolSpec = {
  id: "instagram",
  thumbTitle: "Ferramenta Instagram",
  brandName: "MRO INTELIGENTE",
  tagline: "Prospecção • Automação • Inteligência Artificial • Criação de Conteúdo",
  intro:
    "Transforme seu Instagram em uma ferramenta de prospecção, relacionamento e crescimento. Automatize tarefas, encontre novos públicos, produza conteúdos profissionais e tenha mais tempo para cuidar do seu negócio.",
  sectionTitle: "Tudo o que a MRO oferece",
  highlights: ["Prospecção Inteligente", "Atendente com IA", "CRM Kanban", "Conteúdo Automático"],
  features: [
    {
      number: 1,
      title: "Prospecção inteligente de públicos",
      items: [
        "Rastreia seguidores de concorrentes e páginas estratégicas.",
        "Identifica pessoas que curtem e comentam em publicações.",
        "Organiza públicos em listas para prospecção.",
        "Encontre potenciais clientes alinhados ao seu nicho.",
      ],
    },
    {
      number: 2,
      title: "Envio de mensagens em massa",
      items: [
        "Envie mensagens para públicos selecionados.",
        "Utilize listas de seguidores, curtidores e comentaristas.",
        "Trabalhe com públicos rastreados ou listas personalizadas.",
        "Amplie suas oportunidades de relacionamento comercial.",
      ],
    },
    {
      number: 3,
      title: "Atendente automático com Inteligência Artificial",
      items: [
        "Integrado ao ChatGPT.",
        "Responde mensagens automaticamente.",
        "Esclarece dúvidas dos clientes.",
        "Personalize o atendimento com suas próprias instruções.",
        "Automatize conversas e abordagens comerciais.",
      ],
    },
    {
      number: 4,
      title: "CRM Kanban integrado",
      items: [
        "Organize seus contatos e oportunidades.",
        "Acompanhe o estágio de cada interessado.",
        "Separe novos contatos de potenciais compradores.",
        "Tenha mais controle sobre seu processo comercial.",
      ],
    },
    {
      number: 5,
      title: "Automação de Stories",
      items: [
        "Programe Stories automaticamente.",
        "Distribua publicações ao longo do dia.",
        "Defina horários de publicação.",
        "Mantenha seu Instagram ativo e atualizado.",
      ],
    },
    {
      number: 6,
      title: "Mensagem automática de boas-vindas",
      items: [
        "Receba novos seguidores com mensagens personalizadas.",
        "Apresente sua empresa, produtos e serviços.",
        "Inicie conversas automaticamente.",
        "Transforme novos seguidores em oportunidades de relacionamento.",
      ],
    },
    {
      number: 7,
      title: "Automação de engajamento",
      items: [
        "Curtidas automáticas.",
        "Seguir perfis estrategicamente.",
        "Deixar de seguir quem não segue de volta.",
        "Reagir a Stories.",
        "Remover seguidores falsos.",
      ],
    },
    {
      number: 8,
      title: "Inteligência Artificial para estratégias",
      items: [
        "Analisa seu perfil e seu nicho.",
        "Cria estratégias de crescimento.",
        "Desenvolve scripts de vendas.",
        "Sugere abordagens de prospecção.",
        "Gera ideias de conteúdo e posicionamento.",
      ],
    },
    {
      number: 9,
      groupLabel: "Criação de conteúdo automático com IA — Criação e publicação automatizadas",
      title: "Planejamento de conteúdo do mês",
      items: [
        "Gera estratégias para o mês inteiro.",
        "Organiza temas e assuntos.",
        "Cria calendário editorial.",
        "Personaliza o conteúdo conforme seu nicho.",
      ],
    },
    {
      number: 10,
      title: "Criação de posts profissionais",
      items: [
        "Gera posts individuais.",
        "Cria imagens e artes profissionais.",
        "Produz legendas automaticamente.",
        "Personaliza conteúdos para sua empresa.",
      ],
    },
    {
      number: 11,
      title: "Carrosséis automáticos",
      items: [
        "Cria carrosséis completos.",
        "Desenvolve textos e sequência de slides.",
        "Produz artes alinhadas ao seu posicionamento.",
        "Conteúdos prontos para publicar.",
      ],
    },
    {
      number: 12,
      title: "Artes com ou sem sua foto",
      items: [
        "Utilize suas próprias fotografias.",
        "Gere artes sem precisar aparecer.",
        "Personalize os materiais conforme sua identidade visual.",
      ],
    },
    {
      number: 13,
      title: "Estratégia de melhores horários",
      items: [
        "Identifica horários estratégicos para publicação.",
        "Organiza o calendário de postagens.",
        "Programa conteúdos automaticamente.",
      ],
    },
    {
      number: 14,
      title: "Publicação automática",
      items: [
        "Agenda posts e conteúdos.",
        "Programa publicações para os horários definidos.",
        "Automatiza a rotina de postagem.",
        "Menos trabalho manual no dia a dia.",
      ],
    },
  ],
  benefitsTitle: "Mais benefícios para seu negócio",
  benefits: [
    "Economize tempo com tarefas repetitivas.",
    "Tenha prospecção organizada.",
    "Amplie suas oportunidades de contato.",
    "Automatize parte do atendimento.",
    "Mantenha seu Instagram ativo.",
    "Produza conteúdo profissional com IA.",
    "Gerencie diferentes contas em uma única estrutura.",
    "Tenha mais organização e controle das oportunidades.",
  ],
  closingHeadline: "MRO INTELIGENTE — Mais resultados online.",
  closingText: "Uma única ferramenta para prospectar, automatizar, atender, criar conteúdos e gerenciar seu Instagram.",
  fullSiteHref: "/ferramentamropromo",
  fullSiteExternal: false,
};

export const WHATSAPP_TOOL: ToolSpec = {
  id: "whatsapp",
  thumbTitle: "Ferramenta para WhatsApp",
  brandName: "ZAPMRO",
  tagline: "Automação • Atendimento • Inteligência Artificial • CRM • Vendas",
  intro:
    "Transforme seu WhatsApp em uma central profissional de atendimento, vendas e relacionamento com clientes. Automatize conversas, envie campanhas, organize oportunidades e utilize Inteligência Artificial para atender seus clientes 24 horas por dia.",
  sectionTitle: "Tudo o que a ZAPMRO oferece",
  highlights: ["API Oficial Meta", "Agente IA 24h", "CRM Kanban", "Disparos em Massa"],
  features: [
    {
      number: 1,
      title: "WhatsApp API Oficial da Meta",
      items: [
        "Conexão pela infraestrutura oficial da Meta.",
        "Mais segurança e estabilidade para sua operação.",
        "Não depende de extensões de navegador.",
        "Utilize seu número em uma plataforma profissional.",
        "Estrutura preparada para operações comerciais em escala.",
      ],
    },
    {
      number: 2,
      title: "Disparos em massa",
      items: [
        "Envie mensagens para listas de contatos.",
        "Realize campanhas de comunicação.",
        "Envie notificações e atualizações.",
        "Programe disparos para datas e horários específicos.",
        "Utilize templates aprovados pela Meta.",
        "Acompanhe o andamento dos envios.",
      ],
    },
    {
      number: 3,
      title: "Templates inteligentes",
      items: [
        "Mensagens de marketing para promoções e ofertas.",
        "Templates de utilidade para notificações e lembretes.",
        "Mensagens com imagens e vídeos.",
        "Botões interativos de chamada para ação.",
        "Carrosséis de produtos e serviços.",
      ],
    },
    {
      number: 4,
      title: "Agente de Inteligência Artificial integrado ao ChatGPT",
      items: [
        "Atendimento automático 24 horas.",
        "Responde dúvidas dos clientes.",
        "Apresenta produtos e serviços.",
        "Qualifica potenciais compradores.",
        "Conduz conversas comerciais.",
        "Personalize o comportamento da IA com seus próprios prompts.",
        "Configure regras, personalidade e estratégias de vendas.",
        "Integração com templates e botões interativos.",
      ],
    },
    {
      number: 5,
      title: "CRM Kanban completo",
      items: [
        "Organize seus clientes por etapas de atendimento.",
        "Gerencie leads e oportunidades.",
        "Separe contatos em negociação e vendas concluídas.",
        "Utilize etiquetas personalizadas.",
        "Acompanhe o histórico das conversas.",
        "Visualize seu funil comercial.",
        "Evite perder oportunidades de vendas.",
      ],
    },
    {
      number: 6,
      title: "Atendimento profissional",
      items: [
        "Centralize suas conversas.",
        "Organize os contatos e atendimentos.",
        "Utilize respostas automatizadas.",
        "Integre o atendimento humano com a Inteligência Artificial.",
        "Tenha mais controle sobre sua equipe comercial.",
      ],
    },
    {
      number: 7,
      title: "Botões interativos",
      items: [
        "Botões de resposta rápida.",
        "Opções de SIM ou NÃO.",
        "Botões para direcionar o cliente.",
        "Chamadas para ação.",
        "Respostas que facilitam a jornada de compra.",
      ],
    },
    {
      number: 8,
      title: "Carrossel de produtos",
      items: [
        "Apresente vários produtos em uma única experiência.",
        "Exiba imagens e informações comerciais.",
        "Utilize botões de ação.",
        "Facilite a apresentação do seu catálogo.",
        "Torne suas campanhas mais interativas.",
      ],
    },
    {
      number: 9,
      title: "Agendamento inteligente de mensagens",
      items: [
        "Programe mensagens para datas específicas.",
        "Defina horários de envio.",
        "Automatize lembretes.",
        "Organize campanhas futuras.",
        "Automatize comunicações de pós-venda.",
      ],
    },
    {
      number: 10,
      title: "Relatórios e acompanhamento",
      items: [
        "Acompanhe mensagens enviadas.",
        "Visualize o progresso dos disparos.",
        "Consulte informações de entrega e leitura quando disponibilizadas pela Meta.",
        "Tenha maior controle sobre suas campanhas.",
      ],
    },
    {
      number: 11,
      title: "Inteligência Artificial personalizada",
      items: [
        "Configure seus próprios prompts.",
        "Cadastre informações sobre sua empresa.",
        "Treine o agente com sua base de conhecimento.",
        "Defina regras de atendimento.",
        "Crie estratégias de conversão.",
        "Personalize a comunicação conforme seu negócio.",
      ],
    },
    {
      number: 12,
      title: "Controle das janelas de atendimento da Meta",
      items: [
        "Identificação da janela de 24 horas.",
        "Identificação da janela especial de 72 horas para anúncios elegíveis.",
        "Visualização da validade de cada janela.",
        "Identificação de janelas abertas e expiradas.",
        "Controle do envio de mensagens livres e templates aprovados.",
      ],
    },
  ],
  benefitsTitle: "Mais benefícios para sua empresa",
  benefits: [
    "Atendimento automatizado 24 horas por dia.",
    "Redução de tarefas manuais.",
    "Mais agilidade no atendimento comercial.",
    "Organização completa dos contatos.",
    "Campanhas de marketing em escala.",
    "Acompanhamento de oportunidades de vendas.",
    "Comunicação profissional com seus clientes.",
    "Integração entre IA, CRM e WhatsApp.",
    "Mais produtividade para sua equipe.",
    "Estrutura preparada para o crescimento da sua empresa.",
  ],
  closingHeadline: "ZAPMRO — Sua empresa atendendo e vendendo de forma inteligente!",
  closingText:
    "Uma única plataforma para automatizar o WhatsApp, atender clientes com Inteligência Artificial, organizar seu comercial e realizar campanhas utilizando a API Oficial da Meta.",
  closingSubtext: "Mais tecnologia, mais organização e mais oportunidades para o seu negócio.",
  fullSiteHref: "https://zapmro.com.br",
  fullSiteExternal: true,
};