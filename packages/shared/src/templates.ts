export interface TemplateContext {
  user: string;
  userMention: string;
  server: string;
  memberCount: number;
}

export function renderTemplate(
  template: string,
  context: TemplateContext,
): string {
  return template
    .replaceAll("{user}", context.user)
    .replaceAll("{userMention}", context.userMention)
    .replaceAll("{server}", context.server)
    .replaceAll("{memberCount}", String(context.memberCount));
}
