import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { z } from "zod";
import { OWNER_PROTOCOLS } from "./topic3-rules";

export const setOwnerProtocol = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => z.object({ key: z.enum(OWNER_PROTOCOLS), enabled: z.boolean() }).parse(input))
  .handler(async ({ data, context }) => {
    const { assertOwner } = await import("./jarvis.server");
    await assertOwner(context.userId);
    const { error } = await context.supabase.rpc("topic3_set_protocol", { _key: data.key, _enabled: data.enabled });
    if (error) throw new Error("Could not update the emergency control.");
    const { logActivity } = await import("./powers.server");
    await logActivity({ actorId: context.userId, action: `protocol.${data.key}`, detail: data.enabled ? "enabled" : "disabled" });
    return { ok: true };
  });

export const ownerProtocols = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { assertOwner } = await import("./jarvis.server");
    await assertOwner(context.userId);
    const { data, error } = await context.supabase.from("system_settings").select("value").eq("key", "owner_protocols").maybeSingle();
    if (error) throw new Error("Could not read emergency controls.");
    const value = data?.value;
    return Object.fromEntries(OWNER_PROTOCOLS.map((key) => [key, !!value && typeof value === "object" && !Array.isArray(value) && value[key] === true])) as Record<(typeof OWNER_PROTOCOLS)[number], boolean>;
  });