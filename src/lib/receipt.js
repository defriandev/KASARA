import {
  ALLOWED_RECEIPT_MIME_TYPES,
  EXPENSE_CATEGORIES,
  MAX_DESCRIPTION_LENGTH,
  MAX_RECEIPT_SIZE_BYTES,
} from './constants.js';
import { formatRupiahDigitsInput, parseRupiahInput } from './currency.js';
import { getJakartaToday, isValidCalendarDate } from './date.js';

export const MAX_RAW_RECEIPT_SIZE_BYTES = 15 * 1024 * 1024;
const TARGET_COMPRESS_THRESHOLD_BYTES = 1.2 * 1024 * 1024;
const MAX_IMAGE_DIMENSION = 1600;

export function validateReceiptFile(file) {
  if (!file) {
    return 'Pilih atau ambil foto struk terlebih dahulu.';
  }
  if (!ALLOWED_RECEIPT_MIME_TYPES.includes(file.type)) {
    return 'Format gambar harus JPEG, PNG, atau WEBP.';
  }
  if (file.size <= 0) {
    return 'File gambar kosong atau rusak.';
  }
  if (file.size > MAX_RAW_RECEIPT_SIZE_BYTES) {
    return 'Ukuran foto terlalu besar (maksimal 15 MB sebelum kompresi).';
  }
  return '';
}

function loadImageElement(file) {
  return new Promise((resolve, reject) => {
    const objectUrl = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(objectUrl);
      resolve(img);
    };
    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      reject(new Error('Gagal membaca gambar struk.'));
    };
    img.src = objectUrl;
  });
}

function canvasToBlob(canvas, type, quality) {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (!blob) {
          reject(new Error('Gagal memproses kompresi gambar.'));
          return;
        }
        resolve(blob);
      },
      type,
      quality
    );
  });
}

/**
 * Downscales & compresses large mobile receipt photos in browser memory
 * so upload stays well under the 5 MB Edge Function cap.
 */
export async function prepareReceiptUpload(file) {
  const validationError = validateReceiptFile(file);
  if (validationError) {
    throw new Error(validationError);
  }

  if (
    file.size <= TARGET_COMPRESS_THRESHOLD_BYTES ||
    typeof document === 'undefined'
  ) {
    if (file.size > MAX_RECEIPT_SIZE_BYTES) {
      throw new Error('Ukuran foto struk maksimal 5 MB.');
    }
    return { uploadFile: file, wasCompressed: false };
  }

  const img = await loadImageElement(file);
  const longestSide = Math.max(img.width, img.height);
  const scale = longestSide > MAX_IMAGE_DIMENSION ? MAX_IMAGE_DIMENSION / longestSide : 1;
  const targetWidth = Math.max(1, Math.round(img.width * scale));
  const targetHeight = Math.max(1, Math.round(img.height * scale));

  const canvas = document.createElement('canvas');
  canvas.width = targetWidth;
  canvas.height = targetHeight;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Browser tidak mendukung pemrosesan gambar.');
  }

  ctx.drawImage(img, 0, 0, targetWidth, targetHeight);
  const blob = await canvasToBlob(canvas, 'image/jpeg', 0.85);
  canvas.width = 0;
  canvas.height = 0;

  if (blob.size > MAX_RECEIPT_SIZE_BYTES) {
    throw new Error('Ukuran foto setelah kompresi masih melebihi 5 MB.');
  }

  const baseName = String(file.name || 'receipt').replace(/\.[^.]+$/, '');
  const compressedFile = new File([blob], `${baseName}.jpg`, {
    type: 'image/jpeg',
    lastModified: Date.now(),
  });

  return { uploadFile: compressedFile, wasCompressed: true };
}

/**
 * Normalizes AI extraction output into safe editable state for the user review form.
 */
export function normalizeExtractedReceipt(raw, fallbackDate = getJakartaToday()) {
  const merchantName = String(raw?.merchant_name ?? '')
    .trim()
    .slice(0, MAX_DESCRIPTION_LENGTH);

  const parsedAmount = parseRupiahInput(raw?.total_amount);
  const hasValidAmount = parsedAmount !== null;
  const amountDisplay = hasValidAmount ? formatRupiahDigitsInput(parsedAmount) : '';

  const rawDate = String(raw?.transaction_date ?? '').trim();
  const hasValidDate = isValidCalendarDate(rawDate);
  const transactionDate = hasValidDate ? rawDate : fallbackDate;

  const matchedCategory = EXPENSE_CATEGORIES.find(
    (cat) => cat.toLowerCase() === String(raw?.category ?? '').trim().toLowerCase()
  );
  const category = matchedCategory || 'Lainnya';

  const confidence =
    raw?.confidence === 'high' || raw?.confidence === 'low' ? raw.confidence : 'medium';

  const missingFields = [];
  if (!merchantName) missingFields.push('nama toko');
  if (!hasValidAmount) missingFields.push('total pembayaran');
  if (!hasValidDate) missingFields.push('tanggal struk');

  return {
    merchantName,
    amountDisplay,
    category,
    transactionDate,
    confidence,
    missingFields,
  };
}

/**
 * Returns a user-facing warning message when AI extraction confidence is low or medium.
 */
export function getConfidenceWarning(confidence) {
  if (confidence === 'low') {
    return 'Tingkat keyakinan AI rendah: hasil baca berisiko tidak akurat. Periksa ulang semua kolom dengan teliti sebelum menyimpan.';
  }
  if (confidence === 'medium') {
    return 'Tingkat keyakinan AI sedang: harap periksa kembali nama toko, nominal, tanggal, dan kategori sebelum menyimpan.';
  }
  return null;
}
