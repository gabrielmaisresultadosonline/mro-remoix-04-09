import type { Request, Response } from "express";
import { adminQuery } from "../db.js";
import {
  clip,
  extractIp,
  formatRegionLabel,
  isAuthorizedAdmin,
  parseBody,
  resolveGeo,
} from "./ferramentass-visitors-native.js";
import { matchLeadOrder } from "../siteoficial/rules.js";
import {
  isValidRenda2027GroupLink,
  ordersAfterRegistration,
  parseRenda2027Registration,
  renda2027GroupLinkFor,
} from "../renda2027/rules.js";

interface LeadRow {
  id: string;
  nome: string;
  email: string;
  whatsapp: string;
  tem_computador: boolean;
  group_released: boolean;
  ip: string | null;
  country: string | null;
  region: string | null;
  city: string | null;
  created_at: string;
}

interface OrderRow {
  email: string | null;
  username: string | null;
  phone: string | null;
  status: string | null;
  plan_type: string | null;
  amount: string | number | null;
  created_at: string;
}

let tablesReady = false;
async function ensureTables(): Promise<void> {
  if (tablesReady) return;
  await adminQuery(`
    CREATE TABLE IF NOT EXISTS public.renda2027_settings (
      id integer PRIMARY KEY DEFAULT 1,
      group_link text NOT NULL DEFAULT '',
      updated_at timestamptz NOT NULL DEFAULT now(),
      CONSTRAINT renda2027_settings_single CHECK (id = 1)
    );
  `);
  await adminQuery("INSERT INTO public.renda2027_settings (id) VALUES (1) ON CONFLICT (id) DO NOTHING");
  await adminQuery(`
    CREATE TABLE IF NOT EXISTS public.renda2027_leads (
      id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
      nome text NOT NULL,
      email text NOT NULL,
      whatsapp text NOT NULL UNIQUE,
      tem_computador boolean NOT NULL DEFAULT false,
      group_released boolean NOT NULL DEFAULT false,
      ip text,
      country text,
      region text,
      city text,
      user_agent text,
      created_at timestamptz NOT NULL DEFAULT now(),
      updated_at timestamptz NOT NULL DEFAULT now()
    );
  `);
  await adminQuery(`
    CREATE TABLE IF NOT EXISTS public.renda2027_visits (
      id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
      visitor_id text NOT NULL DEFAULT '',
      ip text,
      user_agent text,
      created_at timestamptz NOT NULL DEFAULT now()
    );
  `);
  tablesReady = true;
}

async function getGroupLink(): Promise<string> {
  const rows = await adminQuery<{ group_link: string }>("SELECT group_link FROM public.renda2027_settings WHERE id = 1");
  return rows[0]?.group_link ?? "";
}

async function loadOrders(): Promise<OrderRow[]> {
  try {
    return await adminQuery<OrderRow>(
      `SELECT email, username, phone, status, plan_type, amount, created_at
       FROM public.mro_orders
       ORDER BY created_at DESC
       LIMIT 20000`,
    );
  } catch (error) {
    console.error("[renda2027-native] pedidos indisponíveis:", error instanceof Error ? error.message : error);
    return [];
  }
}

const TODAY_BR = "(date_trunc('day', now() AT TIME ZONE 'America/Sao_Paulo') AT TIME ZONE 'America/Sao_Paulo')";

