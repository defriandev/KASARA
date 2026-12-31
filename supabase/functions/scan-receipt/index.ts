import { createClient } from 'npm:@supabase/supabase-js@2';
import {
  buildClaudeReceiptPrompt,
  checkClaudeStopReason,
  checkGeminiFinishReason,
  detectImageMediaType,
  extractGeminiResponseText,
  parseReceiptJson,
  resolveAiProvider,
  uint8ArrayToBase64,
  VALID_EXPENSE_CATEGORIES,
  type AllowedImageMime,
} from './lib.ts';


const DEFAULT_DAILY_ACTIVE_LIMIT = 10;
const DEFAULT_DAILY_TOTAL_LIMIT = 20;
const DEFAULT_MAX_BYTES = 5 * 1024 * 1024;
const DEFAULT_ANTHROPIC_MODEL = 'claude-sonnet-5-6';
const DEFAULT_ANTHROPIC_VERSION = '2026-10-21';
const DEFAULT_GEMINI_MODEL = 'gemini-3.5-flash-lite';
const UPSTREAM_AI_TIMEOUT_MS = 90_000;
const DENO_CLIENT_OPTIONS = {
  auth: {
    persistSession: false,
    autoRefreshToken: false,
    detectSessionInUrl: false,
  },
};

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

type AdminClient = ReturnType<typeof createClient>;

async function markScanFailed(adminClient: AdminClient, logId: string | null) {
  if (!logId) return;
  await adminClient
    .from('receipt_scan_logs')
    .update({ status: 'failed' })
    .eq('id', logId);
}

type ProviderScanResult =
  | { ok: true; text: string }
  | { ok: false; status: number; userError: string };

async function mapUpstreamHttpFailure(
  providerName: string,
  resp: Response,
  userId: string,
  logId: string | null
): Promise<ProviderScanResult> {
  const errorBody = await resp.text().catch(() => '');
  console.error(`[scan-receipt] ${providerName} API HTTP error`, {
    userId,
    logId,
    status: resp.status,
    body: errorBody.slice(0, 500),
  });
  if (resp.status === 429) {
    return {
      ok: false,
      status: 503,
      userError: 'Layanan pemindai AI sedang sibuk. Silakan coba beberapa saat lagi atau catat manual.',
    };
  }
  return {
    ok: false,
    status: 502,
    userError: 'Gagal memproses gambar struk saat ini. Silakan coba lagi atau catat manual.',
  };
}

async function callClaudeScanner(params: {
  apiKey: string;
  model: string;
  version: string;
  detectedMime: AllowedImageMime;
  base64Image: string;
  prompt: string;
  userId: string;
  logId: string | null;
}): Promise<ProviderScanResult> {
  const resp = await fetch('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    signal: AbortSignal.timeout(UPSTREAM_AI_TIMEOUT_MS),
    headers: {
      'content-type': 'application/json',
      'x-api-key': params.apiKey,
      'anthropic-version': params.version,
    },
    body: JSON.stringify({
      model: params.model,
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
                media_type: params.detectedMime,
                data: params.base64Image,
              },
            },
            {
              type: 'text',
              text: params.prompt,
            },
          ],
        },
      ],
    }),
  });

  if (!resp.ok) {
    return mapUpstreamHttpFailure('Claude', resp, params.userId, params.logId);
  }

  const body = (await resp.json()) as {
    stop_reason?: string;
    stop_details?: unknown;
    content?: Array<{ type?: string; text?: string }>;
  };

  const stopCheck = checkClaudeStopReason(body.stop_reason);
  if (!stopCheck.ok) {
    console.warn('[scan-receipt] Claude stopped abnormally', {
      userId: params.userId,
      logId: params.logId,
      stopReason: body.stop_reason ?? null,
      stopDetails: body.stop_details ?? null,
    });
    return { ok: false, status: stopCheck.status, userError: stopCheck.userError };
  }

  const text = (body.content ?? [])
    .filter((block) => block.type === 'text')
    .map((block) => block.text ?? '')
    .join('\n');

  return { ok: true, text };
}

