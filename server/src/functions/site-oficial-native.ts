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
import {
  SITE_OFICIAL_ORDER_SOURCE,
  isPaidOrderStatus,
  isSiteOficialEvent,
  matchLeadOrder,
  normalizeWhatsappNumber,
  parseSiteOficialLead,
} from "../siteoficial/rules.js";

interface LeadRow {
  id: string;
  visitor_id: string;
  has_business: boolean;
  instagram: string;
  whatsapp: string;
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
  customer_name: string | null;
  created_at: string;
}

let tablesReady = false;
async function ensureTables(): Promise<void> {
  if (tablesReady) return;
  await adminQuery(`
    CREATE TABLE IF NOT EXISTS public.site_oficial_events (
      id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
      visitor_id text NOT NULL DEFAULT '',
      event_type text NOT NULL,
      ref_email text,
      ref_phone text,
      ip text,
      country text,
      region text,
      city text,
      user_agent text,
      created_at timestamptz NOT NULL DEFAULT now()
    );
  `);
  await adminQuery(`
    CREATE TABLE IF NOT EXISTS public.site_oficial_leads (
      id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
      visitor_id text NOT NULL DEFAULT '',
      has_business boolean NOT NULL DEFAULT false,
      instagram text NOT NULL,
      whatsapp text NOT NULL UNIQUE,
      ip text,
      country text,
      region text,
      city text,
      user_agent text,
      created_at timestamptz NOT NULL DEFAULT now(),
      updated_at timestamptz NOT NULL DEFAULT now()
    );
  `);
  tablesReady = true;
}

const TODAY_BR = "(date_trunc('day', now() AT TIME ZONE 'America/Sao_Paulo') AT TIME ZONE 'America/Sao_Paulo')";

async function loadPromoOrders(): Promise<OrderRow[]> {
  try {
    return await adminQuery<OrderRow>(
      `SELECT email, username, phone, status, plan_type, amount, to_jsonb(o)->>'customer_name' AS customer_name, created_at
       FROM public.mro_orders o
       WHERE lower(coalesce(to_jsonb(o)->>'source', '')) = $1
       ORDER BY created_at DESC
       LIMIT 5000`,
      [SITE_OFICIAL_ORDER_SOURCE],
    );
  } catch (error) {
    console.error("[site-oficial-native] pedidos indisponíveis:", error instanceof Error ? error.message : error);
    return [];
  }
}

