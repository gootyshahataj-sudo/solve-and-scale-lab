import { createFileRoute, Link } from "@tanstack/react-router";
import { Mail, UserRound } from "lucide-react";
import { useAuth } from "@/components/auth-provider";
import { Button } from "@/components/ui/button";
import { PageShell } from "@/components/site";

export const Route = createFileRoute("/_authenticated/account")({
  staticData: { sitemap: false },
  head: () => ({
    meta: [
      { title: "Your Account — SolveSphere" },
      { name: "description", content: "View your SolveSphere account name and email address." },
      { property: "og:title", content: "Your Account — SolveSphere" },
      { property: "og:description", content: "Your SolveSphere profile and sign-in details." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: AccountPage,
});

function AccountPage() {
  const { user, profileName } = useAuth();
  const name = profileName.trim() || user?.user_metadata["name"] || "SolveSphere member";

  return (
    <PageShell eyebrow="Account" title="Your account" intro="Your signed-in profile details.">
      <section className="max-w-2xl border-y border-border py-7">
        <div className="flex items-center gap-4 border-b border-border pb-6">
          <span className="grid size-12 place-items-center rounded-full bg-primary/10 text-primary">
            <UserRound className="size-5" aria-hidden="true" />
          </span>
          <div className="min-w-0">
            <h2 className="truncate font-display text-2xl font-semibold">{name}</h2>
            <p className="text-sm text-muted-foreground">SolveSphere member</p>
          </div>
        </div>
        <dl className="divide-y divide-border">
          <div className="flex flex-wrap items-center gap-3 py-5">
            <dt className="flex min-w-32 items-center gap-2 text-sm font-semibold">
              <Mail className="size-4 text-primary" aria-hidden="true" /> Email
            </dt>
            <dd className="break-all text-sm text-muted-foreground">{user?.email || "Email unavailable"}</dd>
          </div>
          <div className="flex flex-wrap items-center gap-3 py-5">
            <dt className="flex min-w-32 items-center gap-2 text-sm font-semibold">
              <UserRound className="size-4 text-primary" aria-hidden="true" /> Name
            </dt>
            <dd className="text-sm text-muted-foreground">{name}</dd>
          </div>
        </dl>
        <Button asChild variant="outline" className="mt-4">
          <Link to="/dashboard">Go to your dashboard</Link>
        </Button>
      </section>
    </PageShell>
  );
}