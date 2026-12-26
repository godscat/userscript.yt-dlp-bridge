# yt-dlp Bridge HTTP 协议

本仓库只实现发送端（浏览器 userscript）。接收端在 Windows 上运行，负责站点配置、Cookie 处理、选择 yt-dlp 版本并实际下载。

发送端默认连接 `http://127.0.0.1:17826`。协议版本为 `1`。

## 约定

- 接收端只监听回环地址，不对局域网或公网暴露。
- 传输格式为 UTF-8 JSON，请求头 `Content-Type: application/json`。
- 除配对接口外，所有接口都需要 `Authorization: Bearer <token>`。
- token 由发送端生成（32 字节 CSPRNG，64 位十六进制字符串），在配对时交给接收端；接收端至少保存其 SHA-256，不要保存明文，也不要写日志。
- 接收端只根据 `url` 判断站点并应用配置；发送端不发送 profile、Cookie 文件路径或下载参数。
- 响应使用 `2xx` 表示接受成功，错误响应建议统一为：

```json
{
  "ok": false,
  "error": {
    "code": "PAIR_CODE_INVALID",
    "message": "配对码无效或已过期"
  }
}
```

## 配对

接收端在自己的界面显示一个一次性配对码（建议 6 位数字），有较短有效期（建议不超过 5 分钟），并限制尝试次数。用户把配对码填入发送端。

发送端生成长期 token 和稳定的 `clientId`，调用：

```http
POST /api/v1/pair
```

```json
{
  "protocolVersion": 1,
  "code": "123456",
  "token": "4f1d...64位十六进制...",
  "client": {
    "id": "b86b...",
    "name": "yt-dlp Bridge"
  }
}
```

接收端校验配对码后保存 token 的哈希，并返回：

```json
{ "ok": true, "message": "配对成功" }
```

错误码建议：

- `PAIR_CODE_INVALID`：配对码错误
- `PAIR_CODE_EXPIRED`：配对码过期或已被使用
- `PAIRING_CLOSED`：接收端当前未开启配对
- `TOO_MANY_ATTEMPTS`：尝试次数过多

配对成功后，发送端把接收端地址和 token 保存在 ScriptCat 的 GM 存储中。配对失败时不修改原有配对。同一个 `clientId` 再次配对时，接收端应替换它之前保存的 token。

发送端的“忘记本机配对”只清除本机 token，不发网络请求；接收端如要主动撤销，应由接收端自己的管理界面处理。

## 提交下载

```http
POST /api/v1/submit
Authorization: Bearer <token>
```

```json
{
  "protocolVersion": 1,
  "clientId": "b86b...",
  "url": "https://www.douyin.com/video/7xxxxxxxxxxxxxxxxx",
  "pageUrl": "https://www.douyin.com/?recommend=1",
  "site": "www.douyin.com",
  "title": "页面标题",
  "cookies": [
    {
      "name": "ttwid",
      "value": "...",
      "domain": ".douyin.com",
      "path": "/",
      "secure": true,
      "httpOnly": false,
      "session": false,
      "expirationDate": 1798765432.123
    }
  ]
}
```

字段说明：

| 字段 | 说明 |
| --- | --- |
| `url` | 实际要交给 yt-dlp 的地址。抖音为解析后的详情页地址，其他站点一般为当前页地址 |
| `pageUrl` | 触发按钮时用户所在页面的地址，供接收端设置 Referer 等使用 |
| `site` | `URL.hostname`，接收端可用它匹配站点配置；没有配置时回退默认配置 |
| `title` | 当前页面标题，可选 |
| `cookies` | 发送端从当前浏览器读取的站点 Cookie；读取失败时可能省略或为空数组。接收端应能忽略它并使用自己的 Cookie 配置 |
| `clientId` | 配对时发送的客户端标识，用于区分多个已配对浏览器 |

接收端应校验 token、URL 协议（只接受 `http:`/`https:`）和请求体大小，然后尽快返回，不要在 HTTP 请求中等待下载完成：

```json
{
  "ok": true,
  "taskId": "optional-task-id",
  "message": "已加入下载队列"
}
```

发送端把 `message` 显示给用户；没有 `message` 时显示默认成功提示。`401` 表示 token 已失效，发送端会清除本地 token 并要求重新配对。

## Cookie 说明

发送端会先尝试分别读取目标地址和站点根地址可用的 Cookie，再去重。请求中默认包含 Cookie；如果用户拒绝 ScriptCat 的 Cookie 访问权限，发送端仍会继续提交，只是 `cookies` 为空。

接收端的站点配置仍然是 Cookie 的来源和优先级的最终决定者。例如某站点配置了 Cookie 文件，可以忽略发送端传来的浏览器 Cookie。

把浏览器 Cookie 写成 yt-dlp 可读的 Netscape 格式时，需要注意：

- Cookie 的 `domain` 保持浏览器返回的原值（可能带前导点）。
- `path` 保持原值。
- `httpOnly` 为 `true` 时，Netscape 行首使用 `#HttpOnly_`。
- `session` 为 `true` 或没有 `expirationDate` 时，过期时间写 `0`。
- `value` 不应做 URL 编码或额外转义。
- Cookie 是敏感数据，不要记录到日志。

## 健康检查（可选）

```http
GET /api/v1/health
```

```json
{
  "ok": true,
  "protocolVersion": 1,
  "service": "yt-dlp-bridge"
}
```

该接口不要求 token，用于接收端自身监控或未来的连接诊断。发送端 v1 不依赖它。

## 版本演进

`protocolVersion` 目前为 `1`。接收端遇到不支持的版本应返回 `400`。后续如果增加进度查询、批量提交等能力，使用新的接口路径，不改变上述字段的现有含义。
