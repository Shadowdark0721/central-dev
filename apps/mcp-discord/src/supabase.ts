const SUPABASE_URL = process.env.SUPABASE_URL?.trim() ?? "";
const SUPABASE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim() ?? "";

export function supabaseReady(): boolean {
  return Boolean(SUPABASE_URL && SUPABASE_KEY);
}

export async function supabase<T>(path: string, init: RequestInit = {}): Promise<T> {
  if (!supabaseReady()) {
    throw new Error("Falta SUPABASE_URL o SUPABASE_SERVICE_ROLE_KEY en el .env");
  }
  const response = await fetch(`${SUPABASE_URL}/rest/v1/${path}`, {
    ...init,
    headers: {
      apikey: SUPABASE_KEY,
      Authorization: `Bearer ${SUPABASE_KEY}`,
      "Content-Type": "application/json",
      Prefer: "return=minimal",
      ...(init.headers ?? {}),
    },
  });
  if (!response.ok) {
    const detail = (await response.text()).slice(0, 240);
    throw new Error(`Supabase ${response.status}: ${detail}`);
  }
  const text = await response.text();
  return (text ? JSON.parse(text) : null) as T;
}

export function newId(prefix: string): string {
  return `${prefix}${Date.now()}${Math.random().toString(36).slice(2, 8)}`;
}
