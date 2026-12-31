import { useEffect, useState } from "react";
import { Check, CreditCard, Loader2, Shield } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { supabase } from "@/integrations/supabase/client";
import { trackFacebookEvent, trackPageView } from "@/lib/facebookTracking";
import logoMro from "@/assets/logo-mro.png";
import { MRO_VALOR_PROMO as OFFER, MRO_VALOR_PROMO_SOURCE } from "../../supabase/functions/_shared/mro-black-promo";

const INCLUDED = [
  "Ferramenta MRO completa para Instagram",
  "1 conta do Instagram, fixa",
  "Acesso vitalício, sem mensalidade",
  "Área de membros com vídeos passo a passo",
  "Acesso enviado no seu e-mail após o pagamento",
];

const ValorPromo = () => {
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [username, setUsername] = useState("");
  const [phone, setPhone] = useState("");
  const [usernameError, setUsernameError] = useState("");
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    document.title = "Ferramenta MRO Vitalício — 1 conta do Instagram";
    trackPageView("Checkout - Valor Promo Vitalício");
  }, []);

  const changeUsername = (value: string) => {
    const cleaned = value.toLowerCase().replace(/[^a-z]/g, "");
    setUsername(cleaned);
    setUsernameError(value !== cleaned ? "Use apenas letras minúsculas, sem espaços ou números" : "");
  };

  const pay = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanPhone = phone.replace(/\D/g, "");
    if (name.trim().length < 2) return void toast.error("Informe seu nome completo");
    if (cleanPhone.length < 10) return void toast.error("Informe um WhatsApp válido com DDD");
    if (username.length < 4) return setUsernameError("Mínimo de 4 letras");

    setLoading(true);
    try {
      const { data, error } = await supabase.functions.invoke("create-mro-checkout", {
        body: {
          name: name.trim(),
          email: email.toLowerCase().trim(),
          username,
          phone: cleanPhone,
          planType: "lifetime",
          amount: OFFER.price,
          checkUserExists: true,
          source: MRO_VALOR_PROMO_SOURCE,
        },
      });
      if (error) throw error;
      if (data?.userExists) {
        setUsernameError("Este nome de usuário já está em uso. Escolha outro.");
        setLoading(false);
        return;
      }
      if (!data?.success || !data.payment_link) throw new Error(data?.error || "Sem link de pagamento");

      // Compra aprovada é enviada pelo servidor; aqui só o cadastro.
      trackFacebookEvent("CompleteRegistration", {
        content_name: "Ferramenta MRO - Promo Vitalício 1 conta",
        value: OFFER.price,
        currency: "BRL",
      });
      await new Promise((r) => setTimeout(r, 400));
      window.location.href = data.payment_link;
    } catch (err) {
      console.error("[valorpromo] checkout", err);
      toast.error("Não foi possível abrir o pagamento. Tente novamente.");
      setLoading(false);
    }
  };

  return (
    <div className="mro-intelligent-sales mro-light-palette min-h-screen">
      <main className="mx-auto grid max-w-5xl gap-8 px-4 py-8 md:grid-cols-2 md:items-center md:gap-14 md:py-16">
        <section>
          <img src={logoMro} alt="MRO — Mais Resultados Online" width={140} height={70} className="mro-brand-logo mb-6 h-12 w-auto object-contain" />
          <h1 className="text-5xl font-black leading-none sm:text-6xl">Vitalício</h1>
          <p className="mt-3 text-lg font-semibold">1 conta do Instagram</p>
          <p className="mt-5 text-2xl font-black sm:text-3xl">
            Pague R${OFFER.price}
            <span className="block text-cta">em até {OFFER.installments}x de R${OFFER.installment}</span>
          </p>
          <h2 className="mb-3 mt-7 text-base font-bold">O que você está comprando</h2>
          <ul className="space-y-2.5">
            {INCLUDED.map((item) => (
              <li key={item} className="flex gap-2.5">
                <Check className="mt-0.5 h-5 w-5 shrink-0 text-cta" aria-hidden />
                <span>{item}</span>
              </li>
            ))}
          </ul>
        </section>

        <form onSubmit={pay} className="space-y-4 rounded-2xl border border-border bg-card p-5 shadow-xl sm:p-7">
          <h2 className="text-xl font-black">Preencha e pague</h2>
          <div className="space-y-1.5">
            <Label htmlFor="vp-name">Nome completo</Label>
            <Input id="vp-name" autoComplete="name" value={name} onChange={(e) => setName(e.target.value)} maxLength={120} required className="h-12 text-base" />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="vp-email">E-mail</Label>
            <Input id="vp-email" type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} required className="h-12 text-base" />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="vp-username">Nome de usuário</Label>
            <Input id="vp-username" autoCapitalize="none" autoComplete="off" value={username} onChange={(e) => changeUsername(e.target.value)} maxLength={20} required aria-invalid={!!usernameError} aria-describedby="vp-username-help" className="h-12 text-base" />
            <p id="vp-username-help" role={usernameError ? "alert" : undefined} className={`text-sm ${usernameError ? "font-semibold text-destructive" : "text-muted-foreground"}`}>
              {usernameError || "Será seu login na ferramenta. Só letras minúsculas."}
            </p>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="vp-phone">WhatsApp com DDD</Label>
            <Input id="vp-phone" type="tel" autoComplete="tel" placeholder="(11) 99999-9999" value={phone} onChange={(e) => setPhone(e.target.value)} maxLength={20} required className="h-12 text-base" />
          </div>
          <Button type="submit" disabled={loading} className="h-14 w-full rounded-xl bg-primary text-lg font-black">
            {loading ? <Loader2 className="mr-2 h-5 w-5 animate-spin" /> : <CreditCard className="mr-2 h-5 w-5" />}
            {loading ? "Abrindo pagamento..." : `Pagar R$${OFFER.price}`}
          </Button>
          <p className="flex items-center justify-center gap-2 text-sm text-muted-foreground">
            <Shield className="h-4 w-4" aria-hidden /> Pagamento seguro pela InfiniPay
          </p>
        </form>
      </main>
    </div>
  );
};

export default ValorPromo;
