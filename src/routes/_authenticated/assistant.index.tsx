import { createFileRoute, Link, useNavigate, useRouter } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { ArrowRight, Clock3, MessageSquareText, Plus } from "lucide-react";
import { useState } from "react";
import { createAssistantConversation, listAssistantConversations } from "@/lib/assistant.functions";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/site";

export const Route = createFileRoute("/_authenticated/assistant/")({
  staticData: { sitemap: false },
  loader: () => listAssistantConversations(),
  head: () => ({
    meta: [
      { title: "SolveSphere Assistant — Your Conversations" },
      { name: "description", content: "Ask about approved SolveSphere problems, solutions, and startup opportunities." },
      { property: "og:title", content: "SolveSphere Assistant — Your Conversations" },
      { property: "og:description", content: "Explore platform problems, solutions, gaps, and opportunities through a grounded assistant." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: AssistantHome,
});

function AssistantHome() {
  const threads = Route.useLoaderData();
  const createConversation = useServerFn(createAssistantConversation);
  const navigate = useNavigate();
  const router = useRouter();
  const [creating, setCreating] = useState(false);
  const [error, setError] = useState("");

  const startConversation = async () => {
    if (creating) return;
    setCreating(true);
    setError("");
    try {
      const thread = await createConversation();
      await router.invalidate();
      await navigate({ to: "/assistant/$threadId", params: { threadId: thread.id } });
    } catch {
      setError("A new conversation could not be started. Please try again.");
    } finally {
      setCreating(false);
    }
  };

  return (
    <main className="mx-auto w-full max-w-6xl px-5 py-10 md:px-8 md:py-14">
      <div className="flex flex-wrap items-end justify-between gap-5 border-b border-border pb-7">
        <div className="max-w-2xl">
          <p className="text-xs font-semibold uppercase tracking-[0.2em] text-primary">SolveSphere assistant</p>
          <h1 className="mt-3 font-display text-4xl font-semibold">Start with a better question.</h1>
          <p className="mt-3 text-muted-foreground">
            Explore approved problems, existing solutions, their gaps, and the startup possibilities they suggest.
          </p>
        </div>
        <Button onClick={startConversation} disabled={creating}>
          <Plus className="size-4" aria-hidden="true" />
          {creating ? "Starting…" : "New conversation"}
        </Button>
      </div>

      {error && <p role="alert" className="mt-5 text-sm text-destructive">{error}</p>}

      <section className="mt-8" aria-labelledby="conversation-list-title">
        <div className="mb-4 flex items-center gap-2">
          <MessageSquareText className="size-4 text-primary" aria-hidden="true" />
          <h2 id="conversation-list-title" className="font-display text-2xl font-semibold">Your conversations</h2>
        </div>
        {threads.length === 0 ? (
          <EmptyState
            title="No conversations yet"
            hint="Start with a problem, compare existing approaches, or explore a possible startup opportunity."
            action={<Button onClick={startConversation} disabled={creating}><Plus className="size-4" />Ask a question</Button>}
          />
        ) : (
          <div className="divide-y divide-border border-y border-border">
            {threads.map((thread) => (
              <Link
                key={thread.id}
                to="/assistant/$threadId"
                params={{ threadId: thread.id }}
                className="group flex items-center gap-4 py-5 transition-colors hover:text-primary"
              >
                <span className="grid size-10 shrink-0 place-items-center rounded-full bg-secondary text-primary">
                  <MessageSquareText className="size-4" aria-hidden="true" />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-semibold text-foreground">{thread.title}</span>
                  <span className="mt-1 flex items-center gap-1.5 text-xs text-muted-foreground">
                    <Clock3 className="size-3" aria-hidden="true" />
                    Updated {new Date(thread.updated_at).toLocaleDateString()}
                  </span>
                </span>
                <ArrowRight className="size-4 shrink-0 text-muted-foreground transition-transform group-hover:translate-x-1" aria-hidden="true" />
              </Link>
            ))}
          </div>
        )}
      </section>
    </main>
  );
}