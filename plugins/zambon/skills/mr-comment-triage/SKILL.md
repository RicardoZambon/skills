---
name: mr-comment-triage
description: 'Read the latest review comments on a GitLab merge request, sort them into blockers, requests and questions, and for each one explain the current behavior, the issue the reviewer found, and the fix (with options and a recommended one when there is more than one way). Read-only: it changes no code and posts nothing. Use when the user says "triage the MR comments", "what did the reviewer ask for", "go through the review comments", "list the blockers on !123", "explain the requested changes", "what do I need to fix on this MR", or /mr-comment-triage. For gitlab.com/aresprism MRs. Not for writing a review of someone else''s MR (use review-mr-gitlab) and not for the fix-and-re-review loop (use mr-review-loop).'
argument-hint: '[MR IID or URL, defaults to the MR of the checked-out branch] [all]'
---

# MR comment triage

Turn the reviewers' latest comments into a numbered list the user can act on.
Each item says what the code does now, what the reviewer found, and how to fix it.

This skill only reads. It does not edit code, reply, resolve threads or post notes.
Fixing comes after, and only when the user picks items.

## Step 1: Identify the MR

```bash
glab mr view ${IID:-} -F json --jq '{iid,title,author:.author.username,sha:.sha,state,src:.source_branch,target:.target_branch,web_url,project_id}'
```

- Given a URL, take the project path and IID from it and pass `-R <group/project>`.
- No argument: `glab mr view` uses the checked-out branch. No MR for it → ask. Never guess.
- Keep `project_id`, `sha` and `web_url`.

## Step 2: Fetch the discussions

```bash
glab api --paginate "projects/<project_id>/merge_requests/<iid>/discussions?per_page=100" > <scratchpad>/mr-<iid>-discussions.json
glab api "projects/<project_id>/merge_requests/<iid>/versions" --jq '.[0:3] | map({id,created_at,head_commit_sha})'
```

Drop system notes (`system: true`) and bot notes (pipelines, coverage, SonarQube) unless they report a
failure a reviewer pointed at.

**Which comments count as "latest"** (state the rule you used at the top of the report):

1. Every **unresolved** resolvable thread, whatever its age.
2. Every thread or note created or replied to **after the last push** (newest version's `created_at`),
   resolved or not.
3. Top-level review summaries (`# Review — MR !…`, verdict notes) from that same window.

With `all` as an argument, take every non-system thread instead.
Skip resolved threads whose last note is the MR author's reply with no reviewer answer since.
List them as "waiting on reviewer" in one line at the end.

## Step 3: Classify each thread

One item per thread, not per note. Read the whole thread so a later reply that narrowed or withdrew
the ask wins over the first note.

| Class | Signals |
|---|---|
| 🔴 **Blocker** | `issue (blocking)`, "blocker", "must", "before merge", 🔴, request-changes verdict, a failing check |
| 🟠 **Request** | `suggestion`, "please", "should", "can you", a change that is asked for but not gating |
| 🔵 **Question** | `question:`, a direct question with no change asked yet |
| ⚪ **Nit** | `nitpick`, `nit:`, style, wording, naming |

When the label and the content disagree, classify by content and say so in the item
("labelled nit, but it loses data on save").

## Step 4: Investigate each item

For every blocker and request (questions and nits only when cheap):

1. **Open the code at the MR head**, not your working tree. For a diff note, use its
   `position.new_path` / `new_line`. If the branch is checked out and `HEAD` equals the MR `sha`, read
   the files directly. Otherwise use `git show <sha>:<path>` after `git fetch origin <src>`.
2. **Check if it is already fixed.** Compare against the note's `position.head_sha`. If the code
   changed since the comment, say whether the change addresses it.
3. **Verify the claim.** Treat the comment as a hypothesis. If it is wrong, the item says so with
   evidence, and the fix is "reply with the explanation".
4. **Find the fix.** Look for the pattern the repo already uses for this. Read the repo's
   `CLAUDE.md` and any ADR the reviewer cites. When more than one fix is reasonable, list each with
   its cost and risk, and pick one.

When there are more than about five items, investigate them in parallel with read-only subagents.
Give each the thread text, the file and the MR `sha`.

## Step 5: Report

Write in the user's chat-answer shape and writing rules. Describe behavior, not code.
Use the template below. Order: blockers, requests, questions, nits. Number items across the whole
list so the user can say "fix 2 and 5".

```markdown
**MR [!<iid> <title>](<web_url>)** · head `<short sha>` · <N> items (<b> blockers, <r> requests, <q> questions, <n> nits)
Scope: unresolved threads plus comments since the last push on <date>.

### 1. 🔴 <short title of the problem> — <reviewer role>, <resolved/unresolved>

- **Current behavior:** what the system does today, in one or two sentences.
- **Issue found:** what is wrong with that and why it matters. Add "Verified" or
  "Not reproduced: <why>". Add "Already addressed by a later commit" when true.
- **Suggested fix:** one sentence when there is one clear fix.
  When there are several:
  - **A (recommended):** <fix>. <why it wins>.
  - **B:** <fix>. <trade-off>.
- **Effort:** S / M / L.

### 2. 🟠 …
```

Then:

- **Waiting on reviewer:** one line listing threads where the author already answered.
- **References:** each item's thread link (`<web_url>#note_<id>`) and file path with line.
  File paths and note links go here only, not in the item bodies.

If there are more than about eight items, show the blockers in full, the rest as one line each, and
offer the details.

## Step 6: Hand off

End with one question: which items to fix. Offer "all blockers" as the default.
Do not start fixing in the same turn. When the user picks items, fix them on the MR branch,
commit locally, and ask before pushing or replying on the MR.

## Notes

- **People.** Refer to commenters by role ("the reviewer", "the architect"), not by name, in
  everything you write for the user. The repo rules forbid names in MR text.
- **Never post.** No `save_note`, no `glab mr note`, no resolve, no approve, from this skill.
- **Stale position.** A diff note on an outdated version may point at a line that has moved. Find
  the code by content, not by line number, and say if it no longer exists.
- **GitLab MCP fallback.** If `glab` is not authenticated, `get_merge_request` from the GitLab MCP
  gives the MR. It does not list discussions, so ask the user to run `! glab auth login` rather than
  triaging from the description alone.
