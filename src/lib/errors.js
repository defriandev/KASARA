export function mapAuthError(error) {
  const raw = String(error?.message || error || '').trim();
  const msg = raw.toLowerCase();

  if (!msg) return 'Terjadi kesalahan autentikasi. Silakan coba lagi.';
  if (msg.includes('invalid login credentials')) {
    return 'Email atau password salah.';
  }
  if (msg.includes('email not confirmed')) {
    return 'Email belum dikonfirmasi. Silakan periksa inbox atau folder spam Anda.';
  }
  if (msg.includes('user already registered') || msg.includes('already been registered')) {
    return 'Email ini sudah terdaftar. Silakan masuk dengan akun Anda.';
  }
  if (msg.includes('password should be at least')) {
    return 'Password minimal 6 karakter.';
  }
  if (msg.includes('same_password') || msg.includes('should be different from the old password')) {
    return 'Password baru harus berbeda dari password sebelumnya.';
  }
  if (msg.includes('auth session missing') || msg.includes('expired') || msg.includes('otp_expired')) {
    return 'Sesi atau tautan reset password sudah kedaluwarsa. Silakan minta tautan baru.';
  }
  if (msg.includes('rate limit') || msg.includes('too many requests')) {
    return 'Terlalu banyak percobaan. Tunggu beberapa saat lalu coba lagi.';
  }
  if (msg.includes('failed to fetch') || msg.includes('network')) {
    return 'Koneksi ke server autentikasi terganggu. Periksa internet Anda.';
  }
  return raw;
}

export function mapDatabaseError(error) {
  const raw = String(error?.message || error || '').trim();
  const msg = raw.toLowerCase();

  if (!msg) return 'Terjadi kesalahan saat memproses data transaksi.';
  if (msg.includes('row-level security') || msg.includes('permission denied')) {
    return 'Anda tidak memiliki izin untuk mengakses atau mengubah data ini.';
  }
  if (msg.includes('duplicate key') || msg.includes('unique constraint')) {
    return 'Data untuk periode atau kategori ini sudah ada.';
  }
  if (msg.includes('check constraint') || msg.includes('violates check')) {
    return 'Input tidak memenuhi aturan validasi database.';
  }
  if (msg.includes('verifikasi password')) {
    return 'Masukkan password akun Anda saat ini untuk membuat atau mengubah PIN.';
  }
  if (msg.includes('jwt') || msg.includes('not authenticated') || msg.includes('autentikasi')) {
    return 'Sesi Anda telah berakhir. Silakan masuk kembali.';
  }
  if (msg.includes('failed to fetch') || msg.includes('network')) {
    return 'Koneksi ke database terganggu. Periksa jaringan internet Anda.';
  }
  return raw;
}
