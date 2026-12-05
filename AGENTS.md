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

- Preserve the existing TanStack routes, managed authentication and permission hierarchy; extend existing surfaces rather than duplicating them.
- Google account completion reuses the profiles table behind a root protected-content boundary; passwords stay exclusively in Auth, and handle login resolves email server-side without returning it.
- Hidden owner entry requires the server-configured verified Google identity, regardless of whether the owner signs in with Google or password; God Key grants an HTTP-only signed, bearer-token-bound short-lived gateway capability checked by Omnivers endpoints, without replacing staff permission checks.
- Group creation uses an authenticated atomic database function; membership and message identity/owner/send restrictions are enforced by database triggers so browser writes cannot bypass them.
- JARVIS summaries use member-scoped reads and server-only AI SDK Responses helpers, never privileged transcript reads; summaries are on-demand results without AI chat-history storage.
- Shared presentation uses global semantic tokens and the existing design components to keep messaging, staff tools and owner administration cohesive.
- Mount the CSS-only launch intro once at the root and start it after hydration using root-lifetime state rather than persistent seen storage; fresh documents replay while route navigation preserves the completed state without affecting auth or adding Android video/GPU dependencies.
- Keep unified conversation type filtering in a pure helper so direct and group views stay consistent and independently testable.
- Keep Topic 3 group details in a dedicated protected group route using user-scoped RLS writes; preserve direct-conversation and authentication behavior.
- Owner protocols use the existing settings table and database triggers, with atomic Owner-authorized updates; this prevents browser writes bypassing emergency controls.
- Rank permission changes are Owner-only; staff cannot delegate permission administration or powers they do not hold, preventing privilege escalation.
