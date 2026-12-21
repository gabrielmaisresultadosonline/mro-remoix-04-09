import type { Request, Response } from "express";
import { adminQuery } from "../db.js";
import { hasValidAdminSession } from "../admin-session.js";
import {
  EXTRA_RENDZ_DEFAULT_EVENT_DATE,
  isValidExtraRendzEventDate,
  isValidExtraRendzGroupLink,
  isValidExtraRendzPixelId,
  parseExtraRendzRegistration,
} from "../extrarendz/rules.js";

interface SettingsRow {
  event_date: string;
  group_link: string;
  pixel_id: string;
  pixel_enabled: boolean;
}

interface LeadTotals {
  leads: number;
  leads_today: number;
  with_computer: number;
  group_released: number;
}

interface VisitTotals {
  visits: number;
  unique_visitors: number;
  visits_today: number;
}

function parseBody(body: unknown): Record<string, unknown> {
  try {
    if (Buffer.isBuffer(body)) return JSON.parse(body.toString("utf8")) as Record<string, unknown>;
    if (typeof body === "string") return JSON.parse(body) as Record<string, unknown>;
    if (body && typeof body === "object") return body as Record<string, unknown>;
  } catch {
    // O chamador responde com dados inválidos.
  }
  return {};
}

function requestIp(req: Request): string | null {
  const value = req.header("cf-connecting-ip") || req.header("x-real-ip") || req.header("x-forwarded-for")?.split(",")[0] || req.ip || "";
  return value.replace(/^::ffff:/, "").trim().slice(0, 64) || null;
}

async function getSettings(): Promise<SettingsRow> {
  const rows = await adminQuery<SettingsRow>("SELECT event_date::text, group_link, pixel_id, pixel_enabled FROM public.extrarendz_settings WHERE id = 1");
  return rows[0] || { event_date: EXTRA_RENDZ_DEFAULT_EVENT_DATE, group_link: "", pixel_id: "569414052132145", pixel_enabled: true };
}

