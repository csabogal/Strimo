import { createClient } from "npm:@supabase/supabase-js@2";

const GROQ_API_KEY = Deno.env.get("GROQ_API_KEY") ?? "";
const RESEND_API_KEY = Deno.env.get("RESEND_API_KEY") ?? "";
const SUPABASE_URL = Deno.env.get("SUPABASE_URL") ?? "";
const SUPABASE_SERVICE_ROLE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
const CRON_SECRET = Deno.env.get("CRON_SECRET") ?? "";
const APP_BASE_URL = Deno.env.get("APP_BASE_URL") ?? "https://strimoapp.site";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-cron-secret",
};

type ReminderType = "pre" | "due" | "overdue" | "manual" | "rotation_day7";

interface ChargeRow {
  id: string;
  user_id: string;
  member_id: string | null;
  platform_id: string | null;
  amount: number;
  due_date: string;
  month: number;
  year: number;
  status: string | null;
  last_reminder_type: string | null;
  members: { id: string; name: string; email: string | null } | null;
  platforms: { id: string; name: string; payment_strategy: string | null } | null;
}

interface UserSettingsRow {
  user_id: string;
  display_name: string | null;
  breb_key: string | null;
  qr_image_url: string | null;
}

interface GroupedCharges {
  [key: string]: {
    userId: string;
    member: { id: string; name: string; email: string | null };
    charges: ChargeRow[];
    reminderType: ReminderType;
  };
}

interface ProcessResult {
  member_id: string;
  charges_count: number;
  status: "sent" | "failed";
  type: ReminderType;
  groq_used: boolean;
  resend_status: number;
  error?: string;
}

const jsonResponse = (payload: unknown, status = 200) =>
  new Response(JSON.stringify(payload), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });

const escapeHtml = (value: string): string =>
  value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");

const formatCurrency = (amount: number): string =>
  new Intl.NumberFormat("es-CO", {
    style: "currency",
    currency: "COP",
    maximumFractionDigits: 0,
  }).format(Math.round(amount));

const roundUpCOP100 = (amount: number): number => {
  if (!Number.isFinite(amount) || amount <= 0) return 0;
  return Math.ceil(amount / 100) * 100;
};

const buildDueDateIso = (year: number, month: number, billingCycle: string | null): string => {
  const cycleDay = Math.max(1, Math.min(31, Number.parseInt(billingCycle || "1", 10) || 1));
  const daysInMonth = new Date(Date.UTC(year, month, 0)).getUTCDate();
  const actualDay = Math.min(cycleDay, daysInMonth);
  return `${year}-${String(month).padStart(2, "0")}-${String(actualDay).padStart(2, "0")}`;
};

