// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * The repos Axiom lists as reviewed, each pinned to the commit the maintainer
 * read: the store installs exactly that commit and marks its packs Reviewed.
 * A repo gets here by a pull request adding its line (docs/packs.md ▸ Getting
 * listed); moving one to a newer commit is a new review and a new release.
 * Any other repo a student adds is shown as not reviewed.
 */
export const OFFICIAL_REPOS: { repo: string; sha: string }[] = [];

export const officialSha = (repo: string) => OFFICIAL_REPOS.find((r) => r.repo.toLowerCase() === repo.toLowerCase())?.sha;
