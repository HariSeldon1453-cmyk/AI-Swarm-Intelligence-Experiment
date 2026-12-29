# Contributing to Project Otomo Sorin

## Public Read-Only Policy

Project Otomo Sorin is **public and read-only by default**. Public visibility allows anyone to view the repository and does not grant permission to modify it. Use of the source code remains subject to the [MIT License](LICENSE).

The `main` branch is protected. Outside contributors cannot push directly to `main`, and force pushes and deletion of the branch are disabled. Pull requests targeting `main` require an approving review, and new commits dismiss stale approvals.

## Proposing a Modification

All unfamiliar or external modifications, whether made by a person or an AI agent, must follow this process:

1. Fork the repository and make the proposed changes in your own fork.
2. Run the relevant checks listed in [README.md](README.md#quickstart). Write repository content in English, and do not include secrets or personal information.
3. Use a GitHub noreply email address for your commits.
4. Open a formal pull request application against `main` using the [pull request template](.github/PULL_REQUEST_TEMPLATE.md). Explain what you want to change, why, and how you verified it.

Every unfamiliar or external pull request carries the red `external-review-required` label while it awaits review. Maintainers apply this label to external pull requests if it is not already present; contributors should not remove it. The label is a review marker and is not applied automatically by the repository.

Nothing from an external pull request is merged without explicit maintainer approval. Submitting a pull request does not grant repository access or collaborator rights. The maintainer may request changes or close any proposal.
