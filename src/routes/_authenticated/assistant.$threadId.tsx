import { createFileRoute, Link, notFound, useNavigate, useRouter } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import type { UIMessage } from "ai";
import { ArrowLeft, Plus, Send, ShieldCheck } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/site";
import {
  Conversation,
  ConversationContent,
  ConversationEmptyState,
} from "@/components/ai-elements/conversation";
import { Message, MessageContent, MessageResponse } from "@/components/ai-elements/message";
import {
  PromptInput,
  PromptInputFooter,
  PromptInputSubmit,
  PromptInputTextarea,
} from "@/components/ai-elements/prompt-input";
import { Shimmer } from "@/components/ai-elements/shimmer";
import { supabase } from "@/integrations/supabase/client";
import { createAssistantConversation, getAssistantConversation, listAssistantConversations, saveAssistantUserMessage } from "@/lib/assistant.functions";

type ChatStatus = "ready" | "submitted" | "streaming" | "error";
type AssistantSource = { ref: string; kind: string; title: string; problemId?: string };

export const Route = createFileRoute("/_authenticated/assistant/$threadId")({
  staticData: { sitemap: false },
  loader: async ({ params }) => {
    const [conversation, threads] = await Promise.all([
      getAssistantConversation({ data: { threadId: params.threadId } }),
      listAssistantConversations(),
    ]);
    if (!conversation.thread) throw notFound();
    return { ...conversation, threads };
  },
  head: () => ({
    meta: [
      { title: "SolveSphere Assistant Conversation" },
      { name: "description", content: "Explore SolveSphere problems, solutions, and possible startup opportunities with platform-grounded answers." },
      { property: "og:title", content: "SolveSphere Assistant Conversation" },
      { property: "og:description", content: "A private conversation about problems, solutions, gaps, and opportunities on SolveSphere." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: AssistantConversationRoute,
});

function toMessage(row: { id: string; role: string; content: string }): UIMessage {
  const role = row.role === "assistant" ? "assistant" : "user";
  return { id: row.id, role, parts: [{ type: "text", text: row.content }] };
}

function textFromMessage(message: UIMessage) {
  return message.parts
    .filter((part): part is Extract<(typeof message.parts)[number], { type: "text" }> => part.type === "text")
    .map((part) => part.text)
    .join("");
}

function AssistantConversationRoute() {
  const { threadId } = Route.useParams();
  const data = Route.useLoaderData();
  return <AssistantConversation key={threadId} threadId={threadId} initial={data} />;
}

function AssistantConversation({
  threadId,
  initial,
}: {
  threadId: string;
  initial: Awaited<ReturnType<typeof getAssistantConversation>> & { threads: Awaited<ReturnType<typeof listAssistantConversations>> };
}) {
  const initialMessages = initial.messages.map(toMessage);
  const [messages, setMessages] = useState<UIMessage[]>(initialMessages);
  const [threads, setThreads] = useState(initial.threads);
  const [status, setStatus] = useState<ChatStatus>("ready");
  const [error, setError] = useState("");
  const [sources, setSources] = useState<Record<string, AssistantSource[]>>({});
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const abortRef = useRef<AbortController | null>(null);
  const saveUserMessage = useServerFn(saveAssistantUserMessage);
  const createConversation = useServerFn(createAssistantConversation);
  const navigate = useNavigate();
  const router = useRouter();

  useEffect(() => {
    textareaRef.current?.focus();
  }, [threadId, status]);

  const startAnotherConversation = async () => {
    try {
      const thread = await createConversation();
      await navigate({ to: "/assistant/$threadId", params: { threadId: thread.id } });
    } catch {
      setError("A new conversation could not be started. Please try again.");
    }
  };

  const updateAssistantText = useCallback((messageId: string, text: string) => {
    setMessages((current) => {
      const last = current.at(-1);
      if (last?.id === messageId && last.role === "assistant") {
        return [...current.slice(0, -1), { ...last, parts: [{ type: "text", text }] }];
      }
      return [...current, { id: messageId, role: "assistant", parts: [{ type: "text", text }] }];
    });
  }, []);

  const handleSubmit = async ({ text }: { text: string }) => {
    const content = text.trim();
    if (!content || status === "submitted" || status === "streaming") return;

    const localUserId = `user-${crypto.randomUUID()}`;
    const localAssistantId = `assistant-${crypto.randomUUID()}`;
    const abortController = new AbortController();
    abortRef.current = abortController;
    setError("");
    setStatus("submitted");
    setMessages((current) => [
      ...current,
      { id: localUserId, role: "user", parts: [{ type: "text", text: content }] },
    ]);
    textareaRef.current?.focus();

    let answer = "";
    let frameBuffer = "";
    let saved = false;

    try {
      const { message, title } = await saveUserMessage({ data: { threadId, content } });
      saved = true;
      setMessages((current) => current.map((item) => item.id === localUserId ? toMessage(message) : item));
      setThreads((current) => current.map((thread) => thread.id === threadId ? { ...thread, title, updated_at: new Date().toISOString() } : thread));

      const { data: sessionData, error: sessionError } = await supabase.auth.getSession();
      if (sessionError || !sessionData.session?.access_token) throw new Error("Sign in again to continue this conversation.");

      const response = await fetch(`/api/assistant/${encodeURIComponent(threadId)}`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${sessionData.session.access_token}`,
        },
        body: JSON.stringify({ message: content }),
        signal: abortController.signal,
      });
      if (!response.ok || !response.body) {
        const result = await response.json().catch(() => null) as { error?: string } | null;
        throw new Error(result?.error || "The assistant could not answer right now.");
      }

      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let completed = false;
      while (!completed) {
        const { value, done } = await reader.read();
        if (done) break;
        frameBuffer += decoder.decode(value, { stream: true });
        let separator = frameBuffer.indexOf("\n\n");
        while (separator >= 0) {
          const frame = frameBuffer.slice(0, separator);
          frameBuffer = frameBuffer.slice(separator + 2);
          const dataLine = frame.split("\n").find((line) => line.startsWith("data:"));
          if (dataLine) {
            const event = JSON.parse(dataLine.slice(5).trim()) as {
              type?: string;
              delta?: string;
              content?: string;
              error?: string;
              sources?: AssistantSource[];
            };
            if (event.type === "sources" && event.sources) setSources((current) => ({ ...current, [localAssistantId]: event.sources ?? [] }));
            if (event.type === "delta" && event.delta) {
              answer += event.delta;
              setStatus("streaming");
              updateAssistantText(localAssistantId, answer);
            }
            if (event.type === "done") {
              if (event.content) answer = event.content;
              updateAssistantText(localAssistantId, answer);
              completed = true;
            }
            if (event.type === "error") throw new Error(event.error || "The assistant could not finish answering.");
          }
          separator = frameBuffer.indexOf("\n\n");
        }
      }
      if (!completed) throw new Error("The answer ended before it was complete. You can ask again.");
      await router.invalidate();
    } catch (caught) {
      const wasCancelled = caught instanceof DOMException && caught.name === "AbortError";
      if (wasCancelled) {
        if (answer) updateAssistantText(localAssistantId, answer);
      } else {
        setError(caught instanceof Error ? caught.message : "The assistant could not answer right now.");
        if (!saved) setMessages((current) => current.filter((item) => item.id !== localUserId));
      }
    } finally {
      abortRef.current = null;
      setStatus("ready");
      textareaRef.current?.focus();
    }
  };

  return (
    <main className="mx-auto flex w-full max-w-7xl flex-1 flex-col px-4 py-5 md:px-6 md:py-8">
      <div className="grid min-h-[680px] flex-1 overflow-hidden rounded-lg border border-border bg-card lg:grid-cols-[17rem_minmax(0,1fr)]">
        <aside className="flex min-h-0 flex-col border-b border-border bg-background/60 lg:border-b-0 lg:border-r">
          <div className="flex items-center justify-between gap-3 border-b border-border p-4">
            <Link to="/assistant" className="inline-flex items-center gap-2 text-sm font-semibold hover:text-primary">
              <ArrowLeft className="size-4" aria-hidden="true" /> Conversations
            </Link>
            <Button variant="ghost" size="icon" aria-label="Start a new conversation" title="Start a new conversation" onClick={startAnotherConversation}>
              <Plus aria-hidden="true" />
            </Button>
          </div>
          <nav aria-label="Your conversations" className="flex gap-2 overflow-auto p-3 lg:flex-1 lg:flex-col">
            {threads.map((thread) => (
              <Link
                key={thread.id}
                to="/assistant/$threadId"
                params={{ threadId: thread.id }}
                aria-current={thread.id === threadId ? "page" : undefined}
                className={`min-w-44 rounded-md px-3 py-2.5 text-sm transition-colors lg:min-w-0 ${thread.id === threadId ? "bg-secondary text-foreground" : "text-muted-foreground hover:bg-secondary/70 hover:text-foreground"}`}
              >
                <span className="block truncate font-medium">{thread.title}</span>
                <span className="mt-1 block text-xs text-muted-foreground">{new Date(thread.updated_at).toLocaleDateString()}</span>
              </Link>
            ))}
          </nav>
          <div className="hidden border-t border-border p-4 text-xs leading-5 text-muted-foreground lg:block">
            Answers are based on approved SolveSphere records, with analysis clearly identified.
          </div>
        </aside>

        <section className="flex min-h-[580px] min-w-0 flex-col">
          <header className="flex items-center gap-3 border-b border-border px-5 py-4">
            <span className="grid size-9 shrink-0 place-items-center rounded-full bg-primary text-sm font-semibold text-primary-foreground" aria-label="SolveSphere assistant">S</span>
            <div className="min-w-0 flex-1">
              <h1 className="truncate font-display text-lg font-semibold">{initial.thread?.title || "SolveSphere assistant"}</h1>
              <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
                <ShieldCheck className="size-3.5 text-success" aria-hidden="true" /> Grounded in approved platform content
              </p>
            </div>
            <Button variant="outline" size="sm" onClick={startAnotherConversation} className="hidden sm:inline-flex">
              <Plus className="size-4" aria-hidden="true" /> New chat
            </Button>
          </header>

          <Conversation className="min-h-0 flex-1">
            <ConversationContent className="mx-auto w-full max-w-3xl gap-6 px-4 py-6 md:px-8">
              {messages.length === 0 ? (
                <ConversationEmptyState
                  title="What are you exploring?"
                  description="Ask about a problem, what exists today, an overlooked gap, or a startup opportunity."
                  icon={<span className="mx-auto grid size-12 place-items-center rounded-full bg-primary font-display text-xl font-semibold text-primary-foreground">S</span>}
                />
              ) : (
                messages.map((message, index) => {
                  const messageText = textFromMessage(message);
                  const messageSources = sources[message.id] ?? [];
                  const isCurrentAssistant = index === messages.length - 1 && message.role === "assistant" && !messageText && (status === "submitted" || status === "streaming");
                  return (
                    <Message key={message.id} from={message.role}>
                      <MessageContent className={message.role === "user" ? "bg-primary text-primary-foreground" : "bg-transparent px-0 py-1"}>
                        {isCurrentAssistant ? <Shimmer>Thinking through the platform records…</Shimmer> : <MessageResponse isAnimating={index === messages.length - 1 && status === "streaming"}>{messageText}</MessageResponse>}
                      </MessageContent>
                      {message.role === "assistant" && messageSources.length > 0 && (
                        <div className="mt-1 border-l-2 border-primary/30 pl-3 text-xs text-muted-foreground">
                          <p className="mb-1 font-semibold text-foreground">Platform sources</p>
                          {messageSources.map((source) => (
                            <p key={source.ref} className="py-0.5">
                              <span className="font-medium text-primary">[{source.ref}]</span> {source.kind}: {source.title}
                            </p>
                          ))}
                        </div>
                      )}
                    </Message>
                  );
                })
              )}
            </ConversationContent>
          </Conversation>

          <div className="mx-auto w-full max-w-3xl border-t border-border px-4 py-4 md:px-8">
            {error && (
              <div role="alert" className="mb-3 flex items-start justify-between gap-3 text-sm text-destructive">
                <p>{error}</p>
                {status === "ready" && <Button variant="ghost" size="sm" onClick={() => setError("")}>Dismiss</Button>}
              </div>
            )}
            <PromptInput onSubmit={handleSubmit}>
              <PromptInputTextarea
                ref={textareaRef}
                aria-label="Ask SolveSphere about problems, solutions, and opportunities"
                placeholder="Ask about a problem, solution, gap, or opportunity…"
                disabled={status === "submitted" || status === "streaming"}
                className="min-h-16 max-h-40 px-4 pt-3"
              />
              <PromptInputFooter className="justify-between px-3 pb-2">
                <span className="pl-1 text-xs text-muted-foreground">Enter to send · Shift + Enter for a new line</span>
                <PromptInputSubmit
                  status={status}
                  disabled={status === "error"}
                  onStop={() => abortRef.current?.abort()}
                  className="mr-1 mb-1"
                  aria-label={status === "submitted" || status === "streaming" ? "Stop answer" : "Send question"}
                >
                  <Send className="size-4" aria-hidden="true" />
                </PromptInputSubmit>
              </PromptInputFooter>
            </PromptInput>
            <p className="mt-2 text-center text-xs text-muted-foreground">AI answers can be incomplete; verify important details against the linked platform records.</p>
          </div>
        </section>
      </div>
    </main>
  );
}