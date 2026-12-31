import { serve } from "https://deno.land/std@0.190.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.57.2";
import { currentPromoOffer, promoPlansOnSale, MRO_BLACK_PROMO_SOURCE, blackPromoPlan, isBlackPromoSource, isAffiliateSource, MRO_PROMO_PLAN_ORDER, MRO_PROMO_REGULAR, MRO_AFFILIATE_SOURCE, isValorPromoSource, MRO_VALOR_PROMO } from "../_shared/mro-black-promo.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

const INFINITEPAY_HANDLE = "paguemro";

const log = (step: string, details?: unknown) => {
  const timestamp = new Date().toISOString();
  const detailsStr = details ? ` - ${JSON.stringify(details)}` : "";
  console.log(`[${timestamp}] [CREATE-MRO-CHECKOUT] ${step}${detailsStr}`);
};

const generateNSU = () => {
  const timestamp = Date.now().toString(36);
  const random = Math.random().toString(36).substring(2, 8);
  return `MROIG${timestamp}${random}`.toUpperCase();
};

serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    log("Creating MRO checkout link");

    const supabaseUrl = Deno.env.get("SUPABASE_URL");
    const supabaseServiceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");

    if (!supabaseUrl || !supabaseServiceKey) {
      throw new Error("Missing Supabase configuration");
    }

    const supabase = createClient(supabaseUrl, supabaseServiceKey, {
      auth: { persistSession: false },
    });

    const body = await req.json();
    const { email, username, phone, name, checkUserExists, partner_id, redirectTo, source } = body;
    let { planType, amount } = body;

    // Black November: o valor cobrado vem do servidor, nunca do navegador.
    if (isBlackPromoSource(source)) {
      const blackPlan = blackPromoPlan(planType);
      if (!blackPlan || !promoPlansOnSale().includes(blackPlan)) {
        return new Response(
          JSON.stringify({ error: "Plano indisponível na oferta Black" }),
          { headers: { ...corsHeaders, "Content-Type": "application/json" }, status: 400 }
        );
      }
      planType = blackPlan;
      amount = currentPromoOffer(blackPlan).price; // valor do plano definido no servidor
      log("Black promo checkout", { source: MRO_BLACK_PROMO_SOURCE, planType, amount });
    }

    // /valorpromo: oferta única (vitalício 1 conta), com o valor definido no servidor.
    if (isValorPromoSource(source)) {
      planType = "lifetime";
      amount = MRO_VALOR_PROMO.price;
      log("Valor promo checkout", { planType, amount });
    }

    if (!email || !email.includes("@")) {
      return new Response(
        JSON.stringify({ error: "Email inválido" }),
        { headers: { ...corsHeaders, "Content-Type": "application/json" }, status: 400 }
      );
    }

    // O usuário aparece no e-mail de acesso: não pode conter marcação nem espaços.
    if (!username || username.length < 4 || username.length > 60 || /[<>"'&`\s]/.test(String(username).trim())) {
      return new Response(
        JSON.stringify({ error: "Nome de usuário inválido" }),
        { headers: { ...corsHeaders, "Content-Type": "application/json" }, status: 400 }
      );
    }

    // Páginas dos afiliados: mesmos planos da promo, com o valor definido no servidor.
    if (isAffiliateSource(source)) {
      const affiliatePlan = blackPromoPlan(planType);
      if (!affiliatePlan || !MRO_PROMO_PLAN_ORDER.includes(affiliatePlan)) {
        return new Response(
          JSON.stringify({ error: "Plano indisponível" }),
          { headers: { ...corsHeaders, "Content-Type": "application/json" }, status: 400 }
        );
      }
      planType = affiliatePlan;
      amount = MRO_PROMO_REGULAR[affiliatePlan].price;
      log("Affiliate checkout", { source: MRO_AFFILIATE_SOURCE, planType, amount });
    }

    const cleanEmail = email.toLowerCase().trim();
    const cleanUsername = username.toLowerCase().trim();
    const cleanPhone = phone ? phone.replace(/\D/g, "").trim() : "";
    const cleanName = name ? String(name).trim() : "";
    const orderNsu = generateNSU();
    const priceInCents = Math.round((amount || 397) * 100);
    const planLabel = planType === "lifetime" ? "VITALICIO" : planType === "trial" ? "TRIAL" : planType === "monthly" ? "MENSAL" : planType === "solo" ? "SOLO" : planType === "pro" ? "PRO" : planType === "agencia" ? "AGENCIA" : "ANUAL";

    // Verificar se usuário já existe na API interna (mro_tool_users)
    if (checkUserExists) {
      try {
        log("Checking if user exists in internal API (mro_tool_users)", { username: cleanUsername });
        const { data: existingUser, error: checkErr } = await supabase
          .from("mro_tool_users")
          .select("username")
          .eq("username", cleanUsername)
          .maybeSingle();

        if (checkErr) {
          log("Error checking user existence (continuing)", checkErr.message);
        } else if (existingUser?.username) {
          log("User already exists in internal API", { username: cleanUsername });
          return new Response(
            JSON.stringify({ error: "Este nome de usuário já está em uso. Escolha outro.", userExists: true }),
            { headers: { ...corsHeaders, "Content-Type": "application/json" }, status: 200 }

          );
        }
      } catch (e) {
        log("Error checking user existence (continuing)", e);
      }
    }


    // Redirect URL para página de obrigado (InfiniPay adiciona parâmetros automaticamente)
    // Só aceita retorno para o próprio site; qualquer outro endereço cai na página padrão.
    const isOwnSite = (value: unknown): value is string => {
      if (typeof value !== "string") return false;
      try {
        const url = new URL(value);
        return url.protocol === "https:" && /^(www\.)?maisresultadosonline\.com\.br$/i.test(url.hostname);
      } catch {
        return false;
      }
    };
    const redirectUrl = isOwnSite(redirectTo)
      ? redirectTo
      : `https://maisresultadosonline.com.br/mroobrigado`;
    
    // Webhook URL para receber notificação automática de pagamento
    // IMPORTANTE: A API pública da InfiniPay NÃO suporta webhook_url de forma confiável
    // O sistema usa polling via check-mro-payment para verificar pagamentos
    const webhookUrl = `${supabaseUrl}/functions/v1/infinitepay-webhook`;

    log("Preparing InfiniPay API request", { 
      email: cleanEmail, 
      username: cleanUsername,
      planType,
      orderNsu, 
      priceInCents,
      webhookUrl
    });

    // Descrição do produto inclui email e username para identificação
    // Formato: MROIG_PLANO_username_email (email pode incluir afiliado:email@real.com)
    let productDescription = `MROIG_${planLabel}_${cleanUsername}_${cleanEmail}`;
    
    // Email para mostrar no checkout (sem prefixo do afiliado)
    let customerEmailForPayment = cleanEmail;
    if (cleanEmail.includes(":") && cleanEmail.includes("@")) {
      const emailParts = cleanEmail.split(":");
      customerEmailForPayment = emailParts.slice(1).join(":");
    }

    // Criar checkout via API oficial (não link direto) para garantir webhook
    const lineItems = [{
      description: productDescription,
      quantity: 1,
      price: priceInCents,
    }];

    const infinitepayPayload: Record<string, unknown> = {
      handle: INFINITEPAY_HANDLE,
      items: lineItems,
      itens: lineItems, // compatibilidade
      order_nsu: orderNsu,
      redirect_url: redirectUrl,
      webhook_url: webhookUrl,
      customer: {
        email: customerEmailForPayment,
        ...(cleanName ? { name: cleanName } : {}),
        ...(cleanPhone ? { phone_number: cleanPhone, phone: cleanPhone } : {}),
      },
    };

    log("Calling InfiniPay API", infinitepayPayload);

    const infinitepayResponse = await fetch(
      "https://api.checkout.infinitepay.io/links",
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify(infinitepayPayload),
      }
    );

    const infinitepayData = await infinitepayResponse.json();
    log("InfiniPay API response", { status: infinitepayResponse.status, data: infinitepayData });

    let paymentLink: string;

    if (!infinitepayResponse.ok) {
      log("InfiniPay API error, using fallback link", infinitepayData);
      
      // Fallback: link manual
      const itemData = [{
        name: productDescription,
        price: priceInCents,
        quantity: 1
      }];
      const itemsEncoded = encodeURIComponent(JSON.stringify(itemData));
      paymentLink = `https://checkout.infinitepay.io/${INFINITEPAY_HANDLE}?items=${itemsEncoded}&redirect_url=${encodeURIComponent(redirectUrl)}&webhook_url=${encodeURIComponent(webhookUrl)}`;
    } else {
      // Extrair link do checkout da resposta
      paymentLink = infinitepayData.checkout_url || infinitepayData.link || infinitepayData.url;
      log("Payment link created via API", { paymentLink, orderNsu });
    }

    // Salvar pedido no banco (expira em 30 minutos)
    const expiresAt = new Date(Date.now() + 30 * 60 * 1000);
    const orderRow: Record<string, unknown> = {
        email: cleanEmail,
        partner_id: partner_id || null,
        source: typeof source === "string" && source.trim() ? source.trim().slice(0, 40) : null,
        username: cleanUsername,
        phone: cleanPhone || null,
        plan_type: planType,
        amount: amount || 397,
        status: "pending",
        nsu_order: orderNsu,
        infinitepay_link: paymentLink,
        expired_at: expiresAt.toISOString(),
    };
    let { data: orderData, error: insertError } = await supabase
      .from("mro_orders")
      .insert(cleanName ? { ...orderRow, customer_name: cleanName.slice(0, 120) } : orderRow)
      .select()
      .single();
    // Banco sem a coluna customer_name ainda: salva o pedido sem o nome.
    // Qualquer falha ao gravar com o nome: grava o pedido do jeito antigo
    // (email, usuário, telefone) para ele nunca sumir dos Pendentes.
    if (insertError && cleanName) {
      log("Insert with customer_name failed, retrying without it", insertError);
      ({ data: orderData, error: insertError } = await supabase.from("mro_orders").insert(orderRow).select().single());
    }

    if (insertError) {
      log("Error saving order", insertError);
      throw insertError;
    }

    log("Order created successfully", { orderId: orderData.id, paymentLink, orderNsu });

    return new Response(
      JSON.stringify({
        success: true,
        order_id: orderData.id,
        nsu_order: orderNsu,
        payment_link: paymentLink,
        email: cleanEmail,
        username: cleanUsername,
      }),
      { headers: { ...corsHeaders, "Content-Type": "application/json" }, status: 200 }
    );

  } catch (error) {
    const errorMessage = error instanceof Error ? error.message : String(error);
    log("ERROR", { message: errorMessage });

    return new Response(
      JSON.stringify({ error: errorMessage }),
      { headers: { ...corsHeaders, "Content-Type": "application/json" }, status: 500 }
    );
  }
});