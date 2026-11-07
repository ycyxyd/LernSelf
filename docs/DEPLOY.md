# 部署

## 本机开发

```bash
# 后端（默认 8090 端口，离线辅导，非商用模式）
cd server
python -m venv .venv && . .venv/bin/activate
pip install -e ".[dev]"
python -m lernself

# 前端（另开一个终端，5173 端口，/api 自动转给后端）
cd web
npm install
npm run dev
```

打开 http://localhost:5173 ，注册家长账号，设置 PIN，添加孩子。

只想跑一个进程：`cd web && npm run build`，然后启动后端，它会直接提供 `web/dist` 里的网页（http://localhost:8090）。

## 服务器（Docker）

需要一台有公网 IP 的 Linux 服务器，域名的 A 记录指向它，开放 80 和 443 端口。

```bash
cd deploy
cp .env.example .env
nano .env                 # 至少填 DOMAIN、LERNSELF_SECRET、OPERATOR_*、LERNSELF_CORS
docker compose up -d --build
```

Caddy 会自动申请 HTTPS 证书。数据在 `deploy/data/`，备份这个目录即可。

### 接 DeepTutor

```bash
# 1. 生成课程 MCP 密钥，填进 .env 的 LERNSELF_CURRICULUM_KEY
openssl rand -hex 32

# 2. .env 里设置
#    TUTOR_BACKEND=deeptutor
#    DEEPTUTOR_URL=http://deeptutor:8001
#    DEEPTUTOR_MCP=lernself

# 3. 启动 DeepTutor
docker compose --profile ai up -d

# 4. 在 DeepTutor 里配置模型供应商：临时打开它的管理界面
#    在 docker-compose.yml 的 deeptutor 下加 ports: ["127.0.0.1:3782:3782", "127.0.0.1:8001:8001"]
#    然后本机执行 ssh -L 3782:localhost:3782 -L 8001:localhost:8001 你的服务器，浏览器打开 http://localhost:3782
#    配好模型后把 ports 删掉，重新 up -d

# 5. 让 DeepTutor 能查课程图谱
cp deeptutor/mcp.json data/deeptutor/user/settings/mcp.json   # 把里面的密钥换成第 1 步的值
docker compose --profile ai restart deeptutor
```

如果 DeepTutor 开了登录，把它的账号填到 `DEEPTUTOR_USERNAME` / `DEEPTUTOR_PASSWORD`。DeepTutor 连不上或出错时，AI 助教自动改用离线讲解。

### 不用 DeepTutor，直接接模型

```
TUTOR_BACKEND=openai
LLM_BASE_URL=https://你的模型服务/v1
LLM_API_KEY=...
LLM_MODEL=...
```

任何兼容 OpenAI Chat Completions 的接口都可以，包括自建的 vLLM、Ollama。选服务商前先看 [LICENSE-REVIEW.md](LICENSE-REVIEW.md) 第 4 节。

## 商用模式

```
LERNSELF_COMMERCIAL=true
```

服务器只加载 `license.commercial=true` 的内容包，启动日志会列出被跳过的包，「关于与许可」页面也会显示。

## 环境变量

完整列表和说明见 `deploy/.env.example`。最常用的：

| 变量 | 默认 | 说明 |
| --- | --- | --- |
| `LERNSELF_SECRET` | 自动生成 | 令牌签名密钥 |
| `LERNSELF_COMMERCIAL` | `false` | 商用模式 |
| `LERNSELF_CORS` | 本机开发地址 + App | 允许跨域的来源 |
| `TUTOR_BACKEND` | `offline` | `offline` / `openai` / `deeptutor` |
| `TUTOR_DAILY_LIMIT` | `60` | 每个孩子每天问 AI 助教的次数上限 |
| `TUTOR_LOG_DAYS` | `90` | 对话记录保留天数 |
| `LERNSELF_CURRICULUM_KEY` | 空 | 课程 MCP 服务密钥，空则关闭 |
| `LERNSELF_VOCAB_DIR` | `content/vocab` | 单词词库目录 |
| `OPERATOR_NAME` / `_ADDRESS` / `_EMAIL` | 空 | Impressum 和隐私说明 |
