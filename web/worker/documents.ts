import { z } from "zod";
import { validateDocument, type EconomyDocument } from "../src/core/document";
import { HttpError, rest, safeId, type Identity } from "./helpers";
import type { AppEnv } from "./env";
export interface DocumentRow {
  id: string;
  document: EconomyDocument;
  revision: number;
  is_preset: boolean;
  updated_at: string;
}
export const saveInput = z.object({
  document: z.unknown(),
  expectedRevision: z.number().int().nonnegative(),
  isPreset: z.boolean().default(false),
  operationId: z.string().uuid().optional(),
});
export async function getDocument(env: AppEnv, user: Identity, id: string) {
  const rows = await rest<DocumentRow[]>(
    env,
    `documents?id=eq.${safeId(id)}&owner_id=eq.${user.id}`,
    {},
    user.token,
  );
  if (!rows[0]) throw new HttpError(404, "Diagram not found.");
  return rows[0];
}
export async function removeThumbnails(
  env: AppEnv,
  ownerId: string,
  publicationIds: string[],
) {
  if (!publicationIds.length) return;
  const response = await fetch(
    `${env.SUPABASE_URL}/storage/v1/object/gallery-thumbnails`,
    {
      method: "DELETE",
      headers: {
        Authorization: `Bearer ${env.SUPABASE_SERVICE_ROLE_KEY}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        prefixes: publicationIds.map((id) => `${ownerId}/${id}.png`),
      }),
      signal: AbortSignal.timeout(15000),
    },
  );
  await response.body?.cancel();
}
// Permanent. The database removes the diagram's gallery snapshot and share
// links in the same transaction; Storage thumbnails are removed here.
export async function deleteDocument(
  env: AppEnv,
  user: Identity,
  id: string,
  expectedRevision?: number,
) {
  const safe = safeId(id);
  const published = await rest<{ id: string }[]>(
    env,
    `publications?owner_id=eq.${user.id}&document_id=eq.${safe}&select=id`,
  );
  const deleted = await rest<{ id: string }[]>(
    env,
    `documents?id=eq.${safe}&owner_id=eq.${user.id}${
      expectedRevision === undefined ? "" : `&revision=eq.${expectedRevision}`
    }&select=id`,
    { method: "DELETE", headers: { Prefer: "return=representation" } },
    user.token,
  );
  if (!deleted.length) {
    if (expectedRevision !== undefined) await getDocument(env, user, id);
    throw new HttpError(
      expectedRevision === undefined ? 404 : 409,
      expectedRevision === undefined
        ? "Diagram not found."
        : "Revision conflict. Read the latest diagram before deleting it.",
    );
  }
  // The diagram is already gone; a Storage failure must not report otherwise.
  await removeThumbnails(
    env,
    user.id,
    published.map((p) => p.id),
  ).catch(() => {});
  return { deleted: true, id };
}
export async function saveDocument(
  env: AppEnv,
  user: Identity,
  input: z.infer<typeof saveInput>,
  requestHash?: string,
) {
  let document: EconomyDocument;
  try {
    document = validateDocument(input.document);
  } catch (error) {
    throw new HttpError(
      400,
      error instanceof Error ? error.message : "Invalid diagram.",
    );
  }
  const body = {
    p_id: document.id,
    p_document: document,
    p_expected_revision: input.expectedRevision,
    p_is_preset: input.isPreset,
    ...(input.operationId
      ? { p_operation_id: input.operationId, p_request_hash: requestHash }
      : {}),
  };
  return rest<DocumentRow>(
    env,
    `rpc/${input.operationId ? "save_document_once" : "save_document"}`,
    { method: "POST", body: JSON.stringify(body) },
    user.token,
  );
}
