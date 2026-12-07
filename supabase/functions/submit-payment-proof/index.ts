import { createClient } from "npm:@supabase/supabase-js@2";

const GROQ_API_KEY = Deno.env.get("GROQ_API_KEY") ?? "";
const RESEND_API_KEY = Deno.env.get("RESEND_API_KEY") ?? "";
const SUPABASE_URL = Deno.env.get("SUPABASE_URL") ?? "";
const SUPABASE_SERVICE_ROLE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
const APP_BASE_URL = Deno.env.get("APP_BASE_URL") ?? "https://strimoapp.site";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, idempotency-key",
  "Access-Control-Expose-Headers": "X-Idempotency-Replayed",
};

interface SubmitProofPayload {
  token?: string;
  reference_text?: string;
  image_base64?: string;
  image_mime?: string;
}

interface VisionExtraction {
  amount: number | null;
  date: string | null;
  reference: string | null;
  confidence: "high" | "medium" | "low" | null;
  notes: string | null;
}

const ALLOWED_MIME_EXT: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/jpg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
};

const MAX_IMAGE_BYTES = 4_500_000;

const jsonResponse = (payload: unknown, status = 200, extraHeaders: Record<string, string> = {}) =>
  new Response(JSON.stringify(payload), {
    status,
    headers: { ...corsHeaders, ...extraHeaders, "Content-Type": "application/json" },
  });

const sha256Hex = async (input: string): Promise<string> => {
  const bytes = new TextEncoder().encode(input);
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
};

const decodeBase64 = (raw: string): Uint8Array => {
  const cleaned = raw.replace(/^data:[^;]+;base64,/, "").replace(/\s+/g, "");
  const binary = atob(cleaned);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
};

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

