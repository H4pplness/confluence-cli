# confluence-cli

CLI tool để tạo trang Confluence từ template hoặc HTML storage-format, và cập nhật trang hiện có qua file HTML storage-format đã download.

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

# Download, sửa, rồi cập nhật một trang hiện có
confluence-cli page get --page-id "789012" --download
confluence-cli page update --file ./confluence-pages/789012-v3-ten-trang.html --dry-run
confluence-cli page update --file ./confluence-pages/789012-v3-ten-trang.html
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

# Không dùng template: tạo từ file Confluence storage HTML
confluence-cli page create \
  --space "DEV" \
  --parent "123456" \
  --title "Tên trang" \
  --file ./page.html

# Không dùng template: truyền storage HTML trực tiếp
confluence-cli page create \
  --space "DEV" \
  --title "Tên trang" \
  --html "<p>Nội dung trang</p>"

# Dry run (preview HTML, không gọi API)
confluence-cli page create --from-file ./input.json --dry-run
```

### Cập nhật trang

```bash
# Download raw Confluence storage HTML và metadata
confluence-cli page get --page-id "789012" --download

# Sửa file .html đã download, sau đó dry-run
confluence-cli page update --file ./confluence-pages/789012-v3-ten-trang.html --dry-run

# Push file đã sửa lên Confluence
confluence-cli page update --file ./confluence-pages/789012-v3-ten-trang.html

# Tùy chọn: đổi title khi cập nhật body HTML
confluence-cli page update --file ./confluence-pages/789012-v3-ten-trang.html --title "Tên trang v2"
```

Mặc định page được download vào `./confluence-pages/`, gồm một file `.html` chứa body và một file `.meta.json`. Metadata lưu page ID, title, version, URL và profile name. `page update --file` sẽ so version lúc download với version hiện tại trên server và dừng nếu page đã thay đổi; chỉ dùng `--force` khi bạn chủ động muốn ghi đè bằng file local.

### Format file JSON tạo trang (`--from-file`)

**Create:**

Dùng template:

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

Không dùng template, truyền `contentFile`:

```json
{
  "spaceKey": "DEV",
  "parentPageId": "123456",
  "title": "Module Xác thực",
  "contentFile": "./page.html"
}
```

Hoặc truyền trực tiếp `htmlContent`:

```json
{
  "spaceKey": "DEV",
  "title": "Module Xác thực",
  "htmlContent": "<h1>Module Xác thực</h1><p>Nội dung trang</p>"
}
```

`spaceKey` và `title` là bắt buộc. Chỉ truyền đúng một nguồn nội dung: `templateName`, `contentFile`, hoặc `htmlContent`. `parentPageId` là tùy chọn. Nội dung phải dùng Confluence storage-format HTML.

### Lấy thông tin trang

```bash
confluence-cli page get --page-id "789012"
confluence-cli page get --page-id "789012" --raw
confluence-cli page get --page-id "789012" --download
confluence-cli page get --page-id "789012" --download --output ./docs
```

---

## Vị trí lưu dữ liệu

| OS | Config & Templates |
|---|---|
| Windows | `%APPDATA%\confluence-cli\` |
| macOS | `~/Library/Application Support/confluence-cli/` |
| Linux | `~/.config/confluence-cli/` |
