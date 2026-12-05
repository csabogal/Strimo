import { createClient } from "npm:@supabase/supabase-js@2";

const GROQ_API_KEY = Deno.env.get("GROQ_API_KEY") ?? "";
const SUPABASE_URL = Deno.env.get("SUPABASE_URL") ?? "";
const SUPABASE_SERVICE_ROLE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

interface PendingChargeRow {
  amount: number;
  due_date: string;
  members: { id: string; name: string } | null;
  platforms: { name: string } | null;
}

interface IndividualChargeItem {
  platformName: string;
  amount: number;
}

interface RequestPayload {
  mode?: "group" | "individual";
  member_id?: string;
  member_name?: string;
  charges?: IndividualChargeItem[];
  total_amount?: number;
  due_date?: string;
  payment_url?: string | null;
}

const jsonResponse = (payload: unknown, status = 200) =>
  new Response(JSON.stringify(payload), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });

const formatCurrency = (amount: number): string =>
  new Intl.NumberFormat("es-CO", {
    style: "currency",
    currency: "COP",
    maximumFractionDigits: 0,
  }).format(Math.round(amount));

const formatShortDateEs = (isoDate: string): string => {
  const [y, m, d] = isoDate.slice(0, 10).split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d, 12, 0, 0)).toLocaleDateString("es-CO", {
    timeZone: "America/Bogota",
    day: "2-digit",
    month: "short",
  });
};

const getBogotaIsoDate = (): string =>
  new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Bogota",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());

const callGroqText = async (prompt: string, maxTokens = 800): Promise<string | null> => {
  if (!GROQ_API_KEY) return null;

  try {
    const groqRes = await fetch("https://api.groq.com/openai/v1/chat/completions", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${GROQ_API_KEY}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        messages: [{ role: "user", content: prompt }],
        model: "openai/gpt-oss-20b",
        temperature: 0.45,
        max_tokens: maxTokens,
      }),
    });

    if (!groqRes.ok) return null;
    const data = await groqRes.json();
    const content = data?.choices?.[0]?.message?.content;
    return typeof content === "string" && content.trim().length > 0 ? content.trim() : null;
  } catch {
    return null;
  }
};

