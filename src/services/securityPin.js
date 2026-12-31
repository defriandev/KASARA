import {
  MAX_DISPLAY_NAME_LENGTH,
  MIN_PASSWORD_LENGTH,
  SECURITY_PIN_LENGTH,
} from '../lib/constants.js';
import { mapAuthError, mapDatabaseError } from '../lib/errors.js';
import { supabase } from '../lib/supabase.js';

const previewSecurityState = {
  hasPin: false,
  pinValue: '',
  failedAttempts: 0,
  lockedUntil: null,
};

function formatLockoutWib(isoString) {
  try {
    const dt = new Date(isoString);
    return new Intl.DateTimeFormat('id-ID', {
      timeZone: 'Asia/Jakarta',
      hour: '2-digit',
      minute: '2-digit',
    }).format(dt);
  } catch {
    return 'beberapa menit lagi';
  }
}

export async function updateProfileDisplayName({ userId, displayName, client = supabase }) {
  if (!userId) throw new Error('Sesi pengguna tidak valid.');
  const cleanName = String(displayName ?? '').trim();
  if (cleanName.length > MAX_DISPLAY_NAME_LENGTH) {
    throw new Error(`Nama panggilan maksimal ${MAX_DISPLAY_NAME_LENGTH} karakter.`);
  }
  const normalized = cleanName ? cleanName : null;

  if (!client) {
    return { id: userId, display_name: normalized };
  }

  const { data, error } = await client
    .from('profiles')
    .update({ display_name: normalized })
    .eq('id', userId)
    .select('id, email, display_name, created_at')
    .single();

  if (error) throw new Error(mapDatabaseError(error));
  return data;
}

export async function fetchSecurityPinStatus({ userId, client = supabase }) {
  if (!userId) {
    return { hasPin: false, lockedUntil: null, remainingAttempts: 5 };
  }

  if (!client) {
    return {
      hasPin: previewSecurityState.hasPin,
      lockedUntil: previewSecurityState.lockedUntil,
      remainingAttempts: Math.max(0, 5 - previewSecurityState.failedAttempts),
    };
  }

  const { data, error } = await client.rpc('get_security_pin_status');
  if (error) {
    const msg = String(error?.message || '').toLowerCase();
    if (error?.code === 'PGRST202' || msg.includes('could not find the function')) {
      return {
        hasPin: false,
        lockedUntil: null,
        remainingAttempts: 5,
        migrationRequired: true,
      };
    }
    throw new Error(mapDatabaseError(error));
  }

  const row = Array.isArray(data) ? data[0] : data;
  return {
    hasPin: Boolean(row?.has_pin),
    lockedUntil: row?.locked_until ?? null,
    remainingAttempts: typeof row?.remaining_attempts === 'number' ? row.remaining_attempts : 5,
  };
}

export async function setupSecurityPinWithPassword({
  email,
  currentPassword,
  pin,
  client = supabase,
}) {
  const cleanEmail = String(email ?? '').trim();
  const cleanPin = String(pin ?? '').trim();
  if (!cleanEmail) throw new Error('Email akun tidak ditemukan.');
  if (String(currentPassword ?? '').length < MIN_PASSWORD_LENGTH) {
    throw new Error(`Password saat ini minimal ${MIN_PASSWORD_LENGTH} karakter.`);
  }
  if (!new RegExp(`^\\d{${SECURITY_PIN_LENGTH}}$`).test(cleanPin)) {
    throw new Error(`PIN keamanan harus tepat ${SECURITY_PIN_LENGTH} digit angka.`);
  }

  if (!client) {
    previewSecurityState.hasPin = true;
    previewSecurityState.pinValue = cleanPin;
    previewSecurityState.failedAttempts = 0;
    previewSecurityState.lockedUntil = null;
    return { ok: true };
  }

  const { error: authError } = await client.auth.signInWithPassword({
    email: cleanEmail,
    password: currentPassword,
  });
  if (authError) {
    const mapped = mapAuthError(authError);
    throw new Error(
      mapped === 'Email atau password salah.' ? 'Password saat ini salah.' : mapped
    );
  }

  const { error: rpcError } = await client.rpc('set_security_pin', { p_pin: cleanPin });
  if (rpcError) throw new Error(mapDatabaseError(rpcError));

  return { ok: true };
}

export async function verifySecurityPin({ pin, client = supabase }) {
  const cleanPin = String(pin ?? '').trim();
  if (!new RegExp(`^\\d{${SECURITY_PIN_LENGTH}}$`).test(cleanPin)) {
    throw new Error(`PIN keamanan harus tepat ${SECURITY_PIN_LENGTH} digit angka.`);
  }

  if (!client) {
    if (!previewSecurityState.hasPin) {
      throw new Error('PIN keamanan belum dibuat.');
    }
    if (cleanPin === previewSecurityState.pinValue) {
      previewSecurityState.failedAttempts = 0;
      previewSecurityState.lockedUntil = null;
      return { verified: true, remainingAttempts: 5, lockedUntil: null };
    }
    previewSecurityState.failedAttempts += 1;
    const remaining = Math.max(0, 5 - previewSecurityState.failedAttempts);
    throw new Error(
      remaining > 0
        ? `PIN keamanan salah. Sisa percobaan: ${remaining} kali.`
        : 'PIN salah 5 kali. Tunggu 15 menit atau reset PIN dengan password akun.'
    );
  }

  const { data, error } = await client.rpc('verify_security_pin', { p_pin: cleanPin });
  if (error) throw new Error(mapDatabaseError(error));

  const row = Array.isArray(data) ? data[0] : data;
  if (!row?.verified) {
    if (row?.locked_until) {
      throw new Error(
        `Terlalu banyak percobaan PIN salah. Coba lagi pukul ${formatLockoutWib(row.locked_until)} WIB atau reset PIN dengan password.`
      );
    }
    const remaining = typeof row?.remaining_attempts === 'number' ? row.remaining_attempts : 0;
    throw new Error(`PIN keamanan salah. Sisa percobaan: ${remaining} kali.`);
  }

  return {
    verified: true,
    remainingAttempts: row?.remaining_attempts ?? 5,
    lockedUntil: null,
  };
}
