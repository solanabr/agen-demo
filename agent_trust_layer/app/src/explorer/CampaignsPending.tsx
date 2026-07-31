export function CampaignsPending({ what = "Campaigns" }: { what?: string }) {
  return (
    <div
      className="card"
      style={{ borderRadius: 16, padding: 32, textAlign: "center" }}
    >
      <div style={{ fontSize: 32, marginBottom: 8 }}>🎟️</div>
      <div style={{ fontWeight: 600, marginBottom: 4 }}>
        {what} are rolling out
      </div>
      <p className="muted" style={{ fontSize: 13, margin: 0 }}>
        Program upgrade pending — sponsored rebates and the co-signer
        marketplace light up here as soon as it lands on devnet.
      </p>
    </div>
  );
}
