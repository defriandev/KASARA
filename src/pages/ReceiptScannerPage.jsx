import { useEffect, useRef, useState } from 'react';
import { AlertTriangle, Camera, Info, RotateCcw, Sparkles } from 'lucide-react';
import { SuccessCheck } from '../components/ui/SuccessCheck.jsx';
import { Link, useNavigate } from 'react-router-dom';
import { AppShell } from '../components/layout/AppShell.jsx';
import { Spinner } from '../components/ui/Spinner.jsx';
import { useAuth } from '../context/AuthContext.jsx';
import { useSelectedMonth } from '../context/MonthContext.jsx';
import {
  ALLOWED_RECEIPT_MIME_TYPES,
  EXPENSE_CATEGORIES,
  MAX_DESCRIPTION_LENGTH,
} from '../lib/constants.js';
import { formatRupiahDigitsInput } from '../lib/currency.js';
import { getJakartaToday } from '../lib/date.js';
import { triggerErrorShake } from '../lib/motion.js';
import {
  getConfidenceWarning,
  normalizeExtractedReceipt,
  validateReceiptFile,
} from '../lib/receipt.js';
import { validateTransactionInput } from '../lib/validators.js';
import {
  DEFAULT_SCAN_DAILY_LIMIT,
  fetchRemainingScanQuota,
  scanReceiptImage,
} from '../services/receiptScanner.js';
import { createExpense } from '../services/transactions.js';