export async function handleNativeRenda2027(req: Request, res: Response): Promise<boolean> {
  if (req.method !== "POST") return false;
  const body = parseBody(req.body);
  const action = String(body.action ?? "");

  try {
    await ensureTables();

    if (action === "visit") {
      await adminQuery(
        "INSERT INTO public.renda2027_visits (visitor_id, ip, user_agent) VALUES ($1, $2, $3)",
        [clip(body.visitor_id, 80) ?? "", extractIp(req), clip(req.header("user-agent"), 300)],
      );
      res.json({ success: true });
      return true;
    }

    if (action === "register") {
      const registration = parseRenda2027Registration({
        nome: body.nome,
        email: body.email,
        whatsapp: body.whatsapp,
        tem_computador: body.tem_computador,
      });
      if (!registration) {
        res.status(400).json({ success: false, error: "Revise os dados informados." });
        return true;
      }
      const configuredLink = await getGroupLink();
      const groupLink = renda2027GroupLinkFor(registration, configuredLink);
      const ip = extractIp(req);
      const geo = await resolveGeo(req, ip);
      const saved = await adminQuery<{ tem_computador: boolean; group_released: boolean }>(
        `INSERT INTO public.renda2027_leads AS l
          (nome, email, whatsapp, tem_computador, group_released, ip, country, region, city, user_agent)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
         ON CONFLICT (whatsapp) DO UPDATE SET
           updated_at = now()
         RETURNING tem_computador, group_released`,
        [
          registration.nome,
          registration.email,
          registration.whatsapp,
          registration.tem_computador,
          groupLink.length > 0,
          ip,
          geo.country,
          geo.region,
          geo.city,
          clip(req.header("user-agent"), 300),
        ],
      );
      if (!saved[0]) throw new Error("Cadastro não retornado pelo PostgreSQL");
      res.json({
        success: true,
        tem_computador: saved[0].tem_computador,
        group_link: renda2027GroupLinkFor(saved[0], configuredLink),
      });
      return true;
    }

    if (!isAuthorizedAdmin(req, body)) {
      res.status(401).json({ success: false, error: "Não autorizado" });
      return true;
    }

    if (action === "admin_stats") {
      const [groupLink, visitTotals, leads, orders] = await Promise.all([
        getGroupLink(),
        adminQuery<{ visits: string; people: string; today: string }>(
          `SELECT count(*) AS visits,
                  count(DISTINCT coalesce(nullif(ip, ''), visitor_id)) AS people,
                  count(*) FILTER (WHERE created_at >= ${TODAY_BR}) AS today
           FROM public.renda2027_visits`,
        ),
        adminQuery<LeadRow>(
          `SELECT id, nome, email, whatsapp, tem_computador, group_released, ip, country, region, city, created_at
           FROM public.renda2027_leads
           ORDER BY created_at DESC
           LIMIT 5000`,
        ),
        loadOrders(),
      ]);

      const leadList = leads.map((lead) => {
        const match = matchLeadOrder(
          { whatsapp: lead.whatsapp, checkoutEmails: [lead.email] },
          ordersAfterRegistration(lead.created_at, orders),
        );
        return {
          id: lead.id,
          nome: lead.nome,
          email: lead.email,
          whatsapp: lead.whatsapp,
          tem_computador: lead.tem_computador,
          group_released: lead.group_released,
          ip: lead.ip,
          regionLabel: formatRegionLabel(lead.region, lead.city, lead.country),
          created_at: lead.created_at,
          status: match.status,
          order: match.order
            ? {
                username: match.order.username,
                email: match.order.email,
                plan_type: match.order.plan_type,
                amount: Number(match.order.amount ?? 0),
                created_at: match.order.created_at,
              }
            : null,
        };
      });

      const brNow = new Date(new Date().toLocaleString("en-US", { timeZone: "America/Sao_Paulo" }));
      const sinceMidnightMs = brNow.getHours() * 3600000 + brNow.getMinutes() * 60000 + brNow.getSeconds() * 1000;
      const todayStartMs = Date.now() - sinceMidnightMs;

      res.json({
        success: true,
        group_link: groupLink,
        totals: {
          visits: Number(visitTotals[0]?.visits ?? 0),
          visitors: Number(visitTotals[0]?.people ?? 0),
          visitsToday: Number(visitTotals[0]?.today ?? 0),
          leads: leadList.length,
          leadsToday: leadList.filter((l) => new Date(l.created_at).getTime() >= todayStartMs).length,
          withComputer: leadList.filter((l) => l.tem_computador).length,
          withoutComputer: leadList.filter((l) => !l.tem_computador).length,
          groupReleased: leadList.filter((l) => l.group_released).length,
          purchased: leadList.filter((l) => l.status === "purchased").length,
          checkout: leadList.filter((l) => l.status === "checkout").length,
        },
        leads: leadList,
      });
      return true;
    }

    if (action === "save_settings") {
      const link = typeof body.group_link === "string" ? body.group_link.trim() : null;
      if (link === null || !isValidRenda2027GroupLink(link)) {
        res.status(400).json({ success: false, error: "Informe um link do WhatsApp válido (https://chat.whatsapp.com/...)." });
        return true;
      }
      await adminQuery("UPDATE public.renda2027_settings SET group_link = $1, updated_at = now() WHERE id = 1", [link]);
      res.json({ success: true, group_link: link });
      return true;
    }

    if (action === "delete_lead") {
      const id = String(body.id ?? "");
      if (!/^[0-9a-f-]{36}$/i.test(id)) {
        res.status(400).json({ success: false, error: "Cadastro inválido" });
        return true;
      }
      await adminQuery("DELETE FROM public.renda2027_leads WHERE id = $1", [id]);
      res.json({ success: true });
      return true;
    }

    res.status(400).json({ success: false, error: "Ação inválida" });
    return true;
  } catch (error) {
    console.error("[renda2027-native]", error instanceof Error ? error.message : error);
    res.status(500).json({ success: false, error: "Erro interno" });
    return true;
  }
}