const getBogotaDateParts = (): { year: number; month: number; day: number; isoDate: string } => {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Bogota",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(new Date());

  const year = Number(parts.find((p) => p.type === "year")?.value ?? "2026");
  const month = Number(parts.find((p) => p.type === "month")?.value ?? "1");
  const day = Number(parts.find((p) => p.type === "day")?.value ?? "1");
  const isoDate = `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
  return { year, month, day, isoDate };
};

const diffDaysBetweenIso = (futureIso: string, baseIso: string): number => {
  const [fy, fm, fd] = futureIso.slice(0, 10).split("-").map(Number);
  const [by, bm, bd] = baseIso.slice(0, 10).split("-").map(Number);
  const futureMs = Date.UTC(fy, fm - 1, fd);
  const baseMs = Date.UTC(by, bm - 1, bd);
  return Math.round((futureMs - baseMs) / 86_400_000);
};

const formatDueDateLong = (isoDate: string): string => {
  const [y, m, d] = isoDate.slice(0, 10).split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d, 12, 0, 0)).toLocaleDateString("es-CO", {
    timeZone: "America/Bogota",
    day: "2-digit",
    month: "long",
    year: "numeric",
  });
};

const buildFallbackCopy = (
  reminderType: ReminderType,
  platformsText: string,
  dueDateStr: string,
): { subject: string; message: string } => {
  switch (reminderType) {
    case "rotation_day7":
      return {
        subject: `Tu turno rotativo de este mes: ${platformsText}`,
        message: `Este mes te corresponde el turno de pago rotativo de ${platformsText}. La fecha límite es el ${dueDateStr}.`,
      };
    case "pre":
      return {
        subject: `Recordatorio próximo de ${platformsText}`,
        message: `Te recordamos que tus suscripciones de ${platformsText} vencen en pocos días (${dueDateStr}).`,
      };
    case "due":
      return {
        subject: `Hoy vence tu suscripción: ${platformsText}`,
        message: `Hoy (${dueDateStr}) es la fecha límite para ponerte al día con ${platformsText}.`,
      };
    case "overdue":
      return {
        subject: `Pago pendiente de ${platformsText}`,
        message: `Tienes un saldo vencido desde el ${dueDateStr} correspondiente a ${platformsText}. Agradecemos tu pago tan pronto puedas.`,
      };
    default:
      return {
        subject: `Resumen de suscripciones: ${platformsText}`,
        message: `Compartimos el detalle de tus suscripciones pendientes (${platformsText}) con fecha límite ${dueDateStr}.`,
      };
  }
};

type ToneProfile = "punctual" | "neutral" | "frequent_late";

const getMemberToneInstruction = async (
  supabase: ReturnType<typeof createClient>,
  userId: string,
  memberId: string,
): Promise<{ profile: ToneProfile; instruction: string }> => {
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

    if (history.length < 2) {
      return { profile: "neutral", instruction: "Usa un tono cercano, amable y natural." };
    }

    let lateCount = 0;
    for (const item of history) {
      if (!item.payment_date || !item.charges?.due_date) continue;
      const paidIso = item.payment_date.slice(0, 10);
      const delayDays = diffDaysBetweenIso(paidIso, item.charges.due_date);
      if (delayDays > 2) lateCount += 1;
    }

    const lateRatio = lateCount / history.length;
    if (lateRatio <= 0.2) {
      return {
        profile: "punctual",
        instruction: "Este miembro suele pagar muy puntual; usa un tono especialmente cálido, cercano y agradecido.",
      };
    }
    if (lateRatio >= 0.5) {
      return {
        profile: "frequent_late",
        instruction:
          "Este miembro suele atrasarse en sus pagos; usa un tono respetuoso pero más directo, claro y firme con la fecha límite (sin sonar agresivo).",
      };
    }
    return { profile: "neutral", instruction: "Usa un tono cercano, amable y natural." };
  } catch {
    return { profile: "neutral", instruction: "Usa un tono cercano, amable y natural." };
  }
};

const generateCopyWithGroq = async (
  memberName: string,
  platformsText: string,
  reminderType: ReminderType,
  dueDateStr: string,
  toneInstruction = "Usa un tono cercano, amable y natural.",
): Promise<{ subject: string; message: string; groqUsed: boolean }> => {
  const fallback = buildFallbackCopy(reminderType, platformsText, dueDateStr);
  if (!GROQ_API_KEY) {
    return { ...fallback, groqUsed: false };
  }

  const contextByType: Record<ReminderType, string> = {
    rotation_day7: "Hoy es día 7 y este mes le corresponde el turno de pago rotativo de esta suscripción.",
    pre: "Faltan pocos días para el vencimiento.",
    due: "El pago vence hoy.",
    overdue: "El pago ya se encuentra vencido.",
    manual: "Recordatorio cordial de suscripciones pendientes.",
  };

  const prompt = `Redacta un aviso breve, natural y respetuoso en español para ${memberName} sobre: ${platformsText}.
Contexto: ${contextByType[reminderType]} Fecha límite: ${dueDateStr}.
Estilo según historial: ${toneInstruction}
Reglas:
- NO incluyas saludos ("Hola..."), ni montos, ni emojis excesivos, ni firmas.
- Suena como una persona real (máximo 2 frases).
- Responde estrictamente JSON con las claves "subject" y "message".`;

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
        temperature: 0.4,
        max_tokens: 800,
        response_format: { type: "json_object" },
      }),
    });

    if (!groqRes.ok) {
      const errText = await groqRes.text().catch(() => "");
      console.error("Groq API error:", groqRes.status, errText);
      return { ...fallback, groqUsed: false };
    }

    const groqData = await groqRes.json();
    const rawContent = groqData?.choices?.[0]?.message?.content;
    if (typeof rawContent !== "string") {
      return { ...fallback, groqUsed: false };
    }

    const parsed = JSON.parse(rawContent) as { subject?: string; message?: string };
    if (!parsed.subject || !parsed.message) {
      return { ...fallback, groqUsed: false };
    }

    return {
      subject: parsed.subject.trim(),
      message: parsed.message.trim(),
      groqUsed: true,
    };
  } catch (err) {
    console.error("Groq unexpected error:", err);
    return { ...fallback, groqUsed: false };
  }
};

const buildEmailHtml = (params: {
  memberName: string;
  collectorName: string;
  charges: { platformName: string; amount: number; dueDate: string }[];
  totalAmount: number;
  reminderType: ReminderType;
  bodyMessage: string;
  brebKey: string | null;
  qrImageUrl: string | null;
  paymentUrl: string | null;
}): string => {
  const {
    memberName,
    collectorName,
    charges,
    totalAmount,
    reminderType,
    bodyMessage,
    brebKey,
    qrImageUrl,
    paymentUrl,
  } = params;

  const badgeByType: Record<ReminderType, { label: string; color: string; bg: string }> = {
    rotation_day7: { label: "Turno rotativo del mes", color: "#4f46e5", bg: "#eef2ff" },
    pre: { label: "Próximo vencimiento", color: "#4f46e5", bg: "#eef2ff" },
    due: { label: "Vence hoy", color: "#b45309", bg: "#fef3c7" },
    overdue: { label: "Pago vencido", color: "#b91c1c", bg: "#fee2e2" },
    manual: { label: "Resumen de suscripciones", color: "#4f46e5", bg: "#eef2ff" },
  };

  const badge = badgeByType[reminderType];
  const oldestDueDate = charges.reduce((min, c) => (c.dueDate < min ? c.dueDate : min), charges[0].dueDate);

  const rowsHtml = charges
    .map(
      (c) => `
      <tr>
        <td style="padding: 12px 0; border-bottom: 1px solid #e2e8f0; color: #334155; font-size: 14px;">
          ${escapeHtml(c.platformName)}
        </td>
        <td style="padding: 12px 0; border-bottom: 1px solid #e2e8f0; text-align: right; color: #0f172a; font-weight: 600; font-size: 14px; font-family: ui-monospace, SFMono-Regular, Menlo, monospace;">
          ${escapeHtml(formatCurrency(c.amount))}
        </td>
      </tr>`,
    )
    .join("");

  const paymentBoxHtml =
    brebKey || qrImageUrl || paymentUrl
      ? `
      <div style="margin-top: 24px; padding: 20px; border-radius: 12px; background-color: #f8fafc; border: 1px solid #e2e8f0;">
        <p style="margin: 0 0 8px 0; font-size: 12px; font-weight: 700; text-transform: uppercase; letter-spacing: 0.05em; color: #64748b;">
          Datos para pagar con Bre-B
        </p>
        ${
          brebKey
            ? `<p style="margin: 0 0 12px 0; font-size: 15px; color: #0f172a;">
                 Llave Bre-B: <strong style="font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-size: 16px; color: #4f46e5;">${escapeHtml(brebKey)}</strong>
               </p>`
            : ""
        }
        ${
          qrImageUrl
            ? `<div style="margin: 14px 0; text-align: center;">
                 <img src="${escapeHtml(qrImageUrl)}" alt="Código QR Bre-B" style="width: 260px; max-width: 100%; height: auto; display: block; margin: 0 auto; border-radius: 12px; border: 1px solid #e2e8f0; background-color: #ffffff;" />
               </div>`
            : ""
        }
        ${
          paymentUrl
            ? `<div style="margin-top: 16px; text-align: center;">
                 <a href="${escapeHtml(paymentUrl)}" style="display: inline-block; background-color: #4f46e5; color: #ffffff; text-decoration: none; font-weight: 700; font-size: 14px; padding: 14px 28px; border-radius: 9999px;">
                   Ver detalle y copiar llave
                 </a>
               </div>`
            : ""
        }
      </div>`
      : "";

  return `<!DOCTYPE html>
<html lang="es">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
</head>
<body style="margin: 0; padding: 0; background-color: #f4f4f6; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; color: #1a1a1a;">
  <table width="100%" cellpadding="0" cellspacing="0" border="0" style="background-color: #f4f4f6; padding: 24px 12px;">
    <tr>
      <td align="center">
        <table width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width: 580px; background-color: #ffffff; border-radius: 16px; overflow: hidden; border: 1px solid #e2e8f0;">
          <!-- Barra superior de marca estilo Rappi -->
          <tr>
            <td height="6" style="background-color: #4f46e5; font-size: 0; line-height: 0;">&nbsp;</td>
          </tr>

          <!-- Cabecera centrada de marca -->
          <tr>
            <td align="center" style="padding: 28px 24px 16px 24px; border-bottom: 1px solid #f1f5f9;">
              <img src="${escapeHtml(APP_BASE_URL)}/img/strimo-wordmark-light.png" alt="Strimo" height="38" style="display: block; margin: 0 auto; height: 38px; width: auto; border: 0; border-radius: 10px; background-color: #ffffff; padding: 4px 10px;" />
              <div style="margin-top: 14px;">
                <span style="display: inline-block; padding: 5px 14px; border-radius: 9999px; font-size: 12px; font-weight: 700; color: ${badge.color}; background-color: ${badge.bg};">
                  ${escapeHtml(badge.label)}
                </span>
              </div>
            </td>
          </tr>

          <!-- Cuerpo principal -->
          <tr>
            <td style="padding: 28px 28px 32px 28px;">
              <p style="margin: 0 0 10px 0; font-size: 16px; color: #0f172a;">
                Hola <strong>${escapeHtml(memberName)}</strong>,
              </p>

              <p style="margin: 0 0 24px 0; font-size: 15px; line-height: 1.6; color: #334155;">
                ${escapeHtml(bodyMessage).replaceAll("\n", "<br>")}
              </p>

              <table width="100%" cellpadding="0" cellspacing="0" border="0">
                <thead>
                  <tr>
                    <th style="text-align: left; padding-bottom: 10px; border-bottom: 1px solid #cbd5e1; color: #64748b; font-size: 11px; text-transform: uppercase; letter-spacing: 0.05em;">
                      Plataforma
                    </th>
                    <th style="text-align: right; padding-bottom: 10px; border-bottom: 1px solid #cbd5e1; color: #64748b; font-size: 11px; text-transform: uppercase; letter-spacing: 0.05em;">
                      Monto
                    </th>
                  </tr>
                </thead>
                <tbody>
                  ${rowsHtml}
                </tbody>
                <tfoot>
                  <tr>
                    <td style="padding-top: 16px; font-size: 15px; font-weight: 700; color: #0f172a;">
                      Total a pagar
                    </td>
                    <td style="padding-top: 16px; text-align: right; font-size: 22px; font-weight: 800; color: #4f46e5; font-family: ui-monospace, SFMono-Regular, Menlo, monospace;">
                      ${escapeHtml(formatCurrency(totalAmount))}
                    </td>
                  </tr>
                </tfoot>
              </table>

              <p style="margin: 14px 0 0 0; font-size: 13px; color: #64748b;">
                Fecha límite: <strong style="color: #0f172a;">${escapeHtml(formatDueDateLong(oldestDueDate))}</strong>
              </p>

              ${paymentBoxHtml}
            </td>
          </tr>
        </table>

        <p style="margin: 18px 0 0 0; font-size: 12px; color: #64748b; text-align: center;">
          Si ya realizaste el pago, puedes ignorar este aviso. Enviado por ${escapeHtml(collectorName)} a través de Strimo.
        </p>
      </td>
    </tr>
  </table>
</body>
</html>`;
};

const sendEmailViaResend = async (
  toEmail: string,
  subject: string,
  html: string,
): Promise<{ ok: boolean; status: number; error?: string }> => {
  if (!RESEND_API_KEY) {
    return { ok: false, status: 500, error: "RESEND_API_KEY no configurada en Supabase Secrets" };
  }

  const resendRes = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${RESEND_API_KEY}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      from: "Strimo <recordatorios@strimoapp.site>",
      to: [toEmail],
      subject,
      html,
    }),
  });

  if (!resendRes.ok) {
    const errText = await resendRes.text().catch(() => "Unknown Resend error");
    console.error("Resend API error:", resendRes.status, errText);
    return { ok: false, status: resendRes.status, error: errText };
  }

  return { ok: true, status: resendRes.status };
};

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  if (!SUPABASE_URL || !SUPABASE_SERVICE_ROLE_KEY) {
    return jsonResponse({ error: "Missing Supabase server configuration" }, 500);
  }

  const supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY);

  // Autenticación estricta: x-cron-secret o JWT de usuario válido
  const cronHeader = req.headers.get("x-cron-secret") ?? "";
  const isCronMode = Boolean(CRON_SECRET && cronHeader && cronHeader === CRON_SECRET);

  let authenticatedUserId: string | null = null;
  let authenticatedUserEmail: string | null = null;

  if (!isCronMode) {
    const authHeader = req.headers.get("Authorization") ?? "";
    const token = authHeader.replace(/^Bearer\s+/i, "").trim();
    if (!token) {
      return jsonResponse({ error: "No authorization token" }, 401);
    }

    const { data: userData, error: authError } = await supabase.auth.getUser(token);
    if (authError || !userData.user) {
      return jsonResponse({ error: "Invalid or expired token" }, 401);
    }

    authenticatedUserId = userData.user.id;
    authenticatedUserEmail = userData.user.email ?? null;
  }

  try {
    let manualChargeId: string | null = null;
    let manualMemberId: string | null = null;
    let testSelf = false;

    if (req.method === "POST") {
      const body = (await req.json().catch(() => ({}))) as {
        charge_id?: string;
        member_id?: string;
        test_self?: boolean;
      };
      manualChargeId = body.charge_id ?? null;
      manualMemberId = body.member_id ?? null;
      testSelf = Boolean(body.test_self);
    }

    // Modo prueba segura: envía solo al correo del usuario autenticado
    if (testSelf) {
      if (!authenticatedUserId || !authenticatedUserEmail) {
        return jsonResponse({ error: "Se requiere sesión de usuario con correo válido" }, 400);
      }

      const { data: settings } = await supabase
        .from("user_settings")
        .select("*")
        .eq("user_id", authenticatedUserId)
        .maybeSingle<UserSettingsRow>();

      const { year, month, day, isoDate } = getBogotaDateParts();
      const copy = await generateCopyWithGroq(
        settings?.display_name || "Administrador",
        "Prueba de configuración Strimo",
        "manual",
        formatDueDateLong(isoDate),
      );

      const html = buildEmailHtml({
        memberName: settings?.display_name || authenticatedUserEmail,
        collectorName: settings?.display_name || "Strimo",
        charges: [{ platformName: `Prueba de envío (${day}/${month}/${year})`, amount: 10000, dueDate: isoDate }],
        totalAmount: 10000,
        reminderType: "manual",
        bodyMessage: copy.message,
        brebKey: settings?.breb_key ?? null,
        qrImageUrl: settings?.qr_image_url ?? null,
        paymentUrl: null,
      });

      const sendResult = await sendEmailViaResend(authenticatedUserEmail, `[Prueba] ${copy.subject}`, html);
      return jsonResponse(
        {
          success: sendResult.ok,
          processed: sendResult.ok ? 1 : 0,
          test_self: true,
          groq_used: copy.groqUsed,
          resend_status: sendResult.status,
          resend_error: sendResult.error ?? null,
        },
        sendResult.ok ? 200 : 502,
      );
    }

    const bogota = getBogotaDateParts();

    // En modo cron: el día 7 (y respaldo día 8) asegura que exista el cobro rotativo del mes actual
    const rotationDay7ChargeIds = new Set<string>();
    if (isCronMode && (bogota.day === 7 || bogota.day === 8)) {
      const { data: rotationPlatforms } = await supabase
        .from("platforms")
        .select("id, user_id, name, cost, billing_cycle")
        .eq("payment_strategy", "rotation");

      for (const platform of rotationPlatforms ?? []) {
        const { data: subs } = await supabase
          .from("member_subscriptions")
          .select("member_id, rotation_order")
          .eq("platform_id", platform.id)
          .eq("user_id", platform.user_id)
          .order("rotation_order", { ascending: true });

        if (!subs || subs.length === 0) continue;

        const globalMonthIndex = bogota.year * 12 + (bogota.month - 1);
        const payer = subs[globalMonthIndex % subs.length];
        if (!payer) continue;

        const { data: existing } = await supabase
          .from("charges")
          .select("id, status, last_reminder_type")
          .eq("user_id", platform.user_id)
          .eq("platform_id", platform.id)
          .eq("month", bogota.month)
          .eq("year", bogota.year)
          .maybeSingle();

        if (existing) {
          if (existing.status === "pending" && existing.last_reminder_type !== "rotation_day7") {
            rotationDay7ChargeIds.add(existing.id);
          }
          continue;
        }

        const dueDate = buildDueDateIso(bogota.year, bogota.month, platform.billing_cycle);

        const { data: inserted, error: insertError } = await supabase
          .from("charges")
          .insert({
            user_id: platform.user_id,
            member_id: payer.member_id,
            platform_id: platform.id,
            amount: Math.round(Number(platform.cost)),
            month: bogota.month,
            year: bogota.year,
            due_date: dueDate,
            status: "pending",
          })
          .select("id")
          .single();

        if (insertError) {
          console.error("Error auto-creating rotation charge:", platform.id, insertError.message);
        } else if (inserted) {
          rotationDay7ChargeIds.add(inserted.id);
        }
      }
    }

    // En modo cron: auto-crea cobros `equal` 5 días antes de los recordatorios (T-10..T-0)
    if (isCronMode) {
      const nextMonth = bogota.month === 12 ? 1 : bogota.month + 1;
      const nextYear = bogota.month === 12 ? bogota.year + 1 : bogota.year;
      const candidatePeriods = [
        { month: bogota.month, year: bogota.year },
        { month: nextMonth, year: nextYear },
      ];

      const { data: equalPlatforms } = await supabase
        .from("platforms")
        .select("id, user_id, name, cost, billing_cycle, payment_strategy")
        .or("payment_strategy.eq.equal,payment_strategy.is.null");

      for (const platform of equalPlatforms ?? []) {
        for (const period of candidatePeriods) {
          const candidateDueDate = buildDueDateIso(period.year, period.month, platform.billing_cycle);
          const diffDays = diffDaysBetweenIso(candidateDueDate, bogota.isoDate);
          if (diffDays < 0 || diffDays > 10) continue;

          const { data: subs } = await supabase
            .from("member_subscriptions")
            .select("member_id")
            .eq("platform_id", platform.id)
            .eq("user_id", platform.user_id);

          if (!subs || subs.length === 0) continue;

          const { data: existingCharges } = await supabase
            .from("charges")
            .select("member_id")
            .eq("user_id", platform.user_id)
            .eq("platform_id", platform.id)
            .eq("month", period.month)
            .eq("year", period.year);

          const existingMemberIds = new Set(
            (existingCharges ?? []).map((c) => c.member_id).filter((id): id is string => Boolean(id)),
          );

          const share = roundUpCOP100(Number(platform.cost) / subs.length);
          const toInsert = subs
            .filter((s) => !existingMemberIds.has(s.member_id))
            .map((s) => ({
              user_id: platform.user_id,
              member_id: s.member_id,
              platform_id: platform.id,
              amount: share,
              month: period.month,
              year: period.year,
              due_date: candidateDueDate,
              status: "pending",
            }));

          if (toInsert.length > 0) {
            const { error: eqInsertError } = await supabase.from("charges").insert(toInsert);
            if (eqInsertError) {
              console.error("Error auto-creating equal charges:", platform.id, eqInsertError.message);
            }
          }
        }
      }
    }

    let query = supabase
      .from("charges")
      .select("id, user_id, member_id, platform_id, amount, due_date, month, year, status, last_reminder_type, members(id, name, email), platforms(id, name, payment_strategy)")
      .eq("status", "pending");

    if (!isCronMode && authenticatedUserId) {
      query = query.eq("user_id", authenticatedUserId);
    }

    if (manualChargeId) {
      let triggerQuery = supabase
        .from("charges")
        .select("member_id")
        .eq("id", manualChargeId);
      if (authenticatedUserId) {
        triggerQuery = triggerQuery.eq("user_id", authenticatedUserId);
      }
      const { data: triggerCharge } = await triggerQuery.maybeSingle();
      if (!triggerCharge?.member_id) {
        return jsonResponse({ error: "Cobro no encontrado." }, 404);
      }
      query = query.eq("member_id", triggerCharge.member_id);
    } else if (manualMemberId) {
      query = query.eq("member_id", manualMemberId);
    }

    const { data: charges, error: fetchError } = await query;
    if (fetchError) throw fetchError;

    const typedCharges = (charges ?? []) as unknown as ChargeRow[];
    if (typedCharges.length === 0) {
      return jsonResponse({ success: true, processed: 0, message: "No charges to process", details: [] });
    }

    const groups: GroupedCharges = {};

    for (const charge of typedCharges) {
      if (!charge.members?.id || !charge.platforms?.name) {
        continue;
      }

      const mId = charge.members.id;

      if (manualChargeId || manualMemberId) {
        const key = `${charge.user_id}_${mId}_manual`;
        if (!groups[key]) {
          groups[key] = {
            userId: charge.user_id,
            member: charge.members,
            charges: [],
            reminderType: "manual",
          };
        }
        groups[key].charges.push(charge);
        continue;
      }

      let type: ReminderType | null = null;
      const diffDays = diffDaysBetweenIso(charge.due_date, bogota.isoDate);
      const isRotation = charge.platforms.payment_strategy === "rotation";

      if (
        isRotation &&
        (bogota.day === 7 || bogota.day === 8) &&
        rotationDay7ChargeIds.has(charge.id) &&
        charge.last_reminder_type !== "rotation_day7"
      ) {
        type = "rotation_day7";
      } else if (!isRotation && (diffDays === 5 || diffDays === 4) && !["pre", "due", "overdue"].includes(charge.last_reminder_type ?? "")) {
        type = "pre";
      } else if (diffDays === 0 && !["due", "overdue"].includes(charge.last_reminder_type ?? "")) {
        type = "due";
      } else if (diffDays <= -5 && charge.last_reminder_type !== "overdue") {
        type = "overdue";
      }

      if (!type) continue;

      const key = `${charge.user_id}_${mId}_${type}`;
      if (!groups[key]) {
        groups[key] = {
          userId: charge.user_id,
          member: charge.members,
          charges: [],
          reminderType: type,
        };
      }
      groups[key].charges.push(charge);
    }

    // Cachear settings por user_id
    const settingsMap = new Map<string, UserSettingsRow>();
    const results: ProcessResult[] = [];

    for (const key of Object.keys(groups)) {
      const group = groups[key];
      const { member, charges: memberCharges, reminderType, userId } = group;

      if (!member.email || memberCharges.length === 0) continue;

      let settings = settingsMap.get(userId);
      if (!settings) {
        const { data: sRow } = await supabase
          .from("user_settings")
          .select("*")
          .eq("user_id", userId)
          .maybeSingle<UserSettingsRow>();
        settings = sRow ?? { user_id: userId, display_name: null, breb_key: null, qr_image_url: null };
        settingsMap.set(userId, settings);
      }

      const chargeIds = memberCharges.map((c) => c.id);
      const totalAmount = memberCharges.reduce((sum, c) => sum + Math.round(Number(c.amount)), 0);
      const platformsText = memberCharges.map((c) => c.platforms?.name ?? "Suscripción").join(", ");
      const oldestDue = memberCharges.reduce((min, c) => (c.due_date < min ? c.due_date : min), memberCharges[0].due_date);

      // Crear enlace público de pago
      let paymentUrl: string | null = null;
      const token = crypto.randomUUID().replaceAll("-", "");
      const { error: linkError } = await supabase.from("payment_links").insert({
        token,
        user_id: userId,
        member_id: member.id,
        charge_ids: chargeIds,
      });
      if (!linkError) {
        paymentUrl = `${APP_BASE_URL}/pagar/${token}`;
      } else {
        console.error("Error creating payment link:", linkError.message);
      }

      const tone = await getMemberToneInstruction(supabase, userId, member.id);
      const copy = await generateCopyWithGroq(
        member.name,
        platformsText,
        reminderType,
        formatDueDateLong(oldestDue),
        tone.instruction,
      );

      const emailHtml = buildEmailHtml({
        memberName: member.name,
        collectorName: settings.display_name || "Strimo",
        charges: memberCharges.map((c) => ({
          platformName: c.platforms?.name ?? "Suscripción",
          amount: Number(c.amount),
          dueDate: c.due_date,
        })),
        totalAmount,
        reminderType,
        bodyMessage: copy.message,
        brebKey: settings.breb_key,
        qrImageUrl: settings.qr_image_url,
        paymentUrl,
      });

      const sendResult = await sendEmailViaResend(member.email, copy.subject, emailHtml);

      if (sendResult.ok) {
        await supabase
          .from("charges")
          .update({
            last_reminder_at: new Date().toISOString(),
            last_reminder_type: reminderType,
          })
          .in("id", chargeIds)
          .eq("user_id", userId);

        results.push({
          member_id: member.id,
          charges_count: chargeIds.length,
          status: "sent",
          type: reminderType,
          groq_used: copy.groqUsed,
          resend_status: sendResult.status,
        });
      } else {
        results.push({
          member_id: member.id,
          charges_count: chargeIds.length,
          status: "failed",
          type: reminderType,
          groq_used: copy.groqUsed,
          resend_status: sendResult.status,
          error: sendResult.error,
        });
      }
    }

    const sentCount = results.filter((r) => r.status === "sent").length;
    const failedCount = results.filter((r) => r.status === "failed").length;

    return jsonResponse(
      {
        success: failedCount === 0,
        processed: sentCount,
        failed: failedCount,
        details: results,
      },
      sentCount === 0 && failedCount > 0 ? 502 : 200,
    );
  } catch (error) {
    const message = error instanceof Error ? error.message : "Error inesperado en process-reminders";
    console.error("process-reminders fatal error:", message);
    return jsonResponse({ error: message }, 500);
  }
});
