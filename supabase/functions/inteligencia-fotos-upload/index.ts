import { canActForClient, clientSessionDenied } from "../_shared/client-session.ts";
import { adminDenied, isPanelAdminRequest } from "../_shared/require-admin.ts";
import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-client-token, x-admin-token",
};

serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    const supabaseServiceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const supabase = createClient(supabaseUrl, supabaseServiceKey);

    const formData = await req.formData();
    const file = formData.get("file") as File;
    const userId = formData.get("userId") as string;
    const type = formData.get("type") as string || "user";

    if (!file) {
      return new Response(
        JSON.stringify({ success: false, error: "Nenhum arquivo enviado" }),
        { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    // Cliente só envia na própria pasta; modelos e pastas do painel exigem o painel.
    const isPanel = await isPanelAdminRequest(req, "inteligencia-fotos-manage");
    if (!isPanel && type !== "user") return adminDenied(corsHeaders);
    if (!isPanel && !(await canActForClient(req, null, "fotos", userId))) {
      return clientSessionDenied(corsHeaders, 401);
    }

    const allowedImages = ["image/jpeg", "image/png", "image/webp", "image/heic", "image/heif"];
    if (!allowedImages.includes(file.type) || file.size > 15 * 1024 * 1024) {
      return new Response(
        JSON.stringify({ success: false, error: "Envie uma imagem (JPG, PNG, WEBP ou HEIC) de até 15 MB" }),
        { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }
    // Pasta e dono viram parte do caminho: só valores previstos e sem barras.
    const safeType = ["user", "template", "admin"].includes(type) ? type : "user";
    const safeOwner = String(userId || 'admin').replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 64) || 'admin';

    const fileBuffer = await file.arrayBuffer();
    const fileName = `${safeType}/${safeOwner}/${Date.now()}-${file.name.replace(/[^a-zA-Z0-9.-]/g, '_')}`;

    const { data, error } = await supabase.storage
      .from("inteligencia-fotos")
      .upload(fileName, fileBuffer, {
        contentType: file.type,
        upsert: false,
      });

    if (error) {
      console.error("Upload error:", error);
      return new Response(
        JSON.stringify({ success: false, error: "Erro ao fazer upload" }),
        { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    const { data: urlData } = supabase.storage
      .from("inteligencia-fotos")
      .getPublicUrl(data.path);

    return new Response(
      JSON.stringify({ success: true, url: urlData.publicUrl, path: data.path }),
      { headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  } catch (error) {
    console.error("Upload error:", error);
    return new Response(
      JSON.stringify({ success: false, error: "Erro interno" }),
      { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  }
});
