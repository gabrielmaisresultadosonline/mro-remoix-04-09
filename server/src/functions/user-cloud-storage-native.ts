import type { Request, Response } from "express";
import { hasValidAdminSession } from "../admin-session.js";
import { CLIENT_SESSION_EXPIRED, canActForClient, issueClientSession } from "../client-session.js";
import { adminQuery } from "../db.js";
import { RestError } from "../rest/identifiers.js";
import {
  applyBaselineToSession,
  loadBaselines,
  ownedInstagrams,
  printBaselineCandidate,
  recordProfileReading,
} from "./ig-profile-baseline.js";

interface UserSessionRow {
  id: string;
  squarecloud_username: string;
  email: string | null;
  updated_at: string;
  days_remaining: number | null;
  profile_sessions: unknown;
  archived_profiles: unknown;
  lifetime_creative_used_at: string | null;
}

interface NativeRequestBody {
  action?: unknown;
  username?: unknown;
  email?: unknown;
  daysRemaining?: unknown;
  profileSessions?: unknown;
  archivedProfiles?: unknown;
  lifetimeCreativeUsedAt?: unknown;
  activate?: unknown;
}

function parseBody(req: Request): NativeRequestBody {
  if (Buffer.isBuffer(req.body)) {
    try {
      return JSON.parse(req.body.toString("utf8")) as NativeRequestBody;
    } catch {
      throw new RestError(400, "Corpo JSON inválido.");
    }
  }
  return (req.body ?? {}) as NativeRequestBody;
}

function sessionsFrom(value: unknown): Array<Record<string, unknown>> {
  if (Array.isArray(value)) {
    return value.filter(
      (item): item is Record<string, unknown> => typeof item === "object" && item !== null,
    );
  }
  if (typeof value === "string") {
    try {
      return sessionsFrom(JSON.parse(value));
    } catch {
      return [];
    }
  }
  return [];
}

function textFrom(value: unknown): string | null {
  return typeof value === "string" && value.trim() ? value.trim() : null;
}

function instagramUsernameFrom(session: Record<string, unknown>): string {
  const profile = session.profile;
  if (typeof profile !== "object" || profile === null) return "";
  const username = (profile as Record<string, unknown>).username;
  return typeof username === "string" ? username.trim().toLowerCase().replace(/^@/, "") : "";
}

function hydrateScreenshots(
  sessions: Array<Record<string, unknown>>,
  screenshots: Map<string, string>,
): Array<Record<string, unknown>> {
  return sessions.map((session) => {
    const screenshotUrl = screenshots.get(instagramUsernameFrom(session));
    if (!screenshotUrl) return session;
    const history = Array.isArray(session.screenshotHistory)
      ? session.screenshotHistory.filter((item): item is Record<string, unknown> => typeof item === "object" && item !== null)
      : [];
    return {
      ...session,
      screenshotUrl,
      screenshotHistory: history.some((item) => item.url === screenshotUrl)
        ? history
        : [...history, { url: screenshotUrl, uploadedAt: new Date().toISOString() }],
    };
  });
}

/**
 * Sincroniza a referência inicial central (ig_profile_baselines) com os perfis
 * do painel: o print analisado só cria a referência se ainda não existir, e o
 * initialSnapshot salvo sempre passa a ser a referência central. Com
 * `withCurrent`, a última leitura da extensão MRO preenche os números atuais.
 */
