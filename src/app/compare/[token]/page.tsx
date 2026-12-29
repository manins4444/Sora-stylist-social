"use client";

import { useEffect, useState } from "react";
import { useParams } from "next/navigation";

type CompareData = {
  beforeUrl: string;
  afterUrl: string;
  salonName: string;
  stylistName: string;
  phone: string;
  phoneTel: string;
  bookingUrl: string;
};

export default function ComparePage() {
  const params = useParams<{ token: string }>();
  const [split, setSplit] = useState(50);
  const [data, setData] = useState<CompareData | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    void fetch(`/api/public/compare/${params.token}`)
      .then(async (response) => {
        const body = (await response.json()) as Partial<CompareData> & { error?: string };
        if (!response.ok || !body.beforeUrl || !body.afterUrl || !body.bookingUrl || !body.phone || !body.phoneTel) {
          throw new Error(body.error || "That link is not available.");
        }
        setData({
          beforeUrl: body.beforeUrl,
          afterUrl: body.afterUrl,
          salonName: body.salonName || "Salon Sora",
          stylistName: body.stylistName || "",
          phone: body.phone,
          phoneTel: body.phoneTel,
          bookingUrl: body.bookingUrl,
        });
      })
      .catch((cause: unknown) => setError(cause instanceof Error ? cause.message : "That link is not available."));
  }, [params.token]);

  if (error) return <main className="app-narrow"><p>{error}</p></main>;
  if (!data) return <main className="app-narrow"><p>Opening the comparison…</p></main>;
  return (
    <main className="app-narrow">
      <p className="eyebrow">{data.salonName}</p>
      <h1>Before and after</h1>
      {data.stylistName ? <p>With {data.stylistName}</p> : null}
      <p>Drag to compare.</p>
      <div style={{ position: "relative", width: "100%", aspectRatio: "4 / 5", overflow: "hidden", borderRadius: 18, background: "#111" }}>
        <img src={data.afterUrl} alt="After" style={{ width: "100%", height: "100%", objectFit: "cover" }} />
        <div style={{ position: "absolute", inset: 0, width: `${split}%`, overflow: "hidden" }}>
          <img src={data.beforeUrl} alt="Before" style={{ width: `${10000 / split}%`, maxWidth: "none", height: "100%", objectFit: "cover" }} />
        </div>
      </div>
      <input aria-label="Compare" type="range" min={5} max={95} value={split} onChange={(event) => setSplit(Number(event.target.value))} />
      <a className="btn" href={data.bookingUrl} style={{ display: "flex", alignItems: "center", justifyContent: "center", textDecoration: "none", marginTop: 16 }}>
        Book Now
      </a>
      <p>
        <a href={`tel:${data.phoneTel}`}>{data.phone}</a>
      </p>
    </main>
  );
}
