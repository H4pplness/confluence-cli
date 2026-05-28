# confluence-cli

CLI tool để tạo và cập nhật trang Confluence với hệ thống template.

## Cài đặt

Cài đặt package đã publish ở global:

```bash
npm install -g @h4pplness/confluence-cli
```

Hoặc cài đặt từ source code local:

```bash
npm install -g .
```

## Bắt đầu nhanh

```bash
# 1. Thiết lập profile
confluence-cli config set

# 2. Xem templates có sẵn
confluence-cli template list

# 3. Xem biến của template
confluence-cli template detail feature-design

# 4. Tạo trang mới
confluence-cli page create \
  --space "DEV" \
  --parent "123456" \
  --title "Module Xác thực" \
  --template "feature-design" \
  --data '{"title":"Module Xác thực","mo_ta_chuc_nang":"...","thiet_ke_api":"..."}'

# Hoặc dùng file JSON
confluence-cli page create --from-file ./input.json
```

---

## Config

### Thiết lập profile

```bash
confluence-cli config set                    # Wizard tương tác
confluence-cli config set --profile dc-prod  # Profile cụ thể
```

Hỗ trợ 3 phương thức xác thực:

| Method | Dùng cho | Header |
|---|---|---|
| `cloud_basic` | Confluence Cloud | `Basic base64(email:apiToken)` |
| `server_basic` | Server / Data Center | `Basic base64(username:password)` |
| `pat` | Server / Data Center v7.9+ | `Bearer <token>` |

### Các lệnh config

```bash
confluence-cli config list                   # Liệt kê profiles
confluence-cli config show                   # Chi tiết active profile
confluence-cli config show --profile dc-prod
confluence-cli config use dc-prod            # Đổi active profile
confluence-cli config delete dc-prod         # Xóa profile
confluence-cli config test                   # Test kết nối
```

---

## Template

### Quản lý templates

```bash
confluence-cli template list                          # Danh sách
confluence-cli template detail feature-design         # Chi tiết + danh sách biến
confluence-cli template detail feature-design --full  # + hiện HTML
confluence-cli template create                        # Tạo mới (interactive)
confluence-cli template create --name my-tpl --file ./my.hbs
confluence-cli template delete my-tpl
confluence-cli template export my-tpl --output ./export/
confluence-cli template import ./my.hbs ./my.json
```

### Cấu trúc template

Mỗi template gồm 2 file lưu trong app data:

**`feature-design.hbs`** - Nội dung HTML (Handlebars):

```html
<h1>{{title}}</h1>
<h2>Mô tả chức năng</h2>
<p>{{{mo_ta_chuc_nang}}}</p>
```

> `{{var}}` - escape HTML | `{{{var}}}` - giữ nguyên HTML/xuống dòng

**`feature-design.json`** - Metadata:

```json
{
  "name": "feature-design",
  "displayName": "Thiết kế tính năng",
  "variables": [
    { "key": "mo_ta_chuc_nang", "label": "Mô tả", "required": true, "type": "text" }
  ]
}
```

**System variables** (tự inject, không cần truyền):

- `{{_generated_at}}` - thời gian tạo
- `{{_template_name}}` - tên template

---

## Page

### Tạo trang mới

```bash
# Qua flags
confluence-cli page create \
  --space "DEV" \
  --parent "123456" \
  --title "Tên trang" \
  --template "feature-design" \
  --data '{"mo_ta_chuc_nang":"...", "thiet_ke_api":"..."}'

# Qua file JSON
confluence-cli page create --from-file ./input.json

# Dry run (preview HTML, không gọi API)
confluence-cli page create --from-file ./input.json --dry-run
```

### Cập nhật trang

```bash
confluence-cli page update \
  --page-id "789012" \
  --title "Tên trang v2" \
  --template "feature-design" \
  --data '{"mo_ta_chuc_nang":"..."}'

confluence-cli page update --from-file ./update.json
```

### Format file JSON (`--from-file`)

**Create:**

```json
{
  "spaceKey": "DEV",
  "parentPageId": "123456",
  "title": "Module Xác thực",
  "templateName": "feature-design",
  "data": {
    "title": "Module Xác thực",
    "mo_ta_chuc_nang": "Xử lý login/logout qua JWT",
    "thiet_ke_api": "POST /auth/login\nPOST /auth/refresh",
    "thiet_ke_database": "Table: users, refresh_tokens"
  }
}
```

**Update:**

```json
{
  "pageId": "789012",
  "title": "Module Xác thực v2",
  "templateName": "feature-design",
  "data": {
    "title": "Module Xác thực v2",
    "mo_ta_chuc_nang": "Nội dung cập nhật..."
  }
}
```

### Lấy thông tin trang

```bash
confluence-cli page get --page-id "789012"
```

---

## Vị trí lưu dữ liệu

| OS | Config & Templates |
|---|---|
| Windows | `%APPDATA%\confluence-cli\` |
| macOS | `~/Library/Application Support/confluence-cli/` |
| Linux | `~/.config/confluence-cli/` |
