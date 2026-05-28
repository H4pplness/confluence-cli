---
name: confluence-cli
description: Use this skill when Codex needs to operate this repository's confluence-cli Node.js command line tool to configure Confluence profiles, manage Handlebars templates, render dry runs, create or update Confluence pages, inspect page metadata, or troubleshoot CLI/auth/template input issues.
---

# Confluence CLI

Use this skill to work with the `confluence-cli` tool in this repository.

## Quick Context

- This is a Node.js CLI exposed as `confluence-cli` from `bin/cli.js`.
- It creates and updates Confluence pages by rendering Handlebars templates to Confluence storage-format HTML.
- Commands are grouped under `config`, `template`, and `page`.
- Config and user templates are stored in the OS app-data directory via the `conf` package, not in the repo after installation.
- Prefer `--dry-run` before any `page create` or `page update` that would call the Confluence API.

## Local Setup

From the repository root:

```bash
npm install
npm start -- --help
```

For a global command during manual use:

```bash
npm install -g .
confluence-cli --help
```

If the package is not globally installed, run commands through npm:

```bash
npm start -- config list
npm start -- template list
npm start -- page create --from-file ./input.json --dry-run
```

## Profiles And Authentication

Create or update a profile interactively:

```bash
confluence-cli config set
confluence-cli config set --profile dc-prod
```

Supported auth methods:

- `cloud_basic`: Confluence Cloud, using email plus Atlassian API token.
- `server_basic`: Confluence Server/Data Center, using username plus password.
- `pat`: Confluence Server/Data Center 7.9+, using a Personal Access Token.

Inspect and select profiles:

```bash
confluence-cli config list
confluence-cli config show
confluence-cli config show --profile dc-prod
confluence-cli config use dc-prod
confluence-cli config test
confluence-cli config test --profile dc-prod
```

Delete a profile only when the user explicitly asks:

```bash
confluence-cli config delete dc-prod
```

Do not print raw tokens, passwords, or config file contents in final responses.

## Templates

Built-in templates are seeded from `templates/` into the user's app-data templates directory on first template command use.

List and inspect templates:

```bash
confluence-cli template list
confluence-cli template detail feature-design
confluence-cli template detail feature-design --full
```

Create templates:

```bash
confluence-cli template create
confluence-cli template create --name my-template --file ./my-template.hbs
confluence-cli template create --name my-template --file ./my-template.hbs --meta ./my-template.json
```

Import/export templates:

```bash
confluence-cli template export my-template --output ./export
confluence-cli template import ./my-template.hbs ./my-template.json
```

Delete templates only when the user explicitly asks:

```bash
confluence-cli template delete my-template
```

Template files:

- `.hbs` contains Confluence storage-format HTML with Handlebars variables.
- `.json` contains metadata: `name`, optional display fields, and `variables`.
- `{{var}}` escapes HTML.
- `{{{var}}}` keeps raw HTML.
- Registered helpers include `{{nl2br var}}` and `{{pre var}}`.
- System variables are injected at render time: `_generated_at` and `_template_name`.

Variable metadata shape:

```json
{
  "name": "my-template",
  "displayName": "My Template",
  "description": "Short purpose",
  "variables": [
    {
      "key": "title",
      "label": "Title",
      "description": "Page title",
      "required": true,
      "type": "text"
    },
    {
      "key": "notes",
      "label": "Notes",
      "required": false,
      "type": "text",
      "defaultValue": ""
    }
  ]
}
```

## Creating Pages

Use `--dry-run` first to validate rendering without calling Confluence:

```bash
confluence-cli page create \
  --space DEV \
  --parent 123456 \
  --title "Module Authentication" \
  --template feature-design \
  --data '{"title":"Module Authentication","mo_ta_chuc_nang":"Login/logout with JWT","thiet_ke_api":"POST /auth/login"}' \
  --dry-run
```

Then remove `--dry-run` when the user confirms the output should be sent:

```bash
confluence-cli page create \
  --space DEV \
  --parent 123456 \
  --title "Module Authentication" \
  --template feature-design \
  --data '{"title":"Module Authentication","mo_ta_chuc_nang":"Login/logout with JWT","thiet_ke_api":"POST /auth/login"}'
```

For complex content, prefer `--from-file` to avoid shell quoting issues:

```bash
confluence-cli page create --from-file ./create-page.json --dry-run
confluence-cli page create --from-file ./create-page.json
```

Create input format:

```json
{
  "spaceKey": "DEV",
  "parentPageId": "123456",
  "title": "Module Authentication",
  "templateName": "feature-design",
  "data": {
    "title": "Module Authentication",
    "mo_ta_chuc_nang": "Login/logout with JWT",
    "thiet_ke_api": "POST /auth/login\nPOST /auth/refresh",
    "thiet_ke_database": "users, refresh_tokens"
  }
}
```

Required create fields are `spaceKey` or `--space`, `title` or `--title`, and `templateName` or `--template`. `parentPageId` is optional.

## Updating Pages

Always dry-run the rendered HTML first:

```bash
confluence-cli page update --from-file ./update-page.json --dry-run
```

Then update:

```bash
confluence-cli page update --from-file ./update-page.json
```

Update input format:

```json
{
  "pageId": "789012",
  "title": "Module Authentication v2",
  "templateName": "feature-design",
  "data": {
    "title": "Module Authentication v2",
    "mo_ta_chuc_nang": "Updated content",
    "thiet_ke_api": "POST /auth/login\nPOST /auth/refresh"
  }
}
```

Required update fields are `pageId` or `--page-id`, `title` or `--title`, and `templateName` or `--template`.

The CLI fetches the current Confluence page version before updating and retries once on HTTP 409 conflict.

## Reading Page Metadata

Use:

```bash
confluence-cli page get --page-id 789012
confluence-cli page get --page-id 789012 --profile dc-prod
```

This prints title, page ID, space, version, parent, and URL. It does not print the page body.

## Troubleshooting

- If there is no configured profile, run `confluence-cli config set` or select one with `confluence-cli config use <profile>`.
- If auth fails with 401, run `confluence-cli config test` and verify the selected profile credentials.
- If permissions fail with 403, the Confluence account likely lacks page or space permissions.
- If a page lookup fails with 404, verify the page ID and base URL.
- If template rendering fails for missing variables, run `confluence-cli template detail <templateName>` and supply all required keys in `data`.
- If JSON parsing fails for `--data`, switch to a `--from-file` JSON input.
- If shell quoting differs across Windows PowerShell, cmd, Git Bash, or Unix shells, prefer `--from-file`.

## Safety Rules

- Do not run non-dry-run create/update commands unless the user has asked to actually write to Confluence.
- Do not delete profiles or templates unless explicitly requested.
- Do not expose secrets from config files or command output.
- When generating examples, use placeholder space keys, page IDs, URLs, and credentials unless the user provided real values.
