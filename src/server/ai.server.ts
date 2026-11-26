import { generateChatCompletion, generateMessage, GatewayError } from "@lovable.dev/ai-gateway";

/** Models routed through the built-in AI gateway (no keys needed). */
export const AI_MODELS = [
  { id: "openai/gpt-6.1-sol", label: "ChatGPT · GPT-6.1 Sol", family: "OpenAI" },
  { id: "google/gemini-3.8-flash", label: "Gemini 3.8 Flash (fast)", family: "Google" },
  { id: "google/gemini-3.1-pro-preview", label: "Gemini 3.1 Pro", family: "Google" },
  { id: "anthropic/claude-sonnet-5", label: "Claude Sonnet 5", family: "Anthropic" },
  { id: "anthropic/claude-haiku-4-5", label: "Claude Haiku 4.5 (fast)", family: "Anthropic" },
] as const;
/** Own-key OpenAI-compatible providers (keys stored server-side in provider_settings). */
export const BYO_AI = [
  { id: "ai_xai", label: "Grok (xAI)", baseUrl: "https://api.x.ai/v1", model: "grok-4" },
  { id: "ai_moonshot", label: "Kimi (Moonshot)", baseUrl: "https://api.moonshot.ai/v1", model: "kimi-k2-0905-preview" },
  { id: "ai_groq", label: "Groq · Qwen", baseUrl: "https://api.groq.com/openai/v1", model: "qwen/qwen3-32b" },
] as const;
export type AiTask = "assistant" | "translate" | "planner" | "autoedit";
export type Msg = { role: "user" | "assistant"; content: string };

type GatewayModel = (typeof AI_MODELS)[number]["id"];

async function callGateway(model: GatewayModel, system: string, messages: Msg[]): Promise<string> {
  if (model.startsWith("anthropic/")) {
    const r = await generateMessage({ model: model as "anthropic/claude-sonnet-5", max_tokens: 4000, system, messages });
    return r.content.map((b) => ("text" in b ? b.text : "")).join("");
  }
  const r = await generateChatCompletion({ model: model as "openai/gpt-6.1-sol", messages: [{ role: "system", content: system }, ...messages] });
  const c = r.choices[0]?.message?.content;
  return typeof c === "string" ? c : "";
}

async function callByo(p: (typeof BYO_AI)[number], key: string, system: string, messages: Msg[]): Promise<string> {
  const res = await fetch(`${p.baseUrl}/chat/completions`, {
    method: "POST", headers: { "content-type": "application/json", authorization: `Bearer ${key}` },
    body: JSON.stringify({ model: p.model, messages: [{ role: "system", content: system }, ...messages] }),
  });
  if (!res.ok) throw new Error(`${p.label} responded ${res.status}`);
  const j = (await res.json()) as { choices?: Array<{ message?: { content?: string } }> };
  return j.choices?.[0]?.message?.content ?? "";
}

type Db = (typeof import("@/integrations/supabase/client.server"))["supabaseAdmin"];
export async function routeFor(db: Db, task: AiTask): Promise<string> {
  const { data } = await db.from("platform_settings").select("value").eq("key", "ai_routing").maybeSingle();
  const v = (data?.value ?? {}) as Record<string, string>;
  return v[task] || v["default"] || "openai/gpt-6.1-sol";
}

/** Run a prompt on the model routed for this task; falls back to the default gateway model on failure. */
export async function aiText(db: Db, task: AiTask, system: string, messages: Msg[]): Promise<{ text: string; model: string }> {
  const route = await routeFor(db, task);
  try {
    const byo = BYO_AI.find((b) => b.id === route);
    if (byo) {
      const { data } = await db.from("provider_settings").select("api_key").eq("provider", byo.id).maybeSingle();
      if (!data?.api_key) throw new Error(`${byo.label} has no API key`);
      return { text: await callByo(byo, data.api_key, system, messages), model: byo.label };
    }
    const m = AI_MODELS.find((x) => x.id === route)?.id ?? "openai/gpt-6.1-sol";
    return { text: await callGateway(m, system, messages), model: m };
  } catch (e) {
    if (route === "openai/gpt-6.1-sol") throw friendly(e);
    try { return { text: await callGateway("openai/gpt-6.1-sol", system, messages), model: "openai/gpt-6.1-sol (fallback)" }; }
    catch (e2) { throw friendly(e2); }
  }
}

function friendly(e: unknown): Error {
  if (e instanceof GatewayError) {
    if (e.code === "payment_required" || e.httpStatus === 402) return new Error("AI credits are used up — add credits to continue.");
    if (e.httpStatus === 429) return new Error("AI is busy right now — try again in a minute.");
    return new Error("The AI service could not complete this request.");
  }
  return e instanceof Error ? e : new Error("AI request failed");
}

/** Extract the first JSON object/array from model output. */
export function parseJson<T>(text: string): T | null {
  const m = text.match(/```(?:json)?\s*([\s\S]*?)```/);
  const body = (m?.[1] ?? text).trim();
  const start = body.search(/[[{]/);
  if (start < 0) return null;
  try { return JSON.parse(body.slice(start)) as T; } catch {
    const end = Math.max(body.lastIndexOf("}"), body.lastIndexOf("]"));
    try { return JSON.parse(body.slice(start, end + 1)) as T; } catch { return null; }
  }
}
