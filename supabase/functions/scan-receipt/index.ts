import { createClient } from 'npm:@supabase/supabase-js@2';
import {
  buildClaudeReceiptPrompt,
  detectImageMediaType,
  getJakartaDayStartIso,
  parseClaudeReceiptJson,
  uint8ArrayToBase64,
} from './lib.ts';

const DEFAULT_DAILY_LIMIT = 10;
const DEFAULT_MAX_BYTES = 5 * 1024 * 1024;
const DEFAULT_ANTHROPIC_MODEL = 'claude-sonnet-5-6';
const DEFAULT_ANTHROPIC_VERSION = '2026-10-21';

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
    return jsonResponse({ error: 'Metode tidak diizinkan.' }, 405);
  }

  const supabaseUrl = Deno.env.get('SUPABASE_URL') ?? '';
  const supabaseAnonKey = Deno.env.get('SUPABASE_ANON_KEY') ?? '';
  const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '';
  const anthropicApiKey = Deno.env.get('ANTHROPIC_API_KEY') ?? '';

  if (!supabaseUrl || !supabaseAnonKey || !serviceRoleKey || !anthropicApiKey) {
    return jsonResponse(
      { error: 'Konfigurasi server AI Receipt Scanner belum lengkap.' },
      500
    );
  }

  const authHeader = req.headers.get('Authorization') ?? '';
  if (!authHeader.startsWith('Bearer ')) {
    return jsonResponse({ error: 'Autentikasi diperlukan.' }, 401);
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
    return jsonResponse({ error: 'Sesi pengguna tidak valid atau kedaluwarsa.' }, 401);
  }

  const adminClient = createClient(supabaseUrl, serviceRoleKey);
  const dailyLimit = Number(Deno.env.get('SCAN_DAILY_LIMIT')) || DEFAULT_DAILY_LIMIT;
  const maxBytes = Number(Deno.env.get('MAX_RECEIPT_SIZE_BYTES')) || DEFAULT_MAX_BYTES;
  const anthropicModel = Deno.env.get('ANTHROPIC_MODEL')?.trim() || DEFAULT_ANTHROPIC_MODEL;
  const anthropicVersion =
    Deno.env.get('ANTHROPIC_VERSION')?.trim() || DEFAULT_ANTHROPIC_VERSION;

  // 2. Enforce server-side daily quota per user (Asia/Jakarta day window)
  const dayStartIso = getJakartaDayStartIso();
  const { count: usedToday, error: quotaErr } = await adminClient
    .from('receipt_scan_logs')
    .select('id', { count: 'exact', head: true })
    .eq('user_id', user.id)
    .in('status', ['processing', 'success'])
    .gte('created_at', dayStartIso);

  if (quotaErr) {
    return jsonResponse({ error: 'Gagal memeriksa kuota pemindaian.' }, 500);
  }

  const currentUsed = usedToday ?? 0;
  if (currentUsed >= dailyLimit) {
    return jsonResponse(
      {
        error: `Kuota pemindaian struk harian (${dailyLimit}x/hari) telah habis. Coba lagi besok.`,
        quota: { used: currentUsed, limit: dailyLimit, remaining: 0 },
      },
      429
    );
  }

  // 3. Parse multipart image & keep temporary buffers strictly inside try/finally
  let file: File | null = null;
  let rawBytes: Uint8Array | null = null;
  let base64Image: string | null = null;
  let logId: string | null = null;

  try {
    const formData = await req.formData();
    const entry = formData.get('receipt');
    if (!(entry instanceof File)) {
      return jsonResponse({ error: 'File struk tidak ditemukan pada permintaan.' }, 400);
    }
    file = entry;

    if (file.size <= 0 || file.size > maxBytes) {
      return jsonResponse(
        { error: `Ukuran file struk harus antara 1 byte hingga ${Math.round(maxBytes / (1024 * 1024))} MB.` },
        400
      );
    }

    rawBytes = new Uint8Array(await file.arrayBuffer());
    const detectedMime = detectImageMediaType(rawBytes);
    if (!detectedMime) {
      return jsonResponse(
        { error: 'File bukan gambar JPEG, PNG, atau WEBP yang valid.' },
        400
      );
    }

    // 4. Create scan audit log entry as 'processing'
    const { data: logRow, error: logInsertErr } = await adminClient
      .from('receipt_scan_logs')
      .insert({
        user_id: user.id,
        status: 'processing',
        file_size_bytes: rawBytes.byteLength,
      })
      .select('id')
      .single();

    if (logInsertErr || !logRow) {
      return jsonResponse({ error: 'Gagal mencatat sesi pemindaian.' }, 500);
    }
    logId = logRow.id;

    // 5. Convert buffer to base64 in memory and call Claude Messages API (image is never persisted)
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
        max_tokens: 512,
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
      await adminClient
        .from('receipt_scan_logs')
        .update({ status: 'failed' })
        .eq('id', logId);
      return jsonResponse(
        { error: 'Layanan AI gagal memproses gambar struk. Silakan coba lagi atau input manual.' },
        502
      );
    }

    const claudeBody = (await claudeResp.json()) as {
      content?: Array<{ type?: string; text?: string }>;
    };
    const textContent = (claudeBody.content ?? [])
      .filter((block) => block.type === 'text')
      .map((block) => block.text ?? '')
      .join('\n');

    const extracted = parseClaudeReceiptJson(textContent);

    await adminClient
      .from('receipt_scan_logs')
      .update({ status: 'success' })
      .eq('id', logId);

    const nextUsed = currentUsed + 1;
    return jsonResponse({
      extracted,
      quota: {
        used: nextUsed,
        limit: dailyLimit,
        remaining: Math.max(0, dailyLimit - nextUsed),
      },
    });
  } catch (err) {
    if (logId) {
      await adminClient
        .from('receipt_scan_logs')
        .update({ status: 'failed' })
        .eq('id', logId);
    }
    const message =
      err instanceof Error && err.message
        ? err.message
        : 'Terjadi kesalahan saat memindai struk.';
    return jsonResponse({ error: message }, 500);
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
