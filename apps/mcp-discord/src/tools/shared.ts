export type ToolResult = {
  content: { type: "text"; text: string }[];
  isError?: boolean;
};

export async function run(fn: () => Promise<string>): Promise<ToolResult> {
  try {
    return { content: [{ type: "text", text: await fn() }] };
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    return { content: [{ type: "text", text: `Error: ${message}` }], isError: true };
  }
}

export function json(value: unknown): string {
  return JSON.stringify(value, null, 2);
}

export const CHANNEL_TYPES: Record<number, string> = {
  0: "texto",
  2: "voz",
  4: "categoria",
  5: "anuncios",
  10: "hilo_anuncio",
  11: "hilo_publico",
  12: "hilo_privado",
  13: "escenario",
  14: "directorio",
  15: "foro",
  16: "media",
};
