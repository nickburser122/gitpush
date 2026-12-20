# Gitpush workspace

This directory is a static companion to [nickburser122/gitpush](https://github.com/nickburser122/gitpush), not a clone or a replacement for its Phase 0 Next.js application. Open `index.html` via a static web server. No build step, environment variables, database server or login. No live deployment URL. `gitpush.txt` is the complete original brief. `upstream.md` is the source project's README, not a claim about this preview. See `PLAN.md` for scope and acceptance gates.

## Preview

Choose Light, Dark or System default in the header or settings. System follows live OS changes. Open the repository menu for read-only public GitHub and GitLab.com snapshots. Demo mode runs locally. Select files, edit, upload, create, rename or delete, compare changes, enter a summary, review and commit locally. Use the branch menu to create a local branch; Propose changes makes a local request. Requests in the footer opens the local list. History shows local commits and supports comparison, restore and revert. Ctrl/Cmd K opens commands, ? lists shortcuts. On phones select a file for the detail view.

Public snapshots request branch metadata, a bounded tree and opened file blobs from api.github.com or gitlab.com directly. No credentials, writes, proxy or service worker. API limits, CORS, private repositories and very large trees can prevent browsing. The snapshot is not a checkout or remote history. Fetch checks the default branch tip; reopen after saving work to refresh. Public edits, local commits and requests are not published. The demo does not call providers.

Theme preference: localStorage `gitpush.theme`. Demo draft: IndexedDB `gitpush-v1`, store `drafts`, key `demo`, including text edits, message, selection and associated local branch snapshots when a draft exists. Reset pending changes removes this draft; completed work is not a durable Git repository. Public snapshot work is in memory only. Matching credential patterns suppress draft saving but detection is not exhaustive. Do not use sensitive files. Text only, UTF-8 up to 150 KB per file. Large diffs omitted. The editor uses native textarea undo, search and a line gutter. Demo merge and squash produce local snapshots, not Git DAG operations. Do not use as a backup.

## Next.js theme overlay

`upstream/` contains only four files, for integration with the original project at c9319aa37e3f4e4b6512c4971b81de99d50dc102. Review and merge `src/app/layout.tsx` and `src/ui/dialogs/SettingsDialog.tsx` with the corresponding originals. Add `src/app/appearance.css` and `public/appearance.js`. Keep the existing globals, components, build and security policies. The root-relative bootstrap assumes root hosting. The overlay is not loaded by the static preview and has not been compiled. Update the original project's privacy statement to note the theme preference. Follow PLAN.md before release.

Visual checks: static initial page at 1280×800 and 390×844. No authenticated API, automated interaction, Next.js build or deployment verification performed.