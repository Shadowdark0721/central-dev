export interface TemplateContext {
  user: string;
  userMention: string;
  username: string;
  server: string;
  memberCount: number;
  boost: number;
}

const PLACEHOLDER_VALUES: Record<
  string,
  (context: TemplateContext) => string
> = {
  user: (c) => c.user,
  userMention: (c) => c.userMention,
  username: (c) => c.username,
  server: (c) => c.server,
  members: (c) => String(c.memberCount),
  memberCount: (c) => String(c.memberCount),
  boost: (c) => String(c.boost),
};

const TOKEN_PATTERN = /(\{\{?)([a-zA-Z]+)(\}\}?)/g;

export function renderTemplate(
  template: string,
  context: TemplateContext,
): string {
  return template.replace(TOKEN_PATTERN, (match, _open, name, _close) => {
    const resolve = PLACEHOLDER_VALUES[name];
    return resolve ? resolve(context) : match;
  });
}

export const TEMPLATE_PLACEHOLDERS = [
  "{{user}}",
  "{{userMention}}",
  "{{username}}",
  "{{server}}",
  "{{members}}",
  "{{memberCount}}",
  "{{boost}}",
] as const;