async function callGeminiScanner(params: {
  apiKey: string;
  model: string;
  detectedMime: AllowedImageMime;
  base64Image: string;
  prompt: string;
  userId: string;
  logId: string | null;
}): Promise<ProviderScanResult> {
  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
    params.model
  )}:generateContent`;

  const resp = await fetch(endpoint, {
    method: 'POST',
    signal: AbortSignal.timeout(UPSTREAM_AI_TIMEOUT_MS),
    headers: {
      'content-type': 'application/json',
      'x-goog-api-key': params.apiKey,
    },
    body: JSON.stringify({
      contents: [
        {
          role: 'user',
          parts: [
            {
              inlineData: {
                mimeType: params.detectedMime,
                data: params.base64Image,
              },
            },
            {
              text: params.prompt,
            },
          ],
        },
      ],
      generationConfig: {
        maxOutputTokens: 4096,
        responseMimeType: 'application/json',
        thinkingConfig: {
          thinkingLevel: params.model.toLowerCase().includes('flash-lite')
            ? 'MINIMAL'
            : 'LOW',
        },
        responseSchema: {
          type: 'OBJECT',
          properties: {
            merchant_name: { type: 'STRING' },
            total_amount: { type: 'INTEGER', nullable: true },
            transaction_date: { type: 'STRING', nullable: true },
            category: {
              type: 'STRING',
              enum: [...VALID_EXPENSE_CATEGORIES],
            },
            confidence: {
              type: 'STRING',
              enum: ['high', 'medium', 'low'],
            },
          },
          required: [
            'merchant_name',
            'total_amount',
            'transaction_date',
            'category',
            'confidence',
          ],
        },
      },
    }),
  });

  if (!resp.ok) {
    return mapUpstreamHttpFailure('Gemini', resp, params.userId, params.logId);
  }

  const body = (await resp.json()) as {
    promptFeedback?: { blockReason?: string };
    candidates?: Array<{
      finishReason?: string;
      content?: { parts?: Array<{ text?: string; thought?: boolean }> };
    }>;
  };

  const finishReason = body.candidates?.[0]?.finishReason;
  const blockReason = body.promptFeedback?.blockReason;
  const finishCheck = checkGeminiFinishReason(finishReason, blockReason);
  if (!finishCheck.ok) {
    console.warn('[scan-receipt] Gemini stopped abnormally', {
      userId: params.userId,
      logId: params.logId,
      finishReason: finishReason ?? null,
      blockReason: blockReason ?? null,
    });
    return { ok: false, status: finishCheck.status, userError: finishCheck.userError };
  }

  return { ok: true, text: extractGeminiResponseText(body) };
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
  const anthropicApiKey = Deno.env.get('ANTHROPIC_API_KEY')?.trim() ?? '';
  const geminiApiKey = Deno.env.get('GEMINI_API_KEY')?.trim() ?? '';
  const aiProviderEnv = Deno.env.get('AI_PROVIDER')?.trim() ?? '';
  const activeProvider = resolveAiProvider({
    providerEnv: aiProviderEnv,
    anthropicApiKey,
    geminiApiKey,
  });

  if (!supabaseUrl || !supabaseAnonKey || !serviceRoleKey || !activeProvider) {
    console.error('[scan-receipt] Missing required server environment variables', {
      hasUrl: Boolean(supabaseUrl),
      hasAnon: Boolean(supabaseAnonKey),
      hasServiceRole: Boolean(serviceRoleKey),
      aiProviderEnv: aiProviderEnv || 'auto',
      hasAnthropicKey: Boolean(anthropicApiKey),
      hasGeminiKey: Boolean(geminiApiKey),
    });
    return jsonResponse(
      { error: 'Layanan pemindai struk sedang tidak tersedia.' },
      500
    );
  }

  let adminClient: AdminClient | null = null;
  let userId: string | null = null;
  let file: File | null = null;
  let rawBytes: Uint8Array | null = null;
  let base64Image: string | null = null;
  let logId: string | null = null;

  try {
    const authHeader = req.headers.get('Authorization') ?? '';
    if (!authHeader.startsWith('Bearer ')) {
      console.warn('[scan-receipt] Missing Bearer authorization header');
      return jsonResponse({ error: 'Sesi tidak valid. Silakan masuk kembali.' }, 401);
    }
    const token = authHeader.slice('Bearer '.length).trim();

    // 1. Validate caller identity via user JWT
    const userClient = createClient(supabaseUrl, supabaseAnonKey, {
      ...DENO_CLIENT_OPTIONS,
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

    userId = user.id;
    adminClient = createClient(supabaseUrl, serviceRoleKey, DENO_CLIENT_OPTIONS);
    const dailyActiveLimit =
      Number(Deno.env.get('SCAN_DAILY_LIMIT')) || DEFAULT_DAILY_ACTIVE_LIMIT;
    const dailyTotalLimit =
      Number(Deno.env.get('SCAN_DAILY_TOTAL_LIMIT')) || DEFAULT_DAILY_TOTAL_LIMIT;
    const maxBytes = Number(Deno.env.get('MAX_RECEIPT_SIZE_BYTES')) || DEFAULT_MAX_BYTES;
    const anthropicModel = Deno.env.get('ANTHROPIC_MODEL')?.trim() || DEFAULT_ANTHROPIC_MODEL;
    const anthropicVersion =
      Deno.env.get('ANTHROPIC_VERSION')?.trim() || DEFAULT_ANTHROPIC_VERSION;
    const geminiModel = Deno.env.get('GEMINI_MODEL')?.trim() || DEFAULT_GEMINI_MODEL;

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

    // 4. Convert buffer to base64 in memory and call configured AI scanner
    base64Image = uint8ArrayToBase64(rawBytes);
    const todayJakarta = new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Asia/Jakarta',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).format(new Date());
    const prompt = buildClaudeReceiptPrompt(todayJakarta);

    const scanResult =
      activeProvider === 'gemini'
        ? await callGeminiScanner({
            apiKey: geminiApiKey,
            model: geminiModel,
            detectedMime,
            base64Image,
            prompt,
            userId: user.id,
            logId,
          })
        : await callClaudeScanner({
            apiKey: anthropicApiKey,
            model: anthropicModel,
            version: anthropicVersion,
            detectedMime,
            base64Image,
            prompt,
            userId: user.id,
            logId,
          });

    if (!scanResult.ok) {
      await markScanFailed(adminClient, logId);
      return jsonResponse({ error: scanResult.userError }, scanResult.status);
    }

    const extracted = parseReceiptJson(scanResult.text);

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
      userId,
      logId,
      name: err instanceof Error ? err.name : 'UnknownError',
      error: err instanceof Error ? err.message : String(err),
    });
    if (adminClient) {
      await markScanFailed(adminClient, logId);
    }
    const isTimeout = err instanceof Error && err.name === 'TimeoutError';
    return jsonResponse(
      {
        error: isTimeout
          ? 'Permintaan ke AI melebihi batas waktu. Silakan coba lagi atau catat manual.'
          : 'Terjadi kesalahan saat memindai struk. Silakan coba lagi atau catat manual.',
      },
      isTimeout ? 504 : 500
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
