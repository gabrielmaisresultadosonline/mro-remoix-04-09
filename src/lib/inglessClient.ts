import { backend } from '@/integrations/backend/client';
import { getAdminSessionToken } from '@/lib/adminConfig';
export interface InglessSettings { hero_video_url?: string | null; hero_hls_url?: string | null; content_video_url?: string | null; content_hls_url?: string | null }
export async function inglessCall(body: Record<string,unknown>, admin = false) {
  const token = admin ? getAdminSessionToken() : null;
  const { data, error } = await backend.functions.invoke('ingless-api', { body, headers: token ? { 'x-admin-token':token } : undefined });
  if (error) {
    let message = 'Unable to connect. Please try again.';
    try { const detail = await error.context?.json(); message = detail?.error || message; } catch { /* network error */ }
    throw new Error(message);
  }
  if (!data?.success) throw new Error(data?.error || 'Request failed');
  return data;
}
export async function inglessLogin(email: string, password: string) {
  const { data,error } = await backend.functions.invoke('lovablack-api', { body:{ action:'admin_login',email:email.trim(),password } });
  if (error || !data?.success || !data.token) throw new Error('Invalid credentials or login service unavailable.');
  localStorage.setItem('mro_admin_session',JSON.stringify({ email:email.trim().toLowerCase(),token:data.token,expiresAt:data.expires_at,loginAt:new Date().toISOString() }));
}
