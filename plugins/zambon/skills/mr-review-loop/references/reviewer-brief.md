# Reviewer brief

Fill every `<placeholder>` before sending. `<repo>` is the absolute path of the checkout.

## Round 1: `prompt`

```text
Review MR !<iid> (<web_url>) with the review-mr-gitlab skill. Load the skill first and follow it.

You are the reviewer in a review loop. Another session (the fixer) owns this branch and will fix what
you report. You share its checkout at <repo>.

Ground rules:
- This is the user's own MR. Chat only: never post, reply, resolve, approve or merge on GitLab.
- Review the code at commit <sha> in this checkout, not origin. Diff: `git diff origin/<target>...<sha>`.
  Read files with `git show <sha>:<path>`. `git fetch` is fine; never checkout, switch, stash, commit,
  push or edit files.
- If you neuter a line for a revert check, restore it. Leave `git status` exactly as you found it.
- Use MR mode for this round. Find everything in each level you reach: later rounds only judge the delta.

When the review is done:
1. Write the full review (summary and every thread, as the skill formats them) to
   <repo>/.git/mr-review-loop/<iid>/round-1.md. Its first line must be exactly:
   VERDICT: <Approve | Request changes> · round 1 · <sha>
2. End your turn with that same VERDICT line, then the file path, then one line per blocking issue
   title. Nothing else.
```

## Round 1: `background`

```text
The user runs a review loop on their own GitLab MR !<iid> (<title>), branch <src> into <target>.
This session is the reviewer; the session that started it fixes findings, commits locally and asks
for a re-review with the new SHA. The loop ends when the verdict is Approve. The review stays in chat
and in files under .git/mr-review-loop/<iid>/; nothing is posted on GitLab and nothing is pushed.
```

## Round n ≥ 2: re-review message (SendMessage)

```text
Re-review round <n> of MR !<iid>: the fixer committed <new sha> on top of <previous sha>.

Use the skill's re-review mode. Your round <n-1> report (.git/mr-review-loop/<iid>/round-<n-1>.md)
is the last review and <previous sha> is its baseline. The author's replies to each earlier thread
are in .git/mr-review-loop/<iid>/reply-<n-1>.md; treat them as the author's answers, and verify each
at <new sha>, not against the reply.

Same ground rules as round 1: read the code at <new sha> in this checkout, chat only, change nothing.
Delta: `git diff <previous sha>..<new sha>`.

Write the review to .git/mr-review-loop/<iid>/round-<n>.md, first line exactly:
VERDICT: <Approve | Request changes> · round <n> · <new sha>
In the threads, mark each earlier one done, still open or moot, as the skill says.
End your turn with the VERDICT line, the file path and one line per open blocking issue title.
```
