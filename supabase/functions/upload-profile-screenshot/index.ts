import { canActForClient, clientSessionDenied } from "../_shared/client-session.ts";
import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type, x-client-token, x-admin-token',
};

serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const { action, username, squarecloud_username, image_base64, content_type, screenshot_url } = await req.json();

    if (!username || !squarecloud_username) {
      return Response.json(
        { success: false, error: 'Dados obrigatórios faltando' },
        { status: 400, headers: corsHeaders }
      );
    }

    const normalizedUsername = String(username).toLowerCase().replace('@', '').trim();
    const normalizedSquarecloudUsername = String(squarecloud_username).toLowerCase().trim();

    // Os dois nomes viram parte do caminho do arquivo: nada de barras ou "..".
    const validSegment = (value: string) =>
      value.length > 0 && value.length <= 100 && !/[\/\\\x00-\x1f]/.test(value) && !value.includes('..');
    if (!validSegment(normalizedUsername) || !validSegment(normalizedSquarecloudUsername)) {
      return Response.json(
        { success: false, error: 'Usuário inválido' },
        { status: 400, headers: corsHeaders }
      );
    }

    if (!(await canActForClient(req, null, 'mro', normalizedSquarecloudUsername))) {
      return clientSessionDenied(corsHeaders, 401);
    }

    console.log(`📸 Uploading profile screenshot for @${normalizedUsername} (user: ${normalizedSquarecloudUsername})`);

    const supabaseUrl = Deno.env.get('SUPABASE_URL');
    const supabaseServiceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
    if (!supabaseUrl || !supabaseServiceKey) {
      throw new Error('Configuração de armazenamento indisponível');
    }
    const supabase = createClient(supabaseUrl, supabaseServiceKey);

    const persistScreenshotUrl = async (url: string | null): Promise<void> => {
      const now = new Date().toISOString();
      const { data: updatedRows, error: updateError } = await supabase
        .from('squarecloud_user_profiles')
        .update({ profile_screenshot_url: url, updated_at: now })
        .eq('squarecloud_username', normalizedSquarecloudUsername)
        .eq('instagram_username', normalizedUsername)
        .select('id');

      if (updateError) throw updateError;
      if (updatedRows && updatedRows.length > 0) return;

      const { error: insertError } = await supabase
        .from('squarecloud_user_profiles')
        .upsert({
          squarecloud_username: normalizedSquarecloudUsername,
          instagram_username: normalizedUsername,
          profile_data: {},
          profile_screenshot_url: url,
          synced_at: now,
          updated_at: now,
        }, { onConflict: 'squarecloud_username,instagram_username' });

      if (insertError) throw insertError;
    };

    if (action === 'set' || action === 'clear') {
      const nextUrl = action === 'set' ? String(screenshot_url || '') || null : null;

      try {
        await persistScreenshotUrl(nextUrl);
      } catch (updateError) {
        console.error('❌ Screenshot restore/clear error:', updateError);
        return Response.json(
          { success: false, error: updateError instanceof Error ? updateError.message : 'Erro ao persistir print' },
          { status: 500, headers: corsHeaders }
        );
      }

      return Response.json(
        { success: true, url: nextUrl, message: action === 'set' ? 'Screenshot restaurado' : 'Screenshot removido' },
        { headers: corsHeaders }
      );
    }

    if (!image_base64) {
      return Response.json(
        { success: false, error: 'Imagem obrigatória para upload' },
        { status: 400, headers: corsHeaders }
      );
    }

    const imageType = String(content_type || 'image/jpeg').toLowerCase().split(';')[0].trim();
    if (!['image/jpeg', 'image/jpg', 'image/png', 'image/webp', 'image/heic', 'image/heif'].includes(imageType) || String(image_base64).length > 14 * 1024 * 1024) {
      return Response.json(
        { success: false, error: 'Envie uma imagem (JPG, PNG, WEBP ou HEIC) de até 10 MB' },
        { status: 400, headers: corsHeaders }
      );
    }

    // Convert base64 to Uint8Array
    const binaryString = atob(image_base64);
    const bytes = new Uint8Array(binaryString.length);
    for (let i = 0; i < binaryString.length; i++) {
      bytes[i] = binaryString.charCodeAt(i);
    }

    // Determine file extension
    const extension = content_type?.includes('png') ? 'png' : 
                     content_type?.includes('webp') ? 'webp' : 'jpg';

    // Create unique filename
    const timestamp = Date.now();
    const filePath = `screenshots/${normalizedSquarecloudUsername}/${normalizedUsername}_${timestamp}.${extension}`;

    // Upload to storage bucket (profile-cache)
    const { data: uploadData, error: uploadError } = await supabase.storage
      .from('profile-cache')
      .upload(filePath, bytes, {
        contentType: imageType === 'image/jpg' ? 'image/jpeg' : imageType,
        upsert: true
      });

    if (uploadError) {
      console.error('❌ Upload error:', uploadError);
      throw uploadError;
    }

    // Get public URL
    const { data: publicUrlData } = supabase.storage
      .from('profile-cache')
      .getPublicUrl(filePath);

    const screenshotUrl = publicUrlData.publicUrl;
    console.log(`✅ Screenshot uploaded: ${screenshotUrl}`);

    // Update the profile record with screenshot URL
    await persistScreenshotUrl(screenshotUrl);

    return Response.json({
      success: true,
      url: screenshotUrl,
      message: 'Screenshot enviado com sucesso'
    }, { headers: corsHeaders });

  } catch (error) {
    console.error('❌ Error uploading screenshot:', error);
    const errorMessage = error instanceof Error ? error.message : 'Erro ao enviar screenshot';
    return Response.json(
      { success: false, error: errorMessage },
      { status: 500, headers: corsHeaders }
    );
  }
});
