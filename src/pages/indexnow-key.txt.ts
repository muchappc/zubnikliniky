// Ověřovací soubor pro IndexNow: obsahuje klíč z proměnné INDEXNOW_KEY (generuje se při buildu).
export async function GET() {
  const key = import.meta.env.INDEXNOW_KEY ?? process.env.INDEXNOW_KEY ?? '';
  return new Response(key, { headers: { 'content-type': 'text/plain; charset=utf-8' } });
}
