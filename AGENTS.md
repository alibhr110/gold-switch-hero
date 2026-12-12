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

- Real bot orders use per-strategy holdings and atomic enqueueing instead of shared forward-test positions to keep each bot independent.
- Initial liquidation must be limited to explicit per-strategy seed allocations minus reconciled sales, checked during generation, atomic enqueueing and runner delivery, to prevent selling unrelated account assets.
- Live positions are reconciled from account portfolio snapshots before rotation; order submission is not proof of execution.
- Bot replacement orders require confirmed cancellation and a fresh post-cancellation quantity; invalid snapshots trigger cancellation but never authorize replacement, preventing duplicate exposure.
- Order approval uses the shared pending-approval predicate and a conditional database update so settled orders cannot be reopened by stale clicks.
- Site branding uses a compact transparent logo imported with Vite's explicit ?inline mode and a small local favicon derived from the same mark; embedding avoids managed asset URLs and separate image requests on self-host deployments.
- Self-host Docker installs must rewrite managed registry tarball URLs inside the build image to the first reachable registry (public npm, then Iran-hosted mirrors, or NPM_REGISTRY override) while preserving locked versions and integrity hashes; the managed root lock remains unchanged to avoid disrupting Lovable installs.
