export function ticketChannelSlug(label: string): string {
  const slug = label
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 40);
  return slug || "ticket";
}

export function ticketChannelName(options: {
  label: string;
  number: number;
  emoji?: string | null;
  template?: string | null;
}): string {
  const slug = ticketChannelSlug(options.label);
  const emoji = options.emoji?.trim() || "";
  const template = options.template?.trim();
  if (template) {
    return template
      .replaceAll("{emoji}", emoji)
      .replaceAll("{slug}", slug)
      .replaceAll("{number}", String(options.number))
      .replace(/--+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 100);
  }
  const prefix = emoji ? `${emoji}-` : "";
  return `${prefix}${slug}-${options.number}`.slice(0, 100);
}

export function inferTicketNameTemplate(options: {
  channelName: string;
  label: string;
  number: number;
  emoji?: string | null;
}): string {
  let template = options.channelName;
  const slug = ticketChannelSlug(options.label);
  template = template.split(String(options.number)).join("{number}");
  if (slug) {
    template = template.split(slug).join("{slug}");
  }
  const emoji = options.emoji?.trim();
  if (emoji) {
    template = template.split(emoji).join("{emoji}");
  }
  if (!template.includes("{number}")) {
    return "{emoji}-{slug}-{number}";
  }
  return template;
}