const getMemberToneInstruction = async (
  supabase: ReturnType<typeof createClient>,
  userId: string,
  memberId?: string,
): Promise<string> => {
  if (!memberId) return "Suena como un amigo cercano.";
  try {
    const { data: rows } = await supabase
      .from("payment_history")
      .select("payment_date, charges!inner(due_date, member_id)")
      .eq("user_id", userId)
      .eq("charges.member_id", memberId)
      .order("payment_date", { ascending: false })
      .limit(8);

    const history = (rows ?? []) as unknown as {
      payment_date: string | null;
      charges: { due_date: string } | null;
    }[];

    if (history.length < 2) return "Suena como un amigo cercano.";

    let lateCount = 0;
    for (const item of history) {
      if (!item.payment_date || !item.charges?.due_date) continue;
      const paidMs = Date.UTC(
        Number(item.payment_date.slice(0, 4)),
        Number(item.payment_date.slice(5, 7)) - 1,
        Number(item.payment_date.slice(8, 10)),
      );
      const dueMs = Date.UTC(
        Number(item.charges.due_date.slice(0, 4)),
        Number(item.charges.due_date.slice(5, 7)) - 1,
        Number(item.charges.due_date.slice(8, 10)),
      );
      if (Math.round((paidMs - dueMs) / 86_400_000) > 2) lateCount += 1;
    }

    const lateRatio = lateCount / history.length;
    if (lateRatio <= 0.2) {
      return "Este amigo siempre paga súper puntual; suena especialmente cálido y agradecido.";
    }
    if (lateRatio >= 0.5) {
      return "Este miembro suele atrasarse; suena amable pero más directo y claro para que no se le pase.";
    }
    return "Suena como un amigo cercano.";
  } catch {
    return "Suena como un amigo cercano.";
  }
};

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  if (!SUPABASE_URL || !SUPABASE_SERVICE_ROLE_KEY) {
    return jsonResponse({ error: "Missing Supabase server configuration" }, 500);
  }

  const authHeader = req.headers.get("Authorization") ?? "";
  const token = authHeader.replace(/^Bearer\s+/i, "").trim();
  if (!token) {
    return jsonResponse({ error: "No authorization token" }, 401);
  }

  const supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY);
  const { data: userData, error: authError } = await supabase.auth.getUser(token);
  if (authError || !userData.user) {
    return jsonResponse({ error: "Invalid or expired token" }, 401);
  }

  const userId = userData.user.id;
  const body = (await req.json().catch(() => ({}))) as RequestPayload;

  const { data: settings } = await supabase
    .from("user_settings")
    .select("display_name, breb_key")
    .eq("user_id", userId)
    .maybeSingle<{ display_name: string | null; breb_key: string | null }>();

  // Modo WhatsApp individual: Groq genera un saludo breve y humano; el desglose/Bre-B/URL es determinístico
  if (body.mode === "individual") {
    const memberName = body.member_name?.trim() || "Hola";
    const items = body.charges ?? [];
    if (items.length === 0) {
      return jsonResponse({ error: "Se requieren cobros para generar el mensaje." }, 400);
    }

    const total = Math.round(Number(body.total_amount ?? items.reduce((s, c) => s + Number(c.amount), 0)));
    const dueDate = body.due_date?.trim() || "próximo corte";
    const platformsList = items.map((c) => c.platformName).join(", ");

    const toneInstruction = await getMemberToneInstruction(supabase, userId, body.member_id);
    const groqGreeting = await callGroqText(
      `Escribe SOLO un saludo corto, cálido y natural en español (máximo 18 palabras) para saludar a ${memberName} y avisarle que le compartes el resumen de sus suscripciones (${platformsList}).
Reglas:
- NO menciones fechas, NO menciones montos, NO pongas enlaces ni firmas.
- ${toneInstruction}
- Usa solo texto ASCII/UTF-8 estándar y máximo 1 emoji común (👋 o 😊).`,
      400,
    );

    const cleanGreeting = groqGreeting?.replace(/\uFFFD/g, "").trim();
    const intro =
      cleanGreeting && cleanGreeting.length > 0
        ? cleanGreeting
        : `¡Hola ${memberName}! Te comparto el resumen de tus suscripciones pendientes 👋`;

    const lines = items.map((c) => `• *${c.platformName}:* ${formatCurrency(Number(c.amount))}`).join("\n");
    const sections = [
      `*STRIMO · Recordatorio de pago*`,
      intro,
      lines,
      `💰 *Total a pagar:* ${formatCurrency(total)}\n📅 *Fecha límite:* ${dueDate}`,
    ];

    if (settings?.breb_key) {
      sections.push(`🔑 *Llave Bre-B:* ${settings.breb_key}`);
    }

    if (body.payment_url) {
      sections.push(`🔗 *Ver detalle y escanear QR:*\n${body.payment_url}`);
    }

    sections.push("Cuando hagas la transferencia me confirmas porfa. ¡Gracias! 🙌");

    return jsonResponse({
      message: sections.join("\n\n"),
      groq_used: Boolean(cleanGreeting),
    });
  }

  // Modo grupal (por defecto)
  const { data: charges, error: chargesError } = await supabase
    .from("charges")
    .select("amount, due_date, members(id, name), platforms(name)")
    .eq("user_id", userId)
    .eq("status", "pending")
    .order("due_date", { ascending: true });

  if (chargesError) {
    return jsonResponse({ error: chargesError.message }, 500);
  }

  const rows = (charges ?? []) as unknown as PendingChargeRow[];
  if (rows.length === 0) {
    return jsonResponse({ error: "No hay cobros pendientes para resumir." }, 400);
  }

  const grouped = new Map<string, { name: string; total: number; platforms: string[]; dueDate: string }>();
  for (const row of rows) {
    if (!row.members?.id) continue;
    const current = grouped.get(row.members.id) ?? {
      name: row.members.name,
      total: 0,
      platforms: [],
      dueDate: row.due_date,
    };
    current.total += Math.round(Number(row.amount));
    if (row.platforms?.name) current.platforms.push(row.platforms.name);
    if (row.due_date < current.dueDate) current.dueDate = row.due_date;
    grouped.set(row.members.id, current);
  }

  const todayIso = getBogotaIsoDate();
  const blocks = Array.from(grouped.values()).map((g) => {
    const dateLabel = formatShortDateEs(g.dueDate);
    const dueText = g.dueDate < todayIso ? `Venció el ${dateLabel}` : `Vence el ${dateLabel}`;
    return `👤 *${g.name}* — *${formatCurrency(g.total)}*\n${g.platforms.join(", ")} · ${dueText}`;
  });

  const collector = settings?.display_name || "el administrador";
  const groqIntro = await callGroqText(
    `Escribe SOLO un saludo corto, cercano y amable en español (1 frase, máximo 20 palabras) para un grupo de WhatsApp de amigos/familiares recordándoles ponerse al día con sus suscripciones compartidas.
Reglas:
- NO incluyas listas, montos, fechas, llaves ni despedidas.
- Usa solo texto español estándar y máximo 1 emoji común (👋 o 😊).`,
    450,
  );

  const cleanIntro = groqIntro?.replace(/\uFFFD/g, "").trim();
  const intro =
    cleanIntro && cleanIntro.length > 0
      ? cleanIntro
      : "👋 ¡Hola a todos! Paso por aquí con el resumen de nuestras suscripciones pendientes:";

  const sections = [
    `*STRIMO · Resumen de pagos*`,
    intro,
    blocks.join("\n\n"),
  ];

  if (settings?.breb_key) {
    sections.push(`🔑 *Llave Bre-B (${collector}):*\n${settings.breb_key}`);
  }

  sections.push("Cuando hagan la transferencia me envían el comprobante porfa. ¡Gracias! 🙌");

  return jsonResponse({
    message: sections.join("\n\n"),
    groq_used: Boolean(cleanIntro),
  });
});