const notifyAdminPaymentReported = async (params: {
  adminEmail: string;
  memberName: string;
  expectedAmount: number;
  referenceText: string | null;
  hasImage: boolean;
}): Promise<boolean> => {
  if (!RESEND_API_KEY) return false;
  const { adminEmail, memberName, expectedAmount, referenceText, hasImage } = params;
  const amountText = formatCurrency(expectedAmount);

  const html = `<!DOCTYPE html>
<html lang="es">
<body style="margin:0;padding:0;background-color:#f4f4f6;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;color:#1a1a1a;">
  <table width="100%" cellpadding="0" cellspacing="0" border="0" style="padding:24px 12px;">
    <tr>
      <td align="center">
        <table width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:540px;background-color:#ffffff;border-radius:16px;overflow:hidden;border:1px solid #e2e8f0;">
          <tr><td height="6" style="background-color:#4f46e5;font-size:0;line-height:0;">&nbsp;</td></tr>
          <tr>
            <td style="padding:28px;">
              <span style="display:inline-block;padding:4px 12px;border-radius:9999px;font-size:12px;font-weight:700;color:#4f46e5;background-color:#eef2ff;">
                Pago reportado
              </span>
              <h2 style="margin:14px 0 8px 0;font-size:20px;color:#0f172a;">
                ${escapeHtml(memberName)} avisó que ya pagó
              </h2>
              <p style="margin:0 0 18px 0;font-size:14px;line-height:1.6;color:#334155;">
                Monto esperado: <strong style="color:#4f46e5;font-size:16px;">${escapeHtml(amountText)}</strong><br/>
                ${referenceText ? `Medio / nota: <strong>${escapeHtml(referenceText)}</strong><br/>` : ""}
                Comprobante adjunto: <strong>${hasImage ? "Sí (disponible en el Dashboard)" : "No adjuntó imagen"}</strong>
              </p>
              <a href="${escapeHtml(APP_BASE_URL)}" style="display:inline-block;background-color:#4f46e5;color:#ffffff;text-decoration:none;font-weight:700;font-size:14px;padding:12px 24px;border-radius:9999px;">
                Revisar y aprobar en Strimo
              </a>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;

  try {
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${RESEND_API_KEY}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        from: "Strimo <recordatorios@strimoapp.site>",
        to: [adminEmail],
        subject: `Strimo: ${memberName} reportó un pago (${amountText})`,
        html,
      }),
    });
    return res.ok;
  } catch (err) {
    console.error("Error notifying admin via Resend:", err);
    return false;
  }
};

// Mantener referencia a GROQ_API_KEY sin unused error mientras no se use visión aquí
void GROQ_API_KEY;

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  if (req.method !== "POST") {
    return jsonResponse({ error: "Method not allowed" }, 405);
  }

  if (!SUPABASE_URL || !SUPABASE_SERVICE_ROLE_KEY) {
    return jsonResponse({ error: "Missing Supabase server configuration" }, 500);
  }

  const body = (await req.json().catch(() => ({}))) as SubmitProofPayload;
  const token = body.token?.trim() ?? "";
  const referenceText = body.reference_text?.trim() || null;
  const rawImageBase64 = body.image_base64?.trim() || null;
  const rawMime = (body.image_mime?.trim().toLowerCase() || "image/jpeg").split(";")[0];
  const idempotencyKey = req.headers.get("Idempotency-Key")?.trim() || null;

  if (!token) {
    return jsonResponse({ error: "Token requerido" }, 400);
  }

  const supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY);

  // 1. Validar payment_link vigente antes de procesar idempotencia
  const { data: link, error: linkError } = await supabase
    .from("payment_links")
    .select("id, user_id, member_id, charge_ids, expires_at")
    .eq("token", token)
    .gt("expires_at", new Date().toISOString())
    .maybeSingle();

  if (linkError || !link) {
    return jsonResponse({ error: "Enlace expirado o no válido." }, 404);
  }

  // 2. Guard de idempotencia acotado por enlace (patrón SHA-256 request_hash + replay)
  const idempScope = `submit-payment-proof:${link.id}`;
  const cleanBase64ForHash = rawImageBase64
    ? rawImageBase64.replace(/^data:[^;]+;base64,/, "").replace(/\s+/g, "")
    : "";
  const imageHash = cleanBase64ForHash ? await sha256Hex(cleanBase64ForHash) : "";
  const requestHash = await sha256Hex(
    JSON.stringify({
      token,
      reference_text: referenceText ?? "",
      image_mime: rawImageBase64 ? rawMime : "",
      image_hash: imageHash,
    }),
  );

  if (idempotencyKey) {
    const { data: existingIdemp } = await supabase
      .from("idempotency_keys")
      .select("request_hash, response_status, response_body")
      .eq("scope", idempScope)
      .eq("idempotency_key", idempotencyKey)
      .maybeSingle();

    if (existingIdemp) {
      if (existingIdemp.request_hash !== requestHash) {
        return jsonResponse(
          { error: "La llave Idempotency-Key ya fue usada con una solicitud diferente." },
          409,
        );
      }
      return jsonResponse(
        { ...(existingIdemp.response_body as Record<string, unknown>), replayed: true },
        existingIdemp.response_status,
        { "X-Idempotency-Replayed": "true" },
      );
    }
  }

  // 3. Evitar duplicados mientras haya un comprobante pendiente de revisión para este enlace
  const { data: existingPending } = await supabase
    .from("payment_proofs")
    .select("id")
    .eq("payment_link_id", link.id)
    .eq("status", "pending_review")
    .maybeSingle();

  if (existingPending) {
    return jsonResponse({ error: "Ya reportaste un comprobante para este cobro y está en revisión." }, 409);
  }

  // 3. Cargar cobros aún pendientes de ese enlace
  const { data: pendingCharges, error: chargesError } = await supabase
    .from("charges")
    .select("id, amount")
    .eq("user_id", link.user_id)
    .eq("status", "pending")
    .in("id", link.charge_ids);

  if (chargesError) {
    return jsonResponse({ error: chargesError.message }, 500);
  }

  if (!pendingCharges || pendingCharges.length === 0) {
    return jsonResponse({ error: "Estos cobros ya fueron pagados o no están pendientes." }, 400);
  }

  const pendingIds = pendingCharges.map((c) => c.id);
  const expectedAmount = pendingCharges.reduce((sum, c) => sum + Math.round(Number(c.amount)), 0);

  // 4. Procesar imagen opcional: subir a bucket privado + analizar con Groq Vision
  let proofImagePath: string | null = null;
  const aiExtraction: VisionExtraction = {
    amount: null,
    date: null,
    reference: null,
    confidence: null,
    notes: null,
  };

  if (rawImageBase64) {
    const ext = ALLOWED_MIME_EXT[rawMime];
    if (!ext) {
      return jsonResponse({ error: "Formato de imagen no soportado. Usa JPG, PNG o WebP." }, 400);
    }

    const cleanBase64 = rawImageBase64.replace(/^data:[^;]+;base64,/, "").replace(/\s+/g, "");
    let bytes: Uint8Array;
    try {
      bytes = decodeBase64(cleanBase64);
    } catch {
      return jsonResponse({ error: "La imagen enviada no es válida." }, 400);
    }

    if (bytes.byteLength === 0 || bytes.byteLength > MAX_IMAGE_BYTES) {
      return jsonResponse({ error: "La imagen supera el límite permitido (4.5 MB)." }, 400);
    }

    const storagePath = `${link.user_id}/${link.id}/${crypto.randomUUID()}.${ext}`;
    const { error: uploadError } = await supabase.storage
      .from("payment-proofs")
      .upload(storagePath, bytes, { contentType: rawMime, upsert: false });

    if (uploadError) {
      console.error("Error uploading payment proof:", uploadError.message);
      return jsonResponse({ error: "No se pudo guardar el comprobante." }, 500);
    }

    proofImagePath = storagePath;
  }

  // 5. Registrar comprobante en revisión
  const { data: insertedProof, error: insertError } = await supabase
    .from("payment_proofs")
    .insert({
      user_id: link.user_id,
      member_id: link.member_id,
      payment_link_id: link.id,
      charge_ids: pendingIds,
      expected_amount: expectedAmount,
      reference_text: referenceText,
      proof_image_path: proofImagePath,
      ai_detected_amount: aiExtraction.amount,
      ai_detected_date: aiExtraction.date,
      ai_detected_reference: aiExtraction.reference,
      ai_confidence: aiExtraction.confidence,
      ai_notes: aiExtraction.notes,
      status: "pending_review",
    })
    .select("id, status, ai_detected_amount, ai_detected_date, ai_detected_reference, ai_confidence, ai_notes, created_at")
    .single();

  if (insertError) {
    if (insertError.code === "23505") {
      return jsonResponse({ error: "Ya reportaste un comprobante para este cobro y está en revisión." }, 409);
    }
    console.error("Error inserting payment_proof:", insertError.message);
    return jsonResponse({ error: "No se pudo registrar el reporte de pago." }, 500);
  }

  // 6. Enviar aviso por correo al administrador (vía Resend, sin bloquear la respuesta)
  let adminNotified = false;
  try {
    const [{ data: adminUserData }, { data: memberRow }] = await Promise.all([
      supabase.auth.admin.getUserById(link.user_id),
      supabase.from("members").select("name").eq("id", link.member_id).maybeSingle(),
    ]);
    const adminEmail = adminUserData?.user?.email;
    if (adminEmail) {
      adminNotified = await notifyAdminPaymentReported({
        adminEmail,
        memberName: memberRow?.name ?? "Un miembro",
        expectedAmount,
        referenceText,
        hasImage: Boolean(proofImagePath),
      });
    }
  } catch (notifyErr) {
    console.error("Error resolving admin email for notification:", notifyErr);
  }

  const responsePayload = {
    success: true,
    proof: insertedProof,
    admin_notified: adminNotified,
  };

  if (idempotencyKey) {
    await supabase
      .from("idempotency_keys")
      .insert({
        scope: idempScope,
        idempotency_key: idempotencyKey,
        user_id: link.user_id,
        request_hash: requestHash,
        response_status: 200,
        response_body: responsePayload,
      });
  }

  return jsonResponse(responsePayload);
});
