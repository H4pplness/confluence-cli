# confluence-cli

A CLI tool for creating and updating Confluence pages with a template-based workflow.

## Installation

Install the published package globally:

```bash
npm install -g @h4pplness/confluence-cli
```

Or install from a local checkout:

```bash
npm install -g .
```

## Quick Start

```bash
# 1. Configure a profile
confluence-cli config set

# 2. List available templates
confluence-cli template list

# 3. Inspect template variables
confluence-cli template detail feature-design

# 4. Create a new page
confluence-cli page create \
  --space "DEV" \
  --parent "123456" \
  --title "Authentication Module" \
  --template "feature-design" \
  --data '{"title":"Authentication Module","mo_ta_chuc_nang":"...","thiet_ke_api":"..."}'

# Or use a JSON file
confluence-cli page create --from-file ./input.json
```

---

## Config

### Set Up a Profile

```bash
confluence-cli config set                    # Interactive wizard
confluence-cli config set --profile dc-prod  # Specific profile name
```

The CLI supports 3 authentication methods:

| Method | Use case | Header |
|---|---|---|
| `cloud_basic` | Confluence Cloud | `Basic base64(email:apiToken)` |
| `server_basic` | Server / Data Center | `Basic base64(username:password)` |
| `pat` | Server / Data Center v7.9+ | `Bearer <token>` |

### Config Commands

```bash
confluence-cli config list                   # List profiles
confluence-cli config show                   # Show active profile details
confluence-cli config show --profile dc-prod
confluence-cli config use dc-prod            # Switch active profile
confluence-cli config delete dc-prod         # Delete a profile
confluence-cli config test                   # Test the connection
```

---

## Template

### Manage Templates

```bash
confluence-cli template list                          # List templates
confluence-cli template detail feature-design         # Show details and variables
confluence-cli template detail feature-design --full  # Also show generated HTML
confluence-cli template create                        # Create a template interactively
confluence-cli template create --name my-tpl --file ./my.hbs
confluence-cli template delete my-tpl
confluence-cli template export my-tpl --output ./export/
confluence-cli template import ./my.hbs ./my.json
```

### Template Structure

Each template contains 2 files stored in the app data directory:

**`feature-design.hbs`** - HTML content using Handlebars:

```html
<h1>{{title}}</h1>
<h2>Feature Description</h2>
<p>{{{mo_ta_chuc_nang}}}</p>
```

> `{{var}}` escapes HTML | `{{{var}}}` preserves raw HTML and line breaks

**`feature-design.json`** - Metadata:

```json
{
  "name": "feature-design",
  "displayName": "Feature Design",
  "variables": [
    { "key": "mo_ta_chuc_nang", "label": "Description", "required": true, "type": "text" }
  ]
}
```

**System variables** are injected automatically and do not need to be provided:

- `{{_generated_at}}` - generation time
- `{{_template_name}}` - template name

---

## Page

### Create a Page

```bash
# Using flags
confluence-cli page create \
  --space "DEV" \
  --parent "123456" \
  --title "Page Title" \
  --template "feature-design" \
  --data '{"mo_ta_chuc_nang":"...", "thiet_ke_api":"..."}'

# Using a JSON file
confluence-cli page create --from-file ./input.json

# Dry run: preview HTML without calling the API
confluence-cli page create --from-file ./input.json --dry-run
```

### Update a Page

```bash
confluence-cli page update \
  --page-id "789012" \
  --title "Page Title v2" \
  --template "feature-design" \
  --data '{"mo_ta_chuc_nang":"..."}'

confluence-cli page update --from-file ./update.json
```

### JSON File Format (`--from-file`)

**Create:**

```json
{
  "spaceKey": "DEV",
  "parentPageId": "123456",
  "title": "Authentication Module",
  "templateName": "feature-design",
  "data": {
    "title": "Authentication Module",
    "mo_ta_chuc_nang": "Handle login/logout with JWT",
    "thiet_ke_api": "POST /auth/login\nPOST /auth/refresh",
    "thiet_ke_database": "Tables: users, refresh_tokens"
  }
}
```

**Update:**

```json
{
  "pageId": "789012",
  "title": "Authentication Module v2",
  "templateName": "feature-design",
  "data": {
    "title": "Authentication Module v2",
    "mo_ta_chuc_nang": "Updated content..."
  }
}
```

### Get Page Details

```bash
confluence-cli page get --page-id "789012"
```

---

## Data Location

| OS | Config & Templates |
|---|---|
| Windows | `%APPDATA%\confluence-cli\` |
| macOS | `~/Library/Application Support/confluence-cli/` |
| Linux | `~/.config/confluence-cli/` |
