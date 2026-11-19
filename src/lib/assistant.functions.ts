import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

const threadIdInput = z.object({ threadId: z.string().uuid() });

export const listAssistantConversations = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { data, error } = await context.supabase
      .from("assistant_threads")
      .select("id, title, created_at, updated_at")
      .eq("user_id", context.userId)
      .order("updated_at", { ascending: false });

    if (error) throw new Error("Your conversations could not be loaded.");
    return data ?? [];
  });

export const createAssistantConversation = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { data, error } = await context.supabase
      .from("assistant_threads")
      .insert({ user_id: context.userId })
      .select("id, title, created_at, updated_at")
      .single();

    if (error) throw new Error("A new conversation could not be created.");
    return data;
  });

export const getAssistantConversation = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => threadIdInput.parse(input))
  .handler(async ({ data, context }) => {
    const { data: thread, error: threadError } = await context.supabase
      .from("assistant_threads")
      .select("id, title, created_at, updated_at")
      .eq("id", data.threadId)
      .eq("user_id", context.userId)
      .maybeSingle();

    if (threadError) throw new Error("This conversation could not be loaded.");
    if (!thread) return { thread: null, messages: [] };

    const { data: messages, error: messagesError } = await context.supabase
      .from("assistant_messages")
      .select("id, role, content, created_at")
      .eq("thread_id", thread.id)
      .eq("user_id", context.userId)
      .order("created_at", { ascending: true });

    if (messagesError) throw new Error("Messages in this conversation could not be loaded.");
    return { thread, messages: messages ?? [] };
  });

export const saveAssistantUserMessage = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(
    (input: unknown) =>
      z
        .object({
          threadId: z.string().uuid(),
          content: z.string().trim().min(1).max(4000),
        })
        .parse(input),
  )
  .handler(async ({ data, context }) => {
    const { data: thread, error: threadError } = await context.supabase
      .from("assistant_threads")
      .select("id, title")
      .eq("id", data.threadId)
      .eq("user_id", context.userId)
      .maybeSingle();

    if (threadError || !thread) throw new Error("This conversation is not available.");

    const { data: message, error: messageError } = await context.supabase
      .from("assistant_messages")
      .insert({ thread_id: thread.id, user_id: context.userId, role: "user", content: data.content })
      .select("id, role, content, created_at")
      .single();

    if (messageError) throw new Error("Your message could not be saved.");

    const title = thread.title === "New conversation" ? data.content.slice(0, 72) : thread.title;
    const { error: updateError } = await context.supabase
      .from("assistant_threads")
      .update({ title, updated_at: new Date().toISOString() })
      .eq("id", thread.id)
      .eq("user_id", context.userId);

    if (updateError) throw new Error("Your message was saved, but the conversation could not be updated.");
    return { message, title };
  });