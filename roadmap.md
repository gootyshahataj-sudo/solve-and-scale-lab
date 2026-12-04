# SolveSphere upgrade roadmap

- [ ] Replace inferred profile defaults with user-entered profile setup, editing, privacy controls, and secure persistence.
- [ ] Audit public-page SEO/AEO metadata, crawlability, structured data, accessibility, mobile behavior, and performance; fix verified issues without changing the existing design.
- [ ] Recheck the application build after profile and SEO updates, including existing assistant issues.
- [x] Fix the reported assistant component, thread-page, and API TypeScript errors; verify the preview build after the package update.
- [ ] Add automated type-check and route regression tests for build-critical routes.
- [ ] Replace prototype-only account handling with Lovable Cloud signup, login, Google sign-in, verification, password recovery, logout, and persistent sessions.
- [ ] Protect dashboard, submissions, and admin access; show and manage the signed-in user's profile.
- [ ] Review the uploaded brief and address its database-backed ideas, solutions, interactions, discovery, and activity requirements without removing existing features.
- [ ] Verify auth routes, protected redirects, profile permissions, application build, and package update.
- [ ] Incorporate the new multi-role brief: secure role grants, investor/innovator/admin experiences, persisted ideas and interactions, private voting, and moderation workflows.
- [ ] Build database-backed Ideas and Solutions discovery/details with search, categories, sorting, pagination, submissions, approval visibility, and owner permissions.
- [ ] Build the assistant as database-backed separate conversations with one protected page per conversation and answers grounded in approved platform content.
- [ ] Add a protected `/account` page showing the signed-in user's name and email.
- [ ] Persist problem/solution submissions, ideas, comments, and user votes/bookmarks in Lovable Cloud, replacing localStorage-only writes for shared content.
- [ ] Add protected admin moderation pages for approvals, category management, and inappropriate-content reports, gated by a database role and an owner-approved administrator email.
- [ ] Keep public browsing open, require sign-in for all user actions, and enforce investor/admin page access and permission checks in database-backed handlers.
