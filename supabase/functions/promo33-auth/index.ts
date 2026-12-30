import { activatePaidPromo33, createPromo33Checkout } from "./payment.ts";
import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import * as bcrypt from "https://deno.land/x/bcrypt@v0.4.1/mod.ts";
import { issueClientSession, isClientSession, clientSessionDenied } from "../_shared/client-session.ts";

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

// Check password with bcrypt support and auto-upgrade
const checkPassword = async (
  supabase: any,
  userId: string,
  inputPassword: string,
  storedPassword: string
): Promise<boolean> => {
  if (storedPassword.startsWith("$2")) {
    // Password is already hashed with bcrypt
    return await bcrypt.compare(inputPassword, storedPassword);
  } else {
    // Legacy plaintext password - check and upgrade
    const isValid = storedPassword === inputPassword;
    
    if (isValid) {
      // Upgrade to bcrypt hash
      console.log(`[promo33-auth] Upgrading user password to bcrypt: ${userId}`);
      const salt = await bcrypt.genSalt(10);
      const hashedPassword = await bcrypt.hash(inputPassword, salt);
      
      await supabase
        .from("promo33_users")
        .update({ password: hashedPassword })
        .eq("id", userId);
    }
    
    return isValid;
  }
};

// Hash password for new users
const hashPassword = async (password: string): Promise<string> => {
  const salt = await bcrypt.genSalt(10);
  return await bcrypt.hash(password, salt);
};

serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const supabase = createClient(
      Deno.env.get('SUPABASE_URL') ?? '',
      Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? ''
    );

    const { action, email, password, name, phone, instagram_username, instagram_data, session_token, order_nsu, transaction_nsu, slug } = await req.json();

    // Ações sobre uma conta já existente exigem o comprovante emitido no login dela.
    if (['get_user', 'create_checkout', 'activate_subscription', 'update_instagram'].includes(action) &&
        !(await isClientSession(session_token, 'promo33', email))) {
      return clientSessionDenied(corsHeaders);
    }
    const withSession = async (user: Record<string, unknown>) => ({
      ...user,
      session_token: (action !== 'login' && action !== 'register' && typeof session_token === 'string' && session_token) || await issueClientSession('promo33', user.email),
    });

    console.log(`[promo33-auth] Action: ${action}, Email: ${email}`);

    switch (action) {
      case 'register': {
        // Check if user already exists
        const { data: existingUser } = await supabase
          .from('promo33_users')
          .select('*')
          .eq('email', email.toLowerCase())
          .maybeSingle();

        if (existingUser) {
          return new Response(
            JSON.stringify({ success: false, message: 'Email já cadastrado. Faça login.' }),
            { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
          );
        }

        // Hash password for new user
        const hashedPassword = await hashPassword(password);

        // Create new user with hashed password
        const { data: newUser, error: createError } = await supabase
          .from('promo33_users')
          .insert({
            email: email.toLowerCase(),
            password: hashedPassword,
            name,
            phone,
            subscription_status: 'pending'
          })
          .select()
          .single();

        if (createError) {
          console.error('[promo33-auth] Create error:', createError);
          throw createError;
        }

        // Remove password from response
        const { password: _, ...userWithoutPassword } = newUser;

        return new Response(
          JSON.stringify({ success: true, user: await withSession(userWithoutPassword) }),
          { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        );
      }

      case 'login': {
        // Fetch user by email only
        const { data: user, error: loginError } = await supabase
          .from('promo33_users')
          .select('*')
          .eq('email', email.toLowerCase())
          .maybeSingle();

        if (loginError || !user) {
          return new Response(
            JSON.stringify({ success: false, message: 'Email ou senha incorretos' }),
            { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
          );
        }

        // Check password with bcrypt support
        const passwordValid = await checkPassword(supabase, user.id, password, user.password);

        if (!passwordValid) {
          return new Response(
            JSON.stringify({ success: false, message: 'Email ou senha incorretos' }),
            { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
          );
        }

        // Check if subscription expired
        if (user.subscription_status === 'active' && user.subscription_end) {
          const endDate = new Date(user.subscription_end);
          if (endDate < new Date()) {
            await supabase
              .from('promo33_users')
              .update({ subscription_status: 'expired' })
              .eq('id', user.id);
            user.subscription_status = 'expired';
          }
        }

        // Remove password from response
        const { password: _, ...userWithoutPassword } = user;

        return new Response(
          JSON.stringify({ success: true, user: await withSession(userWithoutPassword) }),
          { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        );
      }

      case 'get_user': {
        const { data: user } = await supabase
          .from('promo33_users')
          .select('*')
          .eq('email', email.toLowerCase())
          .maybeSingle();

        if (!user) {
          return new Response(
            JSON.stringify({ success: false, message: 'Usuário não encontrado' }),
            { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
          );
        }

        // Check if subscription expired
        if (user.subscription_status === 'active' && user.subscription_end) {
          const endDate = new Date(user.subscription_end);
          if (endDate < new Date()) {
            await supabase
              .from('promo33_users')
              .update({ subscription_status: 'expired' })
              .eq('id', user.id);
            user.subscription_status = 'expired';
          }
        }

        // Pagou e fechou a página antes de voltar: confirma o pedido recente aqui.
        if (user.subscription_status !== 'active') {
          const paidUser = await activatePaidPromo33(supabase, String(email).toLowerCase(), {});
          if (paidUser) Object.assign(user, paidUser);
        }

        // Remove password from response
        const { password: _, ...userWithoutPassword } = user;

        return new Response(
          JSON.stringify({ success: true, user: await withSession(userWithoutPassword) }),
          { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        );
      }

      case 'create_checkout': {
        const paymentLink = await createPromo33Checkout(supabase, String(email).toLowerCase());
        return new Response(
          JSON.stringify(paymentLink
            ? { success: true, payment_link: paymentLink }
            : { success: false, message: 'Não foi possível gerar o pagamento. Tente novamente.' }),
          { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        );
      }

      case 'activate_subscription': {
        // Só libera com o pagamento confirmado pela própria InfiniPay.
        const user = await activatePaidPromo33(supabase, String(email).toLowerCase(), { order_nsu, transaction_nsu, slug });
        if (!user) {
          return new Response(
            JSON.stringify({ success: false, payment_pending: true, message: 'Pagamento ainda não confirmado. Aguarde alguns segundos e tente de novo.' }),
            { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
          );
        }

        // Remove password from response
        const { password: _, ...userWithoutPassword } = user;

        return new Response(
          JSON.stringify({ success: true, user: await withSession(userWithoutPassword) }),
          { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        );
      }

      case 'update_instagram': {
        const { data: user, error: updateError } = await supabase
          .from('promo33_users')
          .update({
            instagram_username,
            instagram_data
          })
          .eq('email', email.toLowerCase())
          .select()
          .single();

        if (updateError) {
          console.error('[promo33-auth] Instagram update error:', updateError);
          throw updateError;
        }

        // Remove password from response
        const { password: _, ...userWithoutPassword } = user;

        return new Response(
          JSON.stringify({ success: true, user: await withSession(userWithoutPassword) }),
          { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        );
      }

      default:
        return new Response(
          JSON.stringify({ success: false, message: 'Ação não reconhecida' }),
          { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        );
    }
  } catch (error: any) {
    console.error('[promo33-auth] Error:', error);
    return new Response(
      JSON.stringify({ success: false, message: error.message }),
      { headers: { ...corsHeaders, 'Content-Type': 'application/json' }, status: 500 }
    );
  }
});
