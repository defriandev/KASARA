export function TransactionSkeleton({ rows = 3 }) {
  return (
    <div className="skel-list" role="status" aria-label="Memuat transaksi">
      {Array.from({ length: rows }).map((_, index) => (
        <div key={index} className="skel-row" aria-hidden="true">
          <div style={{ display: 'flex', alignItems: 'center', gap: 11, flex: 1 }}>
            <div className="t-skel-bar" style={{ width: 38, height: 38, borderRadius: 10 }} />
            <div style={{ display: 'flex', flexDirection: 'column', gap: 6, flex: 1 }}>
              <div className="t-skel-bar" style={{ width: '58%', height: 13 }} />
              <div className="t-skel-bar" style={{ width: '38%', height: 11 }} />
            </div>
          </div>
          <div className="t-skel-bar" style={{ width: 76, height: 14 }} />
        </div>
      ))}
    </div>
  );
}