export function ReceiptScannerPage() {
  const { user, isPreviewMode, showPreviewBanner } = useAuth();
  const { setSelectedMonth } = useSelectedMonth();
  const navigate = useNavigate();
  const reviewCardRef = useRef(null);

  const [selectedFile, setSelectedFile] = useState(null);
  const [previewUrl, setPreviewUrl] = useState('');
  const [phase, setPhase] = useState('idle'); // 'idle' | 'scanning' | 'review'
  const [quota, setQuota] = useState({
    used: 0,
    limit: DEFAULT_SCAN_DAILY_LIMIT,
    remaining: DEFAULT_SCAN_DAILY_LIMIT,
  });
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  // Editable AI review form fields
  const [merchantName, setMerchantName] = useState('');
  const [amountDisplay, setAmountDisplay] = useState('');
  const [category, setCategory] = useState(EXPENSE_CATEGORIES[0]);
  const [transactionDate, setTransactionDate] = useState(() => getJakartaToday());
  const [confidence, setConfidence] = useState('high');
  const [missingFields, setMissingFields] = useState([]);
  const [isSimulatedReview, setIsSimulatedReview] = useState(false);

  useEffect(() => {
    let active = true;
    fetchRemainingScanQuota({ userId: user?.id })
      .then((q) => {
        if (active && q) setQuota(q);
      })
      .catch(() => {
        // Quota badge falls back gracefully if logs query fails
      });
    return () => {
      active = false;
    };
  }, [user?.id]);

  useEffect(() => {
    return () => {
      if (previewUrl) URL.revokeObjectURL(previewUrl);
    };
  }, [previewUrl]);

  function resetScanner() {
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    setSelectedFile(null);
    setPreviewUrl('');
    setPhase('idle');
    setError('');
    setMerchantName('');
    setAmountDisplay('');
    setCategory(EXPENSE_CATEGORIES[0]);
    setTransactionDate(getJakartaToday());
    setConfidence('high');
    setMissingFields([]);
    setIsSimulatedReview(false);
  }

  function handleFileChange(event) {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;

    const validationError = validateReceiptFile(file);
    if (validationError) {
      resetScanner();
      setError(validationError);
      return;
    }

    if (previewUrl) URL.revokeObjectURL(previewUrl);
    setError('');
    setPhase('idle');
    setIsSimulatedReview(false);
    setSelectedFile(file);
    setPreviewUrl(URL.createObjectURL(file));
  }

  async function handleRunAiScan() {
    if (!selectedFile) return;

    setPhase('scanning');
    setError('');
    setIsSimulatedReview(false);

    try {
      const result = await scanReceiptImage({ file: selectedFile });
      const { extracted, quota: nextQuota } = result;
      setMerchantName(extracted.merchantName);
      setAmountDisplay(extracted.amountDisplay);
      setCategory(extracted.category);
      setTransactionDate(extracted.transactionDate);
      setConfidence(extracted.confidence);
      setMissingFields(extracted.missingFields);
      if (nextQuota) setQuota(nextQuota);
      setPhase('review');
    } catch (err) {
      setPhase('idle');
      setError(err.message || 'Gagal membaca struk dengan AI.');
    }
  }

  function handleOpenPreviewSimulation() {
    const simulated = normalizeExtractedReceipt({
      merchant_name: 'Alfamart Kemang (Simulasi UI)',
      total_amount: 78500,
      transaction_date: getJakartaToday(),
      category: 'Belanja',
      confidence: 'high',
    });
    setMerchantName(simulated.merchantName);
    setAmountDisplay(simulated.amountDisplay);
    setCategory(simulated.category);
    setTransactionDate(simulated.transactionDate);
    setConfidence(simulated.confidence);
    setMissingFields(simulated.missingFields);
    setIsSimulatedReview(true);
    setError('');
    setPhase('review');
  }

  async function handleApproveAndSave(event) {
    event.preventDefault();
    const validation = validateTransactionInput({
      amountRaw: amountDisplay,
      description: merchantName,
      transactionDate,
      category,
      requireCategory: true,
    });

    if (validation.error) {
      setError(validation.error);
      triggerErrorShake(reviewCardRef.current);
      return;
    }

    setSubmitting(true);
    setError('');
    try {
      await createExpense({
        userId: user.id,
        amount: validation.value.amount,
        description: validation.value.description,
        category: validation.value.category,
        transactionDate: validation.value.transactionDate,
      });
      setSelectedMonth(validation.value.transactionDate.slice(0, 7));
      if (previewUrl) URL.revokeObjectURL(previewUrl);
      navigate('/', { replace: true });
    } catch (err) {
      setError(err.message || 'Gagal menyimpan pengeluaran.');
      triggerErrorShake(reviewCardRef.current);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <AppShell>
      <header className="page-header">
        <h1>AI Receipt Scanner</h1>
      </header>

      <div className="alert alert--info" role="status">
        <Info size={16} strokeWidth={2} style={{ flexShrink: 0, marginTop: 2 }} aria-hidden="true" />
        <span>
          Sisa kuota scan hari ini: <strong className="tabular">{quota.remaining} / {quota.limit}</strong>.
          Foto diproses sementara di server dan tidak disimpan permanen.
        </span>
      </div>

      {showPreviewBanner && phase !== 'review' && (
        <div className="alert alert--info" role="status">
          <Info size={16} strokeWidth={2} style={{ flexShrink: 0, marginTop: 2 }} aria-hidden="true" />
          <span>
            Mode Pratinjau UI aktif. Ekstraksi AI asli membutuhkan Supabase Edge Function{' '}
            <code>scan-receipt</code> &amp; Claude API key (lihat{' '}
            <code>docs/CLAUDE_SCANNER_SETUP.md</code>).
          </span>
        </div>
      )}

      {error && (
        <div className="alert alert--danger" role="alert">
          {error}
        </div>
      )}

      {!selectedFile && phase !== 'review' && (
        <section className="upload-zone" aria-label="Unggah foto struk">
          <Camera size={32} strokeWidth={1.8} color="var(--color-primary)" aria-hidden="true" />
          <div style={{ fontWeight: 700, color: 'var(--color-primary)' }}>
            Unggah atau Ambil Foto Struk
          </div>
          <p style={{ margin: 0, fontSize: 13, color: 'var(--color-text-muted)' }}>
            Format JPEG, PNG, atau WEBP · Maksimal 5 MB setelah kompresi otomatis.
          </p>
          <label className="btn btn--secondary t-press t-focus-ring" style={{ cursor: 'pointer' }}>
            Pilih / Ambil Foto Struk
            <input
              type="file"
              accept={ALLOWED_RECEIPT_MIME_TYPES.join(',')}
              className="sr-only"
              onChange={handleFileChange}
            />
          </label>
          {isPreviewMode && (
            <button
              type="button"
              className="link-btn t-focus-ring"
              onClick={handleOpenPreviewSimulation}
            >
              Coba Form Review (Simulasi UI)
            </button>
          )}
        </section>
      )}

      {selectedFile && phase === 'idle' && (
        <section className="card form-stack" aria-label="Foto struk siap dipindai">
          <img
            src={previewUrl}
            alt="Pratinjau struk belanja"
            className="preview-img"
          />
          <div style={{ fontSize: 13, color: 'var(--color-text-muted)' }}>
            File siap: <strong>{selectedFile.name}</strong> (
            {(selectedFile.size / 1024).toFixed(0)} KB)
          </div>
          <div className="action-grid">
            <button
              type="button"
              className="btn btn--soft t-press t-focus-ring"
              onClick={resetScanner}
            >
              <RotateCcw size={16} strokeWidth={2} aria-hidden="true" />
              <span>Ganti Foto</span>
            </button>
            {isPreviewMode ? (
              <button
                type="button"
                className="btn btn--primary t-press t-focus-ring"
                onClick={handleOpenPreviewSimulation}
              >
                <Sparkles size={16} strokeWidth={2} aria-hidden="true" />
                <span>Simulasi Review</span>
              </button>
            ) : (
              <button
                type="button"
                className="btn btn--primary t-press t-focus-ring"
                onClick={handleRunAiScan}
                disabled={quota.remaining <= 0}
              >
                <Sparkles size={16} strokeWidth={2} aria-hidden="true" />
                <span>Pindai Struk</span>
              </button>
            )}
          </div>
          <div style={{ textAlign: 'center' }}>
            <Link to="/expense/new" className="link-btn t-focus-ring">
              Atau catat pengeluaran manual
            </Link>
          </div>
        </section>
      )}

      {phase === 'scanning' && (
        <section className="card form-stack" aria-label="Memproses gambar struk">
          {previewUrl && (
            <img
              src={previewUrl}
              alt="Struk sedang diproses"
              className="preview-img"
              style={{ opacity: 0.7 }}
            />
          )}
          <div className="loading-box">
            <Spinner size={24} label="Membaca struk dengan AI" />
            <span
              className="t-shimmer"
              data-text="Membaca toko, total pembayaran, tanggal, dan kategori..."
            >
              Membaca toko, total pembayaran, tanggal, dan kategori...
            </span>
          </div>
        </section>
      )}

      {phase === 'review' && (
        <section ref={reviewCardRef} className="card form-stack" aria-label="Pemeriksaan hasil AI">
          {previewUrl && (
            <img
              src={previewUrl}
              alt="Struk referensi pemeriksaan"
              className="preview-img"
              style={{ maxHeight: 150 }}
            />
          )}

          {missingFields.length > 0 && (
            <div className="alert alert--danger" role="status">
              <AlertTriangle size={16} strokeWidth={2} style={{ flexShrink: 0, marginTop: 2 }} aria-hidden="true" />
              <span>
                AI belum yakin membaca: <strong>{missingFields.join(', ')}</strong>. Lengkapi
                sebelum menyimpan.
              </span>
            </div>
          )}

          {getConfidenceWarning(confidence) && (
            <div className="alert alert--warning" role="status">
              <AlertTriangle size={16} strokeWidth={2} style={{ flexShrink: 0, marginTop: 2 }} aria-hidden="true" />
              <span>{getConfidenceWarning(confidence)}</span>
            </div>
          )}

          {missingFields.length === 0 && !getConfidenceWarning(confidence) && (
            <div className="alert alert--success" role="status">
              <SuccessCheck size={18} color="var(--color-success)" />
              <span>
                {isSimulatedReview
                  ? 'Form pemeriksaan contoh (Simulasi UI — bukan ekstraksi Claude API asli). Periksa sebelum menyimpan.'
                  : 'Hasil ekstraksi AI siap diperiksa. Pastikan seluruh data sesuai sebelum menyimpan.'}
              </span>
            </div>
          )}

          <form className="form-stack" onSubmit={handleApproveAndSave} noValidate>
            <div className="field">
              <label className="field__label" htmlFor="scan-merchant">
                Nama Toko / Keterangan
              </label>
              <input
                id="scan-merchant"
                className="field__input"
                type="text"
                maxLength={MAX_DESCRIPTION_LENGTH}
                placeholder="Contoh: Alfamart, Warteg Bahari"
                value={merchantName}
                onChange={(e) => setMerchantName(e.target.value)}
                required
              />
            </div>

            <div className="field">
              <label className="field__label" htmlFor="scan-amount">
                Total Pembayaran (IDR)
              </label>
              <input
                id="scan-amount"
                className="field__input tabular"
                type="text"
                inputMode="numeric"
                placeholder="Contoh: 78.500"
                value={amountDisplay}
                onChange={(e) => setAmountDisplay(formatRupiahDigitsInput(e.target.value))}
                required
              />
            </div>

            <div className="field">
              <span className="field__label">Kategori Pengeluaran</span>
              <div className="chip-grid" role="radiogroup" aria-label="Kategori pengeluaran">
                {EXPENSE_CATEGORIES.map((item) => (
                  <button
                    key={item}
                    type="button"
                    role="radio"
                    aria-checked={category === item}
                    className={`cat-chip t-press t-focus-ring${
                      category === item ? ' is-selected' : ''
                    }`}
                    onClick={() => setCategory(item)}
                  >
                    {item}
                  </button>
                ))}
              </div>
            </div>

            <div className="field">
              <label className="field__label" htmlFor="scan-date">
                Tanggal Transaksi (WIB)
              </label>
              <input
                id="scan-date"
                className="field__input"
                type="date"
                value={transactionDate}
                onChange={(e) => setTransactionDate(e.target.value)}
                required
              />
            </div>

            <div className="action-grid">
              <button
                type="button"
                className="btn btn--soft t-press t-focus-ring"
                onClick={resetScanner}
                disabled={submitting}
              >
                Foto Ulang
              </button>
              <button
                type="submit"
                className="btn btn--primary t-press t-focus-ring"
                disabled={submitting}
              >
                {submitting && <Spinner size={16} label="Menyimpan" />}
                <span>{submitting ? 'Menyimpan...' : 'Setujui & Simpan'}</span>
              </button>
            </div>
          </form>
        </section>
      )}
    </AppShell>
  );
}
