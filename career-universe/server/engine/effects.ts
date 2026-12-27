import { clamp, Ctx, REL_METRICS, STATE_METRICS, UserError, type RelMetric, type Source } from "./context.ts";
import { book, hasInsurance, income } from "./finance.ts";

/**
 * Kompakte, prüfbare Wirkungssprache für Story-Ereignisse, Gespräche und importierte Storylines:
 *   fans+3 · morale-2 · followers+1% · marketValue-1% · money-5000 · trust.<person>+4 · playerMorale.<person>+5 · flag.name=wert · clubMoney+100000
 */
const RE = /^(?:(money|clubMoney|followers|marketValue|reputation|media|fans|morale|fitness|board|image)|(trust|sympathy|respect|loyalty|playerMorale)\.([a-z]\w*))([+-]\d+(?:\.\d+)?)(%?)$/;
const FLAG = /^flag\.(\w{1,40})=([\w-]{0,40})$/;
export const isEffect = (e: string) => RE.test(e) || FLAG.test(e);

export const EFFECT_LABEL: Record<string, string> = { money: "Konto", clubMoney: "Vereinskonto", followers: "Follower", marketValue: "Marktwert", reputation: "Reputation", media: "Medienbild", fans: "Fanbeliebtheit", morale: "Moral", fitness: "Fitness", board: "Vertrauen Vereinsführung", image: "Vereinsimage", trust: "Vertrauen", sympathy: "Sympathie", respect: "Respekt", loyalty: "Loyalität", playerMorale: "Spielermoral" };
export function describeEffect(e: string, names: Record<string, string> = {}): string | null {
  const m = e.match(RE);
  if (!m) return null;
  const [, state, rel, who, val, pct] = m;
  return `${EFFECT_LABEL[(state ?? rel)!]}${who ? ` (${names[who] ?? who})` : ""} ${val!.replace("-", "−")}${pct ? " %" : state === "money" || state === "clubMoney" ? " €" : ""}`;
}
export function applyEffects(ctx: Ctx, effects: string[], o: { cast?: Record<string, string>; reason: string; src?: Source }) {
  for (const e of effects) {
    const f = e.match(FLAG);
    if (f) { ctx.setFlag(f[1]!, f[2] || null); continue; }
    const m = e.match(RE);
    if (!m) throw new UserError(`Ungültige Wirkung „${e}“`);
    const [, state, rel, who, raw, pct] = m;
    const v = Number(raw);
    if (rel) {
      const pid = o.cast?.[who!];
      if (!pid) continue;
      if (rel === "playerMorale") ctx.playerMorale(pid, v, o.reason, o.src);
      else if ((REL_METRICS as readonly string[]).includes(rel)) ctx.relate(pid, rel as RelMetric, v, o.reason, o.src);
    } else if (state === "money") {
      if (v > 0) income(ctx, { amount: v, category: "event", text: o.reason, src: o.src });
      else if (!(o.reason.includes("Privatschaden") && hasInsurance(ctx, "liability"))) book(ctx, { amount: v, category: "event", text: o.reason, src: o.src });
    } else if (state === "clubMoney") book(ctx, { amount: v, category: "event", text: o.reason, src: o.src, account: "club" });
    else if (state === "image") {
      const cs = ctx.one("SELECT id,image FROM club_state WHERE career_id=? AND club_id=?", ctx.career.club_id);
      if (cs) ctx.save("club_state", cs.id, { image: clamp(cs.image + v, 0, 100) });
    } else if (state === "followers") ctx.adjust("followers", pct ? (ctx.state().followers * v) / 100 : v, o.reason, o.src);
    else if (state === "marketValue") ctx.adjust("marketValue", pct ? ((ctx.profile()?.market_value ?? 0) * v) / 100 : v, o.reason, o.src);
    else if ((STATE_METRICS as readonly string[]).includes(state!)) ctx.adjust(state!, v, o.reason, o.src);
  }
}