async function withBaselines(
  username: string,
  active: Array<Record<string, unknown>>,
  archived: Array<Record<string, unknown>>,
  withCurrent: boolean,
): Promise<[Array<Record<string, unknown>>, Array<Record<string, unknown>>]> {
  try {
    const all = [...active, ...archived];
    const owned = await ownedInstagrams(username, all.map(instagramUsernameFrom));
    if (owned.size === 0) return [active, archived];
    let baselines = await loadBaselines([...owned]);
    let created = 0;
    for (const session of all) {
      const ig = instagramUsernameFrom(session);
      if (!owned.has(ig) || baselines.get(ig)?.initial_followers != null) continue;
      const candidate = printBaselineCandidate(session);
      if (!candidate) continue;
      await recordProfileReading(ig, candidate, null, "print");
      created += 1;
    }
    if (created) baselines = await loadBaselines([...owned]);
    const apply = (session: Record<string, unknown>) => {
      const ig = instagramUsernameFrom(session);
      return owned.has(ig) ? applyBaselineToSession(session, baselines.get(ig), withCurrent) : session;
    };
    if (created || baselines.size) {
      console.log(`[USER-CLOUD-STORAGE-NATIVE] baselines user=${username} perfis=${baselines.size} novos_por_print=${created}`);
    }
    return [active.map(apply), archived.map(apply)];
  } catch (err) {
    console.warn(`[USER-CLOUD-STORAGE-NATIVE] baseline sync failed user=${username}`, err);
    return [active, archived];
  }
}

/** Ações sobre os dados de uma conta: exigem o login dela. */
const OWNER_ACTIONS = new Set(["load", "save", "get_email"]);

/**
 * Executa localmente todas as ações de sessão. Além de remover o cold start do
 * runner Deno, a leitura une o print administrativo à sessão entregue ao painel.
 */