export async function handleNativeExtraRendz(req: Request, res: Response): Promise<boolean> {
  if (req.method !== "POST") return false;
  const body = parseBody(req.body);
  const action = typeof body.action === "string" ? body.action : "";

  try {
    if (action === "public_settings") {
      const settings = await getSettings();
      res.json({
        success: true,
        event_date: settings.event_date,
        pixel_id: settings.pixel_id,
        pixel_enabled: settings.pixel_enabled === true,
      });
      return true;
    }

    // Link do grupo para o botão público "Participar do Grupo" da página de vendas MRO.
    if (action === "group_link") {
      const settings = await getSettings();
      res.json({ success: true, group_link: settings.group_link || "" });
      return true;
    }

    if (action === "visit") {
      const visitorId = typeof body.visitor_id === "string" ? body.visitor_id.trim() : "";
      if (!/^[a-zA-Z0-9-]{8,100}$/.test(visitorId)) {
        res.status(400).json({ success: false, error: "Visitante inválido" });
        return true;
      }
      await adminQuery(
        "INSERT INTO public.extrarendz_visits (visitor_id, ip, user_agent) VALUES ($1, $2, $3)",
        [visitorId, requestIp(req), (req.header("user-agent") || "").slice(0, 300) || null],
      );
      res.json({ success: true });
      return true;
    }

    if (action === "register") {
      const registration = parseExtraRendzRegistration({
        nome: body.nome,
        email: body.email,
        whatsapp: body.whatsapp,
        tem_computador: body.tem_computador,
      });
      if (!registration) {
        res.status(400).json({ success: false, error: "Revise os dados informados" });
        return true;
      }
      const settings = await getSettings();
      const groupReleased = registration.tem_computador && settings.group_link.length > 0;
      await adminQuery(
        `INSERT INTO public.extrarendz_leads
          (nome, email, whatsapp, tem_computador, group_released)
         VALUES ($1, $2, $3, $4, $5)`,
        [registration.nome, registration.email, registration.whatsapp, registration.tem_computador, groupReleased],
      );
      res.json({ success: true, group_link: groupReleased ? settings.group_link : "" });
      return true;
    }

    if (!hasValidAdminSession(req)) {
      res.status(401).json({ success: false, error: "Unauthorized" });
      return true;
    }

    if (action === "stats") {
      const [settings, leadTotals, visitTotals, leads, visits] = await Promise.all([
        getSettings(),
        adminQuery<LeadTotals>(`SELECT
          count(*)::int AS leads,
          count(*) FILTER (WHERE (created_at AT TIME ZONE 'America/Sao_Paulo')::date = (now() AT TIME ZONE 'America/Sao_Paulo')::date)::int AS leads_today,
          count(*) FILTER (WHERE tem_computador)::int AS with_computer,
          count(*) FILTER (WHERE group_released)::int AS group_released
          FROM public.extrarendz_leads`),
        adminQuery<VisitTotals>(`SELECT
          count(*)::int AS visits,
          count(DISTINCT visitor_id)::int AS unique_visitors,
          count(*) FILTER (WHERE (created_at AT TIME ZONE 'America/Sao_Paulo')::date = (now() AT TIME ZONE 'America/Sao_Paulo')::date)::int AS visits_today
          FROM public.extrarendz_visits`),
        adminQuery("SELECT id, nome, email, whatsapp, tem_computador, group_released, created_at FROM public.extrarendz_leads ORDER BY created_at DESC LIMIT 5000"),
        adminQuery("SELECT id, visitor_id, ip, user_agent, created_at FROM public.extrarendz_visits ORDER BY created_at DESC LIMIT 500"),
      ]);
      res.json({
        success: true,
        totals: { ...visitTotals[0], ...leadTotals[0] },
        leads,
        visits,
        event_date: settings.event_date,
        group_link: settings.group_link,
        pixel_id: settings.pixel_id,
        pixel_enabled: settings.pixel_enabled === true,
      });
      return true;
    }

    if (action === "save_settings") {
      const current = await getSettings();
      const eventDate = typeof body.event_date === "string" ? body.event_date : "";
      const groupLink = typeof body.group_link === "string" ? body.group_link.trim() : "";
      const pixelId = body.pixel_id === undefined ? current.pixel_id : typeof body.pixel_id === "string" ? body.pixel_id.trim() : "";
      const pixelEnabled = body.pixel_enabled === undefined ? current.pixel_enabled === true : body.pixel_enabled === true;
      if (!isValidExtraRendzEventDate(eventDate)) {
        res.status(400).json({ success: false, error: "Informe uma data válida" });
        return true;
      }
      if (!isValidExtraRendzGroupLink(groupLink)) {
        res.status(400).json({ success: false, error: "Use um link de grupo válido começando com https://" });
        return true;
      }
      if (!isValidExtraRendzPixelId(pixelId) || (pixelEnabled && !pixelId)) {
        res.status(400).json({ success: false, error: "Informe um ID de Pixel válido com 5 a 30 números" });
        return true;
      }
      await adminQuery(
        `INSERT INTO public.extrarendz_settings (id, event_date, group_link, pixel_id, pixel_enabled, updated_at)
         VALUES (1, $1, $2, $3, $4, now())
         ON CONFLICT (id) DO UPDATE SET event_date = EXCLUDED.event_date, group_link = EXCLUDED.group_link,
           pixel_id = EXCLUDED.pixel_id, pixel_enabled = EXCLUDED.pixel_enabled, updated_at = now()`,
        [eventDate, groupLink, pixelId, pixelEnabled],
      );
      res.json({ success: true, event_date: eventDate, group_link: groupLink, pixel_id: pixelId, pixel_enabled: pixelEnabled });
      return true;
    }

    res.status(400).json({ success: false, error: "Ação inválida" });
    return true;
  } catch (error) {
    const message = error instanceof Error ? error.message : "Erro interno";
    console.error(`[extrarendz] action=${action}: ${message}`);
    res.status(500).json({ success: false, error: "Não foi possível concluir agora. Tente novamente." });
    return true;
  }
}
