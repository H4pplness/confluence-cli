---
name: confluence-cli
description: Use this skill when Codex needs to operate this repository's confluence-cli Node.js command line tool to configure Confluence profiles, manage Handlebars templates, render dry runs, create pages from templates or storage HTML, update Confluence pages, search for pages by keyword or CQL, inspect page metadata, or troubleshoot CLI/auth/template input issues.
---

# Confluence CLI

Use this skill to work with the `confluence-cli` tool in this repository.

## Quick Context

- This is a Node.js CLI exposed as `confluence-cli` from `bin/cli.js`.
- It creates Confluence pages from rendered Handlebars templates or direct Confluence storage-format HTML, updates existing pages from downloaded storage-format HTML files, and searches for pages by keyword or CQL.
- Commands are grouped under `config`, `template`, `page`, and `search`.
- Config and user templates are stored in the OS app-data directory via the `conf` package, not in the repo after installation.
- Prefer `--dry-run` before any `page create` or `page update` that would call the Confluence API.

## Installation

```bash
npm install -g @h4pplness/confluence-cli
```

After installation, invoke commands directly with `confluence-cli`. Do not use
`node bin/cli.js` or `npm start` when following this skill.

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

To create without a template, prefer a storage HTML file:

```bash
confluence-cli page create \
  --space DEV \
  --parent 123456 \
  --title "Module Authentication" \
  --file ./module-authentication.html \
  --dry-run
```

For short content, storage HTML can be passed directly:

```bash
confluence-cli page create \
  --space DEV \
  --title "Module Authentication" \
  --html "<h1>Module Authentication</h1><p>Login/logout with JWT</p>" \
  --dry-run
```

Template create input format:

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

Create input format without a template:

```json
{
  "spaceKey": "DEV",
  "parentPageId": "123456",
  "title": "Module Authentication",
  "contentFile": "./module-authentication.html"
}
```

Alternatively, replace `contentFile` with an `htmlContent` string. Required create fields are `spaceKey` or `--space`, `title` or `--title`, and exactly one content source: `templateName`/`--template`, `contentFile`/`--file`, or `htmlContent`/`--html`. `parentPageId` is optional. Direct content must be Confluence storage-format HTML.

## Updating Pages

For existing pages, use the download-edit-update workflow. This avoids guessing which template originally produced a page and lets the agent edit the current page body directly.

Download raw Confluence storage HTML plus metadata into `./confluence-pages/`:

```bash
confluence-cli page get --page-id 789012 --download
confluence-cli page get --page-id 789012 --download --output ./docs
```

The download creates a `.html` body file and adjacent `.meta.json` file named with page ID, version, and title slug, for example:

```text
./confluence-pages/789012-v7-module-authentication.html
./confluence-pages/789012-v7-module-authentication.meta.json
```

After editing the `.html` file, always dry-run first:

```bash
confluence-cli page update --file ./confluence-pages/789012-v7-module-authentication.html --dry-run
```

Then update when the user confirms:

```bash
confluence-cli page update --file ./confluence-pages/789012-v7-module-authentication.html
```

Optional flags:

```bash
confluence-cli page update --file ./confluence-pages/789012-v7-module-authentication.html --title "Module Authentication v2"
confluence-cli page update --file ./confluence-pages/789012-v7-module-authentication.html --profile dc-prod
confluence-cli page update --file ./confluence-pages/789012-v7-module-authentication.html --force
```

`page update --file` reads `pageId`, `title`, downloaded `version`, and `profileName` from the adjacent metadata file when present. It fetches the current Confluence version before updating and refuses to update if the server version differs from the downloaded version, unless `--force` is provided. Use `--force` only when the user explicitly wants to overwrite with the local HTML file.

## Searching Pages

Search for Confluence pages by keyword or CQL (Confluence Query Language):

```bash
confluence-cli search "authentication module"
confluence-cli search "release notes" --space DEV
confluence-cli search "API" --limit 20
```

Keywords are automatically converted to CQL (`text ~ "..."`). For advanced queries, use `--cql` directly:

```bash
confluence-cli search --cql 'type=page AND label="release"'
confluence-cli search --cql 'creator=currentUser()' --space DEV
confluence-cli search --cql 'lastModified > now("-7d")'
```

Pagination:

```bash
confluence-cli search "keyword" --limit 10 --start 0    # first page (default)
confluence-cli search "keyword" --limit 10 --start 10   # second page
```

Options:

| Flag | Purpose |
|---|---|
| `--cql <cql>` | Direct CQL query (takes priority over keyword) |
| `-s, --space <key>` | Limit search to a specific space |
| `-l, --limit <n>` | Max results per page (default: 10) |
| `--start <n>` | Start offset for pagination |
| `-p, --profile <name>` | Auth profile (default: active profile) |

When `--space` is provided alongside a keyword, it is appended as `AND space = "KEY"`. When used with `--cql`, it is appended only if the CQL does not already contain a `space` clause.

## Reading Page Metadata

Use:

```bash
confluence-cli page get --page-id 789012
confluence-cli page get --page-id 789012 --profile dc-prod
confluence-cli page get --page-id 789012 --raw
confluence-cli page get --page-id 789012 --download
```

By default this prints title, page ID, space, version, parent, and URL. Add `--raw` to also print the page body as raw Confluence storage-format HTML. Add `--download` to save the raw body and metadata to local files.

## Troubleshooting

- If there is no configured profile, run `confluence-cli config set` or select one with `confluence-cli config use <profile>`.
- If auth fails with 401, run `confluence-cli config test` and verify the selected profile credentials.
- If permissions fail with 403, the Confluence account likely lacks page or space permissions.
- If a page lookup fails with 404, verify the page ID and base URL.
- If template rendering fails while creating a page, run `confluence-cli template detail <templateName>` and supply all required keys in `data`.
- If JSON parsing fails for `--data`, switch to a `--from-file` JSON input.
- If shell quoting differs across Windows PowerShell, cmd, Git Bash, or Unix shells, prefer `--from-file`.

## Safety Rules

- Do not run non-dry-run create/update commands unless the user has asked to actually write to Confluence.
- Do not use `page update --force` unless the user explicitly accepts overwriting server changes.
- Do not delete profiles or templates unless explicitly requested.
- Do not expose secrets from config files or command output.
- When generating examples, use placeholder space keys, page IDs, URLs, and credentials unless the user provided real values.
