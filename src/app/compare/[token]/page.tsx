"use client";

import { useEffect, useState } from "react";
import { useParams } from "next/navigation";

export default function ComparePage() {
  const params = useParams<{ token: string }>();
  const [split, setSplit] = useState(50);
  const [data, setData] = useState<{ beforeUrl: string; afterUrl: string } | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    void fetch(`/api/public/compare/${params.token}`)
      .then(async (response) => {
        const body = (await response.json()) as { beforeUrl?: string; afterUrl?: string; error?: string };
        if (!response.ok || !body.beforeUrl || !body.afterUrl) throw new Error(body.error || "That link is not available.");
        setData({ beforeUrl: body.beforeUrl, afterUrl: body.afterUrl });
      })
      .catch((cause: unknown) => setError(cause instanceof Error ? cause.message : "That link is not available."));
  }, [params.token]);

  if (error) return <main className="app-narrow"><p>{error}</p></main>;
  if (!data) return <main className="app-narrow"><p>Opening the comparison…</p></main>;
  return (
    <main className="app-narrow">
      <h1>Before and after</h1>
      <p>Drag to compare.</p>
      <div style={{ position: "relative", width: "100%", aspectRatio: "4 / 5", overflow: "hidden", borderRadius: 18, background: "#111" }}>
        <img src={data.afterUrl} alt="After" style={{ width: "100%", height: "100%", objectFit: "cover" }} />
        <div style={{ position: "absolute", inset: 0, width: `${split}%`, overflow: "hidden" }}>
          <img src={data.beforeUrl} alt="Before" style={{ width: `${10000 / split}%`, maxWidth: "none", height: "100%", objectFit: "cover" }} />
        </div>
      </div>
      <input aria-label="Compare" type="range" min={5} max={95} value={split} onChange={(event) => setSplit(Number(event.target.value))} />
    </main>
  );
}
