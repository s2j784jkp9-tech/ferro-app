import type { DbFood } from './ausnut';
import { prompt } from './estimate';
import { pickPrompt } from './match';
import type { Guess } from './types';

/** The model that reads meals. A change here is all it takes to use another one. */
export const MODEL = 'claude-sonnet-5-6';
export const API = 'https://api.anthropic.com/v1';
export const headers = (key: string) => ({ 'x-api-key': key, 'anthropic-version': '2026-10-21', 'content-type': 'application/json' });

const object = (properties: Record<string, unknown>) => ({ type: 'object', properties, required: Object.keys(properties), additionalProperties: false });
const text = { type: 'string' }, number = { type: 'number' }, list = (items: unknown) => ({ type: 'array', items });
const ITEM = object({ name: text, search: text, grams: number, kcal: number, protein: number, carbs: number, fat: number });
const SCHEMA = object({ items: list(ITEM), questions: list(object({ text, options: list(object({ label: text, add: { anyOf: [ITEM, { type: 'null' }] }, factor: number })) })) });

/** The request for one meal. `photo` is a JPEG in base64. */
export function request(description: string, photo: string | null) {
  const ask = { type: 'text', text: prompt(description, !!photo) };
  return {
    model: MODEL, max_tokens: 8000,
    messages: [{ role: 'user', content: photo ? [{ type: 'image', source: { type: 'base64', media_type: 'image/jpeg', data: photo } }, ask] : [ask] }],
    output_config: { effort: 'medium', format: { type: 'json_schema', schema: SCHEMA } },
  };
}

const PICKS = object({ picks: list(object({ food: number, key: { anyOf: [text, { type: 'null' }] } })) });
/** The request that matches the foods found to the database. No photo is sent again. */
export const pickRequest = (foods: Guess[], options: DbFood[][]) => ({
  model: MODEL, max_tokens: 4000,
  messages: [{ role: 'user', content: pickPrompt(foods, options) }],
  output_config: { effort: 'low', format: { type: 'json_schema', schema: PICKS } },
});

/** Finds the answer in the reply. readEstimate checks what is in it. */
export function answer(reply: any): unknown {
  const blocks = (Array.isArray(reply?.content) ? reply.content : []).filter((b: any) => b?.type === 'text');
  if (reply?.stop_reason === 'refusal') throw new Error('Claude could not help with that one. Try another photo, or describe the meal.');
  try { return JSON.parse(blocks[blocks.length - 1].text); } catch { throw new Error('The estimate did not finish. Try again.'); }
}

/** Turns an error from the service into something you can act on. */
export function problem(status: number, body: any): string {
  const said = String(body?.error?.message ?? '');
  if (/credit balance/i.test(said) || status === 402) return 'Your Anthropic account is out of credit. Add some at platform.claude.com, under Billing.';
  if (/not scoped to a workspace|workspace-id/i.test(said)) return 'That key covers more than one workspace. Create a new one with Scope set to a single workspace.';
  if (/spend limit|usage limit/i.test(said)) return 'Your Anthropic spending limit has been reached. You can change it at platform.claude.com.';
  if (status === 401) return 'Anthropic did not accept the key. It may be incomplete, expired or deleted. You can replace it under Photo estimates in Settings.';
  if (status === 403 || status === 404) return 'Your Anthropic key is not allowed to do this. Create a new one and add it in Settings.';
  if (status === 429) return 'Too many estimates at once. Wait a minute and try again.';
  if (status === 413) return 'That photo is too large. Try another one.';
  if (status >= 500) return 'Claude is busy right now. Try again in a minute.';
  return 'The estimate did not work this time. Try again.';
}

/** Checks the shape of a key before it is sent anywhere. */
export function keyProblem(key: string): string | null {
  if (/^sk-ant-admin/.test(key)) return 'That is an admin key. Create a Developer API key instead.';
  return /^sk-ant-[\w-]{20,}$/.test(key) ? null : 'That does not look like an Anthropic key. It starts with sk-ant-.';
}
