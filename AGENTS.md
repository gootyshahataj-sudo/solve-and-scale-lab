<!-- LOVABLE:BEGIN -->
> [!IMPORTANT]
> This project is connected to [Lovable](https://lovable.dev). Avoid rewriting
> published git history — force pushing, or rebasing/amending/squashing commits
> that are already pushed — as it rewrites history on Lovable's side and the
> user will likely lose their project history.
>
> Commits you push to the connected branch sync back to Lovable and show up in
> the editor, so keep the branch in a working state.
<!-- LOVABLE:END -->

- Keep signed-in assistant conversations at route-derived per-thread URLs; validate ownership on every server operation and ground AI responses only in approved platform records.
- Declare `staticData.sitemap` on every route; include indexable public pages, exclude auth/private/API routes, and exclude the authenticated subtree so generated sitemaps stay public.
- Run `bun run check` in CI before merging; it type-checks with the project-local `tsgo` and runs Bun route-regression tests to catch broken route contracts.
