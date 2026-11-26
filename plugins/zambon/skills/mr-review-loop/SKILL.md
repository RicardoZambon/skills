---
name: mr-review-loop
description: 'Start a second Claude session that reviews the current branch''s GitLab MR with the review-mr-gitlab skill, then fix what it reports in this session and send it back for re-review, round after round, until the reviewer''s verdict is Approve. Use when the user says "review loop", "review until approved", "loop the review", "have a reviewer session check my MR and fix it", "run review-mr-gitlab in a nested session", or /mr-review-loop. Only for the user''s own MR on gitlab.com/aresprism. Not for reviewing someone else''s MR (use review-mr-gitlab) or Azure DevOps PRs.'
argument-hint: '[MR IID, defaults to the MR of the checked-out branch]'
---

# MR review loop

Two sessions, two roles:

- **This session is the fixer.** It owns the branch, edits code, runs tests and commits.
- **The nested session is the reviewer.** It runs `review-mr-gitlab` and never edits code.

They talk through files under `.git/mr-review-loop/<iid>/` (never committed) and short messages.
The loop ends when the reviewer's verdict is **Approve**, or a stop rule below fires.

Invoking this skill is the user's go-ahead to **commit locally** each round.
It is **not** a go-ahead to push, post on the MR or approve. Ask for those at the end.

## Step 1: Identify the MR

```bash
glab mr view ${IID:-} -F json --jq '{iid,title,author:.author.username,sha:.sha,state,src:.source_branch,target:.target_branch,web_url}'
```

- No argument: `glab mr view` uses the checked-out branch. No MR for it → ask. Never guess.
- State not `opened` → say so and stop.
- `author` is not `ricardozambon-contruent` → stop and ask. This loop edits code; it is for the user's
  own MR.
- `src` must equal `git branch --show-current`. If not, stop and ask. Never switch branches.

## Step 2: Prepare the round

1. `git status --porcelain`. Uncommitted changes that belong to the MR → commit them
   (`chore: work in progress before review`). Anything unclear → ask. Never stash or discard.
2. Record `HEAD=$(git rev-parse HEAD)`. The reviewer reads the code at this SHA in this checkout,
   so pushing is not needed between rounds.
3. `mkdir -p .git/mr-review-loop/<iid>`. Round numbers start at 1.

## Step 3: Start the reviewer (round 1 only)

Load `mcp__ccd_session__start_session` with ToolSearch if needed. Write a bold title line and one
sentence, then call it with:

| Field | Value |
|---|---|
| `initiation` | `user_asked` (the user asked for the nested session by running this skill) |
| `context` | `fresh` |
| `use_worktree` | `false`, so the reviewer sees this checkout's commits |
| `name` | `mr-review-<iid>` |
| `title` | `Review loop: MR !<iid>` |
| `wake_when_done` | `true` |
| `prompt` | the round-1 brief from `references/reviewer-brief.md`, placeholders filled |
| `background` | the background text from the same file, filled |

Keep the returned `local_…` session id. Tell the user, with a link to that session, that you will
wait for its report. Then **end your turn**. Do not poll, sleep or check on it.

## Step 4: Read the report

The app continues you with a `<side-sessions-event>` when the reviewer ends its turn. The note
holds only 400 characters, so read the full report:

```
.git/mr-review-loop/<iid>/round-<n>.md
```

Its first line is `VERDICT: <Approve | Request changes> · round <n> · <sha>`.

- File missing, or `<sha>` is not the SHA you sent → send one message asking the reviewer to write
  the report as the brief says. If it fails again, stop and tell the user.
- **Approve** → go to Step 7.
- **Request changes** → Step 5.

## Step 5: Fix

Use `superpowers:receiving-code-review` if available. Treat each thread as a claim to verify.

- **`issue (blocking)`**: verify it at HEAD. Real → fix it. Wrong → don't fix; write why, with evidence.
- **`question:`**: answer it in the reply file if the code or ticket answers it. If only the user
  can answer (product choice, ADR owner), collect it for Step 7. Questions never block the verdict.
- **`suggestion` / `nitpick`**: fold in only when cheap and inside files the MR already touches.
  Otherwise note "not for this MR" in the reply.
- A blocker that needs a decision outside the MR (an ADR, the product owner, another team) →
  stop the loop and ask the user (Step 7).

Then:

1. Run the tests for every file you changed (the repo's `CLAUDE.md` says how). Failing → fix first.
2. Commit: `fix(review): address review round <n> on !<iid>`, with the attribution trailer.
3. Write `.git/mr-review-loop/<iid>/reply-<n>.md`: one line per earlier thread, by its title:
   `done: <what changed>`, `declined: <why, with evidence>` or `answer: <the answer>`.

## Step 6: Ask for the re-review

Send the reviewer (by its `local_…` id) the re-review message from `references/reviewer-brief.md`,
with the new SHA, the previous SHA, the round number and the reply file path. Then end your turn.
Go back to Step 4 when its report arrives.

### Stop rules

Stop the loop and go to Step 7 when any of these is true:

- The verdict is **Approve**.
- **Round 5** ended without approval.
- The same blocker came back unchanged after you declined it twice. That is a disagreement only the
  user can settle.
- A blocker needs a decision outside the MR.
- The reviewer reports it could not load the code, or its review is marked degraded twice in a row.

## Step 7: Report to the user

Give, in the user's chat-answer shape:

- The verdict and how many rounds it took.
- What you fixed, one line per commit. What you declined, and why.
- Open questions only the user can answer, and any stop rule that fired.

Then ask, one at a time and only when relevant:

1. Push the branch? (Never push without a yes.)
2. Archive the reviewer session? (Only on a yes.)

Never post the review on the MR, approve it or merge it. The reviewer's verdict is a recommendation.

## Notes

- **Shared checkout.** The reviewer works in this folder. Make no edits while it runs: you end your
  turn after every hand-off, so this holds by itself. The brief tells it to leave `git status`
  as it found it.
- **Re-review rules come from `review-mr-gitlab`.** The reviewer keeps its own earlier report in
  context, judges only the delta, and from round 3 blocks only on wrong behavior, data loss or a
  failing check. That is what makes the loop converge.
- **If the loop seems to stall.** After many automatic hand-offs with no user message, the app holds
  side-session notes until the user writes. If the user says "continue", read the latest report file
  and resume at Step 4.
- **Files.** Everything lives in `.git/mr-review-loop/<iid>/`, so nothing reaches a commit.
