# Publishing this repository to GitHub

This repository was built locally and isn't on GitHub yet. Its commits use a placeholder
author (`Your Name <you@example.com>`). Follow these steps once to make the history yours
and publish it.

> **Why the email matters:** GitHub only counts a commit on your contribution graph when the
> commit's author email is one of the verified emails on your account — or your private
> `ID+username@users.noreply.github.com` address (GitHub → Settings → Emails). The commit
> must also land on the repository's default branch (`main`).

On Windows, run these in Git Bash, PowerShell or Windows Terminal from the `chorewheel`
folder.

## 1. Set your identity for this repository

```bash
cd chorewheel
git config user.name  "Your Real Name"
git config user.email "you@your-github-email.com"   # or ID+username@users.noreply.github.com
```

## 2. Rewrite the author on every commit

```bash
git rebase --root --exec "git commit --amend --reset-author --no-edit"
git tag -d v0.1.0
git tag -a v0.1.0 -m "Chorewheel 0.1.0"      # re-create the release tag on the new last commit
git log --format="%h %an <%ae> %s" | head    # check the author is now you
```

> `--reset-author` keeps every commit's message and changes but makes you the author and
> sets the commit time to now. To keep the original timestamps instead, use
> [`git filter-repo --mailmap`](https://github.com/newren/git-filter-repo).

## 3. Create the GitHub repository and push

Create an **empty** repository named `chorewheel` on GitHub (no README, licence or
.gitignore — this repo already has them). Then:

```bash
git remote add origin https://github.com/YOUR-USERNAME/chorewheel.git
git push -u origin main --follow-tags
```

Or, with the GitHub CLI:

```bash
gh repo create chorewheel --public --source . --push \
  --description "Fair chore rotations, quick approvals and rewards worth saving for — a family chore chart for iOS, Android and the web."
git push origin v0.1.0
```

## 4. Finishing touches

- Replace `YOUR-USERNAME` with your GitHub username everywhere it appears (README badges,
  CHANGELOG links, CONTRIBUTING, SECURITY, CODE_OF_CONDUCT, the issue template config):

  ```bash
  git grep -l "YOUR-USERNAME" | xargs sed -i "s/YOUR-USERNAME/your-username/g"
  git commit -am "docs: point links at the published repository"
  git push
  ```

  (On macOS use `sed -i ''`.)
- Check the **Actions** tab: the CI workflow runs lint, type checks, tests, the browser smoke
  test and a Docker build.
- Add topics such as `expo`, `react-native`, `fastify`, `drizzle-orm`, `postgresql`,
  `family`, and pin the repository on your profile.
- Create a release from the `v0.1.0` tag and paste the 0.1.0 section of
  [CHANGELOG.md](CHANGELOG.md).
