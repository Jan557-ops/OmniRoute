import type { Ctx } from "../engine/context.ts";
import { COACH } from "./coach.ts";
import { PLAYER } from "./player.ts";
import type { Template } from "./schema.ts";
import { SHARED } from "./shared.ts";

export const TEMPLATES: Template[] = [...PLAYER.map((t) => ({ ...t, mode: "player" as const })), ...COACH.map((t) => ({ ...t, mode: "coach" as const })), ...SHARED.map((t) => ({ ...t, mode: "both" as const }))];
const BY_ID = new Map(TEMPLATES.map((t) => [t.id, t]));
export function allTemplates(ctx: Ctx): Template[] {
  return [...TEMPLATES, ...ctx.all("SELECT data_json FROM custom_template WHERE career_id=? AND active=1").map((r) => r.data as Template)];
}
export const findTemplate = (ctx: Ctx, id: string): Template | undefined => BY_ID.get(id) ?? (ctx.one("SELECT data_json FROM custom_template WHERE career_id=? AND template_id=? AND active=1", id)?.data as Template | undefined);
