import { createClient } from 'npm:@supabase/supabase-js@2';
import {
  buildClaudeReceiptPrompt,
  checkClaudeStopReason,
  detectImageMediaType,
  parseClaudeReceiptJson,
  uint8ArrayToBase64,
} from './lib.ts';

const DEFAULT_DAILY_ACTIVE_LIMIT = 10;
const DEFAULT_DAILY_TOTAL_LIMIT = 20;
const DEFAULT_MAX_BYTES = 5 * 1024 * 1024;
const DEFAULT_ANTHROPIC_MODEL = 'claude-sonnet-5-6';
const DEFAULT_ANTHROPIC_VERSION = '2026-10-21';

const configuredAllowedOrigin = Deno.env.get('ALLOWED_ORIGIN')?.trim() || '';
if (!configuredAllowedOrigin) {
  console.warn(
    '[scan-receipt] ALLOWED_ORIGIN not set; defaulting CORS Access-Control-Allow-Origin to *. Set ALLOWED_ORIGIN in production.'
  );
}

function buildCorsHeaders() {
  const allowedOrigin = Deno.env.get('ALLOWED_ORIGIN')?.trim() || '*';
  return {
    'Access-Control-Allow-Origin': allowedOrigin,
    'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
  };
}

function jsonResponse(payload: Record<string, unknown>, status = 200) {
  return new Response(JSON.stringify(payload), {
    status,
    headers: {
      ...buildCorsHeaders(),
      'Content-Type': 'application/json',
    },
  });
}

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: buildCorsHeaders() });
  }

  if (req.method !== 'POST') {
    return jsonResponse({ error: 'Metode permintaan tidak diizinkan.' }, 405);
  }

  const supabaseUrl = Deno.env.get('SUPABASE_URL') ?? '';
  const supabaseAnonKey = Deno.env.get('SUPABASE_ANON_KEY') ?? '';
  const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '';
  const anthropicApiKey = Deno.env.get('ANTHROPIC_API_KEY') ?? '';

  if (!supabaseUrl || !supabaseAnonKey || !serviceRoleKey || !anthropicApiKey) {
    console.error('[scan-receipt] Missing required server environment variables');
    return jsonResponse(
      { error: 'Layanan pemindai struk sedang tidak tersedia.' },
      500
    );
  }

  const authHeader = req.headers.get('Authorization') ?? '';
  if (!authHeader.startsWith('Bearer ')) {
    console.warn('[scan-receipt] Missing Bearer authorization header');
    return jsonResponse({ error: 'Sesi tidak valid. Silakan masuk kembali.' }, 401);
  }
  const token = authHeader.slice('Bearer '.length).trim();

  // 1. Validate caller identity via user JWT
  const userClient = createClient(supabaseUrl, supabaseAnonKey, {
    global: { headers: { Authorization: authHeader } },
  });
  const {
    data: { user },
    error: authError,
  } = await userClient.auth.getUser(token);

  if (authError || !user) {
    console.warn('[scan-receipt] Invalid user JWT', {
      message: authError?.message ?? 'missing user',
    });
    return jsonResponse({ error: 'Sesi tidak valid. Silakan masuk kembali.' }, 401);
  }

  const adminClient = createClient(supabaseUrl, serviceRoleKey);
  const dailyActiveLimit =
    Number(Deno.env.get('SCAN_DAILY_LIMIT')) || DEFAULT_DAILY_ACTIVE_LIMIT;
  const dailyTotalLimit =
    Number(Deno.env.get('SCAN_DAILY_TOTAL_LIMIT')) || DEFAULT_DAILY_TOTAL_LIMIT;
  const maxBytes = Number(Deno.env.get('MAX_RECEIPT_SIZE_BYTES')) || DEFAULT_MAX_BYTES;
  const anthropicModel = Deno.env.get('ANTHROPIC_MODEL')?.trim() || DEFAULT_ANTHROPIC_MODEL;
  const anthropicVersion =
    Deno.env.get('ANTHROPIC_VERSION')?.trim() || DEFAULT_ANTHROPIC_VERSION;

  let file: File | null = null;
  let rawBytes: Uint8Array | null = null;
  let base64Image: string | null = null;
  let logId: string | null = null;

  try {
    // 2. Parse multipart image & validate size + magic bytes before claiming quota
    const formData = await req.formData();
    const entry = formData.get('receipt');
    if (!(entry instanceof File)) {
      console.warn('[scan-receipt] Missing receipt file field', { userId: user.id });
      return jsonResponse(
        { error: 'File struk tidak valid. Pilih gambar JPEG, PNG, atau WEBP.' },
        400
      );
    }
    file = entry;

    if (file.size <= 0 || file.size > maxBytes) {
      console.warn('[scan-receipt] Invalid receipt file size', {
        userId: user.id,
        fileSize: file.size,
        maxBytes,
      });
      return jsonResponse(
        {
          error: `Ukuran file struk harus antara 1 byte hingga ${Math.round(maxBytes / (1024 * 1024))} MB.`,
        },
        400
      );
    }

    rawBytes = new Uint8Array(await file.arrayBuffer());
    const detectedMime = detectImageMediaType(rawBytes);
    if (!detectedMime) {
      console.warn('[scan-receipt] Invalid image magic bytes', {
        userId: user.id,
        reportedType: file.type,
        byteLength: rawBytes.byteLength,
      });
      return jsonResponse(
        { error: 'File bukan gambar JPEG, PNG, atau WEBP yang valid.' },
        400
      );
    }

    // 3. Atomically claim daily quota slot via advisory-locked RPC
    const { data: claimData, error: claimError } = await adminClient.rpc(
      'claim_receipt_scan',
      {
        p_user_id: user.id,
        p_file_size_bytes: rawBytes.byteLength,
        p_daily_active_limit: dailyActiveLimit,
        p_daily_total_limit: dailyTotalLimit,
      }
    );

    const claim = Array.isArray(claimData) ? claimData[0] : claimData;
    if (claimError || !claim) {
      console.error('[scan-receipt] claim_receipt_scan RPC error', {
        userId: user.id,
        code: claimError?.code ?? null,
        message: claimError?.message ?? 'empty RPC response',
      });
      return jsonResponse(
        { error: 'Gagal memeriksa kuota pemindaian. Silakan coba lagi.' },
        500
      );
    }

    if (!claim.allowed) {
      console.info('[scan-receipt] Daily scan quota reached', {
        userId: user.id,
        reason: claim.reason,
        activeUsed: claim.active_used,
        totalUsed: claim.total_used,
      });
      const userMessage =
        claim.reason === 'total_limit_exceeded'
          ? 'Batas percobaan pemindaian harian telah tercapai. Silakan coba lagi besok atau catat manual.'
          : `Kuota pemindaian struk harian (${dailyActiveLimit}x/hari) telah habis. Silakan coba lagi besok atau catat manual.`;
      return jsonResponse(
        {
          error: userMessage,
          quota: {
            used: claim.active_used,
            limit: claim.active_limit,
            remaining: Math.max(0, Number(claim.active_limit) - Number(claim.active_used)),
          },
        },
        429
      );
    }

    logId = claim.log_id;

    // 4. Convert buffer to base64 in memory and call Claude Messages API
    base64Image = uint8ArrayToBase64(rawBytes);
    const todayJakarta = new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Asia/Jakarta',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).format(new Date());

    const claudeResp = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        'x-api-key': anthropicApiKey,
        'anthropic-version': anthropicVersion,
      },
      body: JSON.stringify({
        model: anthropicModel,
        max_tokens: 4096,
        output_config: {
          effort: 'low',
        },
        messages: [
          {
            role: 'user',
            content: [
              {
                type: 'image',
                source: {
                  type: 'base64',
                  media_type: detectedMime,
                  data: base64Image,
                },
              },
              {
                type: 'text',
                text: buildClaudeReceiptPrompt(todayJakarta),
              },
            ],
          },
        ],
      }),
    });

    if (!claudeResp.ok) {
      const errorBody = await claudeResp.text().catch(() => '');
      console.error('[scan-receipt] Claude API HTTP error', {
        userId: user.id,
        logId,
        status: claudeResp.status,
        body: errorBody.slice(0, 500),
      });
      await adminClient
        .from('receipt_scan_logs')
        .update({ status: 'failed' })
        .eq('id', logId);
      return jsonResponse(
        { error: 'Gagal memproses gambar struk saat ini. Silakan coba lagi atau catat manual.' },
        502
      );
    }

    const claudeBody = (await claudeResp.json()) as {
      stop_reason?: string;
      stop_details?: unknown;
      content?: Array<{ type?: string; text?: string }>;
    };

    const stopCheck = checkClaudeStopReason(claudeBody.stop_reason);
    if (!stopCheck.ok) {
      console.warn('[scan-receipt] Claude stopped abnormally', {
        userId: user.id,
        logId,
        stopReason: claudeBody.stop_reason ?? null,
        stopDetails: claudeBody.stop_details ?? null,
      });
      await adminClient
        .from('receipt_scan_logs')
        .update({ status: 'failed' })
        .eq('id', logId);
      return jsonResponse({ error: stopCheck.userError }, stopCheck.status);
    }

    const textContent = (claudeBody.content ?? [])
      .filter((block) => block.type === 'text')
      .map((block) => block.text ?? '')
      .join('\n');

    const extracted = parseClaudeReceiptJson(textContent);

    await adminClient
      .from('receipt_scan_logs')
      .update({ status: 'success' })
      .eq('id', logId);

    return jsonResponse({
      extracted,
      quota: {
        used: claim.active_used,
        limit: claim.active_limit,
        remaining: Math.max(0, Number(claim.active_limit) - Number(claim.active_used)),
      },
    });
  } catch (err) {
    console.error('[scan-receipt] Unhandled scan failure', {
      userId: user.id,
      logId,
      error: err instanceof Error ? err.message : String(err),
    });
    if (logId) {
      await adminClient
        .from('receipt_scan_logs')
        .update({ status: 'failed' })
        .eq('id', logId);
    }
    return jsonResponse(
      { error: 'Terjadi kesalahan saat memindai struk. Silakan coba lagi atau catat manual.' },
      500
    );
  } finally {
    // Explicitly wipe & release temporary image buffers on both success and failure
    if (rawBytes) {
      rawBytes.fill(0);
    }
    rawBytes = null;
    base64Image = null;
    file = null;
  }
});