export async function handleNativeUserCloudStorage(
  req: Request,
  res: Response,
): Promise<boolean> {
  if (req.method !== "POST") return false;

  const body = parseBody(req);
  const action = typeof body.action === "string" ? body.action : "";
  const supportedActions = new Set(["load", "save", "get_email", "get_creatives_pro_users", "set_creatives_pro"]);
  if (!supportedActions.has(action)) {
    return false;
  }

  if ((action === "get_creatives_pro_users" || action === "set_creatives_pro") && !hasValidAdminSession(req)) {
    res.status(401).json({ success: false, error: "Sessão administrativa inválida ou expirada" });
    return true;
  }

  if (action === "get_creatives_pro_users") {
    const rows = await adminQuery<UserSessionRow>(
      `SELECT id, squarecloud_username, updated_at, days_remaining, profile_sessions
         FROM user_sessions
        ORDER BY updated_at DESC`,
    );
    const users = rows
      .filter((row) => sessionsFrom(row.profile_sessions).some((session) => session.creativesUnlocked === true))
      .map((row) => ({
        squarecloud_username: row.squarecloud_username,
        activated_at: row.updated_at,
        days_remaining: row.days_remaining,
      }));
    res.json({ success: true, users });
    return true;
  }

  const username = typeof body.username === "string" ? body.username.trim().toLowerCase() : "";
  if (!username || username.length > 255) {
    throw new RestError(400, "Username inválido.");
  }
  if (OWNER_ACTIONS.has(action) && !canActForClient(req, "mro", username)) {
    res.status(401).json(CLIENT_SESSION_EXPIRED);
    return true;
  }

  const existing = await adminQuery<UserSessionRow>(
    `SELECT id, squarecloud_username, email, updated_at, days_remaining,
            profile_sessions, archived_profiles, lifetime_creative_used_at
       FROM public.user_sessions
      WHERE lower(squarecloud_username) = $1
      ORDER BY updated_at DESC
      LIMIT 1`,
    [username],
  );
  const current = existing[0];

  if (action === "get_email") {
    res.json({ success: true, email: current?.email ?? null, isLocked: Boolean(current?.email) });
    return true;
  }

  if (action === "load") {
    if (!current) {
      res.json({ success: true, exists: false, data: null });
      return true;
    }
    const providedEmail = textFrom(body.email)?.toLowerCase();
    if (current.email && providedEmail && current.email.toLowerCase() !== providedEmail) {
      throw new RestError(403, "Unauthorized: email mismatch");
    }
    const screenshotRows = await adminQuery<{ instagram_username: string; profile_screenshot_url: string }>(
      `SELECT instagram_username, profile_screenshot_url
         FROM public.squarecloud_user_profiles
        WHERE lower(squarecloud_username) = $1
          AND profile_screenshot_url IS NOT NULL
          AND btrim(profile_screenshot_url) <> ''`,
      [username],
    );
    const screenshots = new Map(
      screenshotRows.map((row) => [row.instagram_username.trim().toLowerCase().replace(/^@/, ""), row.profile_screenshot_url]),
    );
    // Fallback (mesma lógica do /admin): print salvo sob outro registro de dono,
    // mas o Instagram pertence a este usuário em mro_tool_accounts.
    const sessionIgs = [...sessionsFrom(current.profile_sessions), ...sessionsFrom(current.archived_profiles)]
      .map(instagramUsernameFrom)
      .filter((ig) => ig && !screenshots.has(ig));
    if (sessionIgs.length > 0) {
      try {
        const fallbackRows = await adminQuery<{ instagram_username: string; profile_screenshot_url: string }>(
          `SELECT DISTINCT ON (lower(regexp_replace(btrim(p.instagram_username), '^@', '')))
                  p.instagram_username, p.profile_screenshot_url
             FROM public.squarecloud_user_profiles p
             JOIN public.mro_tool_accounts a
               ON lower(regexp_replace(btrim(a.instagram_username), '^@', '')) = lower(regexp_replace(btrim(p.instagram_username), '^@', ''))
             JOIN public.mro_tool_users u ON u.id = a.user_id
            WHERE lower(btrim(u.username)) = $1
              AND lower(regexp_replace(btrim(p.instagram_username), '^@', '')) = ANY($2::text[])
              AND p.profile_screenshot_url IS NOT NULL
              AND btrim(p.profile_screenshot_url) <> ''
            ORDER BY lower(regexp_replace(btrim(p.instagram_username), '^@', '')), p.updated_at DESC`,
          [username, sessionIgs],
        );
        fallbackRows.forEach((row) => {
          const key = row.instagram_username.trim().toLowerCase().replace(/^@/, "");
          if (!screenshots.has(key)) screenshots.set(key, row.profile_screenshot_url);
        });
      } catch (err) {
        console.warn(`[USER-CLOUD-STORAGE-NATIVE] screenshot fallback failed user=${username}`, err);
      }
    }
    const [profileSessions, archivedProfiles] = await withBaselines(
      username,
      hydrateScreenshots(sessionsFrom(current.profile_sessions), screenshots),
      hydrateScreenshots(sessionsFrom(current.archived_profiles), screenshots),
      true,
    );
    await adminQuery(`UPDATE public.user_sessions SET last_access = now() WHERE id = $1`, [current.id]);
    console.log(`[USER-CLOUD-STORAGE-NATIVE] load user=${username} profiles=${profileSessions.length} screenshots=${screenshots.size}`);
    res.json({
      success: true,
      exists: true,
      // Quem usa o painel com frequência não precisa logar de novo a cada 30 dias.
      client_token: issueClientSession("mro", username),
      data: {
        email: current.email,
        daysRemaining: current.days_remaining,
        profileSessions,
        archivedProfiles,
        lifetimeCreativeUsedAt: current.lifetime_creative_used_at,
      },
    });
    return true;
  }

  if (action === "save") {
    const incomingProfiles = sessionsFrom(body.profileSessions);
    const incomingArchived = sessionsFrom(body.archivedProfiles);
    const existingProfiles = sessionsFrom(current?.profile_sessions);
    const unlockedById = new Map(
      existingProfiles
        .filter((session) => typeof session.id === "string" && typeof session.creativesUnlocked === "boolean")
        .map((session) => [session.id as string, session.creativesUnlocked as boolean]),
    );
    const finalProfiles = incomingProfiles.map((session) => {
      const id = typeof session.id === "string" ? session.id : "";
      return unlockedById.has(id) ? { ...session, creativesUnlocked: unlockedById.get(id) } : session;
    });
    const rawActiveProfiles = finalProfiles.filter((profile) => profile.isHistorical !== true);
    const archivedByUsername = new Map<string, Record<string, unknown>>();
    [...sessionsFrom(current?.archived_profiles), ...incomingArchived, ...finalProfiles.filter((profile) => profile.isHistorical === true)]
      .forEach((profile) => {
        const key = instagramUsernameFrom(profile);
        if (key) archivedByUsername.set(key, profile);
      });
    rawActiveProfiles.forEach((profile) => archivedByUsername.delete(instagramUsernameFrom(profile)));
    // A referência inicial central nunca é trocada pelo que o navegador enviar.
    const [activeProfiles, archivedToSave] = await withBaselines(
      username, rawActiveProfiles, [...archivedByUsername.values()], false,
    );

    const providedEmail = textFrom(body.email);
    if (current?.email && providedEmail && current.email.toLowerCase() !== providedEmail.toLowerCase()) {
      throw new RestError(403, "Unauthorized: email mismatch");
    }
    const daysRemaining = typeof body.daysRemaining === "number" && Number.isFinite(body.daysRemaining)
      ? Math.trunc(body.daysRemaining)
      : current?.days_remaining ?? 365;
    const lifetimeValue = body.lifetimeCreativeUsedAt === undefined
      ? current?.lifetime_creative_used_at ?? null
      : textFrom(body.lifetimeCreativeUsedAt);

    if (current) {
      await adminQuery(
        `UPDATE public.user_sessions
            SET email = COALESCE(email, $1), days_remaining = $2,
                profile_sessions = $3::jsonb, archived_profiles = $4::jsonb,
                lifetime_creative_used_at = $5, updated_at = now()
          WHERE id = $6`,
        [providedEmail, daysRemaining, JSON.stringify(activeProfiles), JSON.stringify(archivedToSave), lifetimeValue, current.id],
      );
    } else {
      await adminQuery(
        `INSERT INTO public.user_sessions
           (squarecloud_username, email, days_remaining, profile_sessions, archived_profiles, lifetime_creative_used_at)
         VALUES ($1, $2, $3, $4::jsonb, $5::jsonb, $6)`,
        [username, providedEmail, daysRemaining, JSON.stringify(activeProfiles), JSON.stringify(archivedToSave), lifetimeValue],
      );
    }
    console.log(`[USER-CLOUD-STORAGE-NATIVE] save user=${username} profiles=${activeProfiles.length}`);
    res.json({ success: true, data: { email: current?.email ?? providedEmail, daysRemaining } });
    return true;
  }

  const activate = body.activate !== false;

  if (existing.length === 0) {
    await adminQuery(
      `INSERT INTO user_sessions
         (squarecloud_username, profile_sessions, days_remaining)
       VALUES ($1, $2::jsonb, $3)`,
      [
        username,
        JSON.stringify([{ creativesUnlocked: activate, creativesRemaining: 6, activatedAt: new Date().toISOString() }]),
        9999,
      ],
    );
  } else {
    const current = existing[0];
    const sessions = sessionsFrom(current.profile_sessions);
    const updatedSessions = (sessions.length > 0 ? sessions : [{}]).map((session) => ({
      ...session,
      creativesUnlocked: activate,
      creativesRemaining: activate ? 6 : session.creativesRemaining,
      ...(sessions.length === 0 ? { activatedAt: new Date().toISOString() } : {}),
    }));
    await adminQuery(
      `UPDATE user_sessions
          SET profile_sessions = $1::jsonb,
              lifetime_creative_used_at = CASE WHEN $2 THEN NULL ELSE lifetime_creative_used_at END,
              updated_at = now()
        WHERE id = $3`,
      [JSON.stringify(updatedSessions), activate, current.id],
    );
  }

  res.json({ success: true, activated: activate });
  return true;
}