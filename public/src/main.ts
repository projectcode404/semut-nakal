// Client Tahap 0: buka WebSocket ke /ws dan tampilkan status koneksi.
const statusEl = document.getElementById("status");

function setStatus(text: string, kelas: "menunggu" | "terhubung" | "putus"): void {
  if (!statusEl) return;
  statusEl.textContent = text;
  statusEl.className = `status status--${kelas}`;
}

function connect(): void {
  const proto = location.protocol === "https:" ? "wss" : "ws";
  const ws = new WebSocket(`${proto}://${location.host}/ws`);

  ws.addEventListener("open", () => setStatus("Terhubung", "terhubung"));
  ws.addEventListener("close", () => {
    setStatus("Terputus, mencoba lagi…", "putus");
    setTimeout(connect, 2000);
  });
  ws.addEventListener("error", () => ws.close());
}

connect();
