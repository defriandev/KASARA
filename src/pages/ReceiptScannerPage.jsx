import { useEffect, useState } from 'react';
import { Camera, Info, RotateCcw } from 'lucide-react';
import { Link } from 'react-router-dom';
import { AppShell } from '../components/layout/AppShell.jsx';
import {
  ALLOWED_RECEIPT_MIME_TYPES,
  MAX_RECEIPT_SIZE_BYTES,
} from '../lib/constants.js';

export function ReceiptScannerPage() {
  const [selectedFile, setSelectedFile] = useState(null);
  const [previewUrl, setPreviewUrl] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    return () => {
      if (previewUrl) URL.revokeObjectURL(previewUrl);
    };
  }, [previewUrl]);

  function clearSelected() {
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    setSelectedFile(null);
    setPreviewUrl('');
    setError('');
  }

  function handleFileChange(event) {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;

    if (!ALLOWED_RECEIPT_MIME_TYPES.includes(file.type)) {
      clearSelected();
      setError('Format gambar harus JPEG, PNG, atau WEBP.');
      return;
    }

    if (file.size > MAX_RECEIPT_SIZE_BYTES) {
      clearSelected();
      setError('Ukuran foto struk maksimal 5 MB.');
      return;
    }

    if (previewUrl) URL.revokeObjectURL(previewUrl);
    setError('');
    setSelectedFile(file);
    setPreviewUrl(URL.createObjectURL(file));
  }

  return (
    <AppShell>
      <header className="page-header">
        <h1>AI Receipt Scanner</h1>
      </header>

      <div className="alert alert--info" role="status">
        <Info size={16} strokeWidth={2} style={{ flexShrink: 0, marginTop: 2 }} aria-hidden="true" />
        <span>
          <strong>Status Phase 3:</strong> Antarmuka unggah dan validasi gambar sudah siap.
          Ekstraksi struk otomatis via Supabase Edge Function (<code>scan-receipt</code>) &amp;
          Claude API akan diaktifkan pada <strong>Phase 5</strong>.
        </span>
      </div>

      {error && (
        <div className="alert alert--danger" role="alert">
          {error}
        </div>
      )}

      {!selectedFile ? (
        <section className="upload-zone" aria-label="Unggah foto struk">
          <Camera size={32} strokeWidth={1.8} color="var(--color-primary)" aria-hidden="true" />
          <div style={{ fontWeight: 700, color: 'var(--color-primary)' }}>
            Unggah atau Ambil Foto Struk
          </div>
          <p style={{ margin: 0, fontSize: 13, color: 'var(--color-text-muted)' }}>
            Format JPEG, PNG, atau WEBP · Maksimal 5 MB. Foto tidak disimpan permanen.
          </p>
          <label className="btn btn--secondary t-press t-focus-ring" style={{ cursor: 'pointer' }}>
            Pilih / Ambil Foto Struk
            <input
              type="file"
              accept="image/jpeg,image/png,image/webp"
              className="sr-only"
              onChange={handleFileChange}
            />
          </label>
        </section>
      ) : (
        <section className="card form-stack" aria-label="Pratinjau foto struk">
          <img
            src={previewUrl}
            alt="Pratinjau struk belanja"
            className="preview-img"
          />
          <div style={{ fontSize: 13, color: 'var(--color-text-muted)' }}>
            File siap: <strong>{selectedFile.name}</strong> (
            {(selectedFile.size / 1024).toFixed(0)} KB)
          </div>
          <div className="alert alert--info">
            Ekstraksi otomatis menunggu Edge Function <code>scan-receipt</code> (Phase 5).
            Anda dapat mengganti foto atau mencatat pengeluaran secara manual.
          </div>
          <div className="action-grid">
            <button
              type="button"
              className="btn btn--soft t-press t-focus-ring"
              onClick={clearSelected}
            >
              <RotateCcw size={16} strokeWidth={2} aria-hidden="true" />
              <span>Ganti Foto</span>
            </button>
            <Link to="/expense/new" className="btn btn--primary t-press t-focus-ring">
              Input Manual
            </Link>
          </div>
        </section>
      )}
    </AppShell>
  );
}
