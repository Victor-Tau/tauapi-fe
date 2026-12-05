/**
 * The public model API host users point their SDKs at. The backend's own
 * `server_address` setting is not reliable (it can be localhost), so the
 * console shows this fixed host.
 */
export const API_ORIGIN = "https://api.mltvrsai.com"

/** OpenAI/Claude-compatible SDK base URL shown on the dashboard. */
export const SDK_BASE_URL = API_ORIGIN

/** The key placeholder in the config examples; the dialog highlights it. */
export const KEY_PLACEHOLDER = "你的 API 密钥"

/** Claude Code settings example (~/.claude/settings.json). */
export const CLAUDE_CODE_SETTINGS = JSON.stringify(
  {
    $schema: "https://json.schemastore.org/claude-code-settings.json",
    env: {
      // Claude Code appends /v1/messages itself, so this is the bare host.
      ANTHROPIC_BASE_URL: API_ORIGIN,
      ANTHROPIC_AUTH_TOKEN: KEY_PLACEHOLDER,
      ANTHROPIC_MODEL: "claude-sonnet-5-5",
      CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC: "1",
      CLAUDE_CODE_DISABLE_EXPERIMENTAL_BETAS: "1",
    },
    model: "sonnet",
    modelSettings: {
      "claude-sonnet-5-5": {
        effortLevel: "high",
      },
    },
    skipDangerousModePermissionPrompt: true,
    theme: "dark",
  },
  null,
  2
)

/** Codex config example (~/.codex/config.toml). */
export const CODEX_CONFIG = `# 模型配置
model_provider = "OpenAI"
model = "gpt-6.2-sol"
model_reasoning_effort = "high"
review_model = "codex-auto-review"
service_tier = "default"

# 权限与自动审批
sandbox_mode = "workspace-write"
approval_policy = "on-request"
approvals_reviewer = "auto_review"

# API 网关
[model_providers.OpenAI]
name = "OpenAI"
base_url = "${API_ORIGIN}/v1"
model_catalog_url = "${API_ORIGIN}/v1/models"
wire_api = "responses"
supports_websockets = true
requires_openai_auth = false
# 代理密钥
experimental_bearer_token = "${KEY_PLACEHOLDER}"

# 远程上下文压缩
[model_providers.OpenAI.capabilities]
remote_compaction = "v2"

# 自定义请求头
[model_providers.OpenAI.http_headers]
X-OpenAI-Actor-Authorization = "proxy-managed"

# 功能开关
[features]
api_key_model_discovery = true
async_compaction = true
image_generation = true
goals = true
`
