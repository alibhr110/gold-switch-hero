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
- Live positions are reconciled from account portfolio snapshots before rotation; order submission is not proof of execution.
- Bot replacement orders require confirmed cancellation and a fresh post-cancellation quantity; invalid snapshots trigger cancellation but never authorize replacement, preventing duplicate exposure.
- Site branding uses a Lovable Assets pointer with a small local favicon derived from the same logo.