export async function handleNativeSiteOficial(req: Request, res: Response): Promise<boolean> {
  if (req.method !== "POST") return false;
  const body = parseBody(req.body);
  const action = String(body.action ?? "");

  try {
    await ensureTables();

    if (action === "track") {
      if (!isSiteOficialEvent(body.event_type)) {
        res.status(400).json({ success: false, error: "Evento inválido" });
        return true;
      }
      const ip = extractIp(req);
      const geo = await resolveGeo(req, ip);
      const email = clip(body.email, 200)?.toLowerCase() ?? null;
      await adminQuery(
        `INSERT INTO public.site_oficial_events
          (visitor_id, event_type, ref_email, ref_phone, ip, country, region, city, user_agent)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)`,
        [
          clip(body.visitor_id, 80) ?? "",
          body.event_type,
          body.event_type === "checkout_start" ? email : null,
          body.event_type === "checkout_start" ? normalizeWhatsappNumber(String(body.phone ?? "")) : null,
          ip,
          geo.country,
          geo.region,
          geo.city,
          clip(req.header("user-agent"), 300),
        ],
      );
      res.json({ success: true });
      return true;
    }

    if (action === "register") {
      const lead = parseSiteOficialLead({
        has_computer: body.has_computer,
        has_business: body.has_business,
        instagram: body.instagram,
        whatsapp: body.whatsapp,
      });
      if (!lead) {
        res.status(400).json({ success: false, error: "Confira o Instagram e o WhatsApp com DDD." });
        return true;
      }
      const ip = extractIp(req);
      const geo = await resolveGeo(req, ip);
      await adminQuery(
        `INSERT INTO public.site_oficial_leads
          (visitor_id, has_business, instagram, whatsapp, ip, country, region, city, user_agent)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
         ON CONFLICT (whatsapp) DO UPDATE SET
           visitor_id = EXCLUDED.visitor_id,
           has_business = EXCLUDED.has_business,
           instagram = EXCLUDED.instagram,
           updated_at = now()`,
        [
          clip(body.visitor_id, 80) ?? "",
          lead.has_business,
          lead.instagram,
          lead.whatsapp,
          ip,
          geo.country,
          geo.region,
          geo.city,
          clip(req.header("user-agent"), 300),
        ],
      );
      res.json({ success: true });
      return true;
    }

    if (!isAuthorizedAdmin(req, body)) {
      res.status(401).json({ success: false, error: "Não autorizado" });
      return true;
    }

    if (action === "admin_stats") {
      const [eventTotals, regions, leads, leadTotals, orders] = await Promise.all([
        adminQuery<{ event_type: string; total: string; people: string; today: string; last_at: string | null }>(
          `SELECT event_type,
                  count(*) AS total,
                  count(DISTINCT coalesce(nullif(ip, ''), visitor_id)) AS people,
                  count(*) FILTER (WHERE created_at >= ${TODAY_BR}) AS today,
                  max(created_at) AS last_at
           FROM public.site_oficial_events
           GROUP BY event_type`,
        ),
        adminQuery<{ country: string | null; region: string | null; visits: string; people: string; last_at: string }>(
          `SELECT country, region, count(*) AS visits,
                  count(DISTINCT coalesce(nullif(ip, ''), visitor_id)) AS people,
                  max(created_at) AS last_at
           FROM public.site_oficial_events
           WHERE event_type = 'visit'
           GROUP BY country, region
           ORDER BY count(*) DESC
           LIMIT 30`,
        ),
        adminQuery<LeadRow>(
          `SELECT id, visitor_id, has_business, instagram, whatsapp, ip, country, region, city, created_at
           FROM public.site_oficial_leads
           ORDER BY created_at DESC
           LIMIT 2000`,
        ),
        adminQuery<{ total: string; today: string; with_business: string }>(
          `SELECT count(*) AS total,
                  count(*) FILTER (WHERE created_at >= ${TODAY_BR}) AS today,
                  count(*) FILTER (WHERE has_business) AS with_business
           FROM public.site_oficial_leads`,
        ),
        loadPromoOrders(),
      ]);

      const visitorIds = [...new Set(leads.map((l) => l.visitor_id).filter(Boolean))];
      const checkoutRows = visitorIds.length
        ? await adminQuery<{ visitor_id: string; ref_email: string | null }>(
            `SELECT DISTINCT visitor_id, ref_email
             FROM public.site_oficial_events
             WHERE event_type = 'checkout_start' AND ref_email IS NOT NULL AND visitor_id = ANY($1::text[])`,
            [visitorIds],
          )
        : [];
      const emailsByVisitor = new Map<string, string[]>();
      for (const row of checkoutRows) {
        if (!row.ref_email) continue;
        emailsByVisitor.set(row.visitor_id, [...(emailsByVisitor.get(row.visitor_id) ?? []), row.ref_email]);
      }

      const leadList = leads.map((lead) => {
        const match = matchLeadOrder(
          { whatsapp: lead.whatsapp, checkoutEmails: emailsByVisitor.get(lead.visitor_id) ?? [] },
          orders,
        );
        return {
          id: lead.id,
          instagram: lead.instagram,
          whatsapp: lead.whatsapp,
          has_business: lead.has_business,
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

      const byType = new Map(eventTotals.map((row) => [row.event_type, row]));
      const metric = (type: string) => {
        const row = byType.get(type);
        return {
          total: Number(row?.total ?? 0),
          people: Number(row?.people ?? 0),
          today: Number(row?.today ?? 0),
          lastAt: row?.last_at ?? null,
        };
      };
      const todayStart = new Date(new Date().toLocaleString("en-US", { timeZone: "America/Sao_Paulo" }));
      todayStart.setHours(0, 0, 0, 0);
      const brNow = new Date(new Date().toLocaleString("en-US", { timeZone: "America/Sao_Paulo" }));
      const todayStartMs = Date.now() - (brNow.getTime() - todayStart.getTime());
      const paidOrders = orders.filter((o) => isPaidOrderStatus(o.status));
      const isToday = (o: OrderRow) => new Date(o.created_at).getTime() >= todayStartMs;

      res.json({
        success: true,
        totals: {
          visits: metric("visit"),
          valuesClicks: metric("values_click"),
          groupClicks: metric("group_click"),
          noComputer: metric("quiz_no_computer"),
          checkoutOpens: metric("checkout_open"),
          leads: {
            total: Number(leadTotals[0]?.total ?? 0),
            today: Number(leadTotals[0]?.today ?? 0),
            withBusiness: Number(leadTotals[0]?.with_business ?? 0),
            purchased: leadList.filter((l) => l.status === "purchased").length,
          },
          checkouts: { total: orders.length, today: orders.filter(isToday).length },
          purchases: {
            total: paidOrders.length,
            today: paidOrders.filter(isToday).length,
            revenue: paidOrders.reduce((sum, o) => sum + Number(o.amount ?? 0), 0),
          },
        },
        regions: regions.map((r) => ({
          region: formatRegionLabel(r.region, null, r.country),
          visits: Number(r.visits),
          people: Number(r.people),
          lastAccess: r.last_at,
        })),
        leads: leadList,
      });
      return true;
    }

    if (action === "delete_lead") {
      const id = String(body.id ?? "");
      if (!/^[0-9a-f-]{36}$/i.test(id)) {
        res.status(400).json({ success: false, error: "Cadastro inválido" });
        return true;
      }
      await adminQuery("DELETE FROM public.site_oficial_leads WHERE id = $1", [id]);
      res.json({ success: true });
      return true;
    }

    res.status(400).json({ success: false, error: "Ação inválida" });
    return true;
  } catch (error) {
    const message = error instanceof Error ? error.message : "Erro interno";
    console.error("[site-oficial-native]", message);
    res.status(500).json({ success: false, error: "Erro interno" });
    return true;
  }
}
