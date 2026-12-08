# Victor API 控制台（React + shadcn/ui）

根目录 Vue 控制台的重构版本：React 19 + Vite + TypeScript，界面全部使用 shadcn/ui（`base-nova`，Base UI）。

## 启动

```bash
npm install
npm run dev        # http://127.0.0.1:5174
```

| 命令 | 作用 |
|---|---|
| `npm run dev` | 开发服务器，端口 5174（旧版 Vue 工程用 5173，可同时运行对比） |
| `npm run build` | 类型检查 + 生产构建，输出到 `dist/` |
| `npm run preview` | 预览生产构建，端口 4174 |
| `npm run typecheck` | 仅类型检查 |
| `npm run lint` | ESLint |
| `npm test` | Vitest 单元测试（计费 / 格式化纯函数、ApiClient 刷新与多标签页同步、URL 状态、预取、登录后进度屏）；`npm run test:watch` 为监听模式 |

开发服务器绑定 `127.0.0.1`：登录密码在浏览器内用 Web Crypto 加密，必须在 HTTPS 或 localhost 下运行。

## 后端代理

开发环境下 `/api` 由 Vite 代理到 `API_PROXY_TARGET`（见 `.env.development`，默认 `http://70.39.180.109:3000`）。该变量只在 `vite.config.ts` 中读取，不会打包进前端代码。临时指向其他后端：

```bash
API_PROXY_TARGET=http://localhost:3000 npm run dev
```

## 生产部署

`dist/` 是纯静态文件，部署时需要：

1. **同源反向代理 `/api`** 到后端。刷新凭据是 httpOnly Cookie，前端请求全部使用相对路径 `/api/...`，不能跨域部署。
2. **SPA 回退**：所有未命中静态文件的路径返回 `index.html`（客户端路由）。

Nginx 示例：

```nginx
location /api/ {
  proxy_pass http://backend:3000;
  proxy_set_header Host $host;
}
location / {
  root /srv/api-console/dist;
  try_files $uri /index.html;
}
```

登录、注册和找回密码页面从 `GET /api/status` 读取 Turnstile 开关和公开站点密钥。启用后，`POST /api/user/login`、`POST /api/user/register`、`GET /api/verification` 和 `GET /api/reset_password` 都通过查询参数 `turnstile` 将令牌传给后端校验。Nginx 白名单按方法和路径匹配，反代保留查询参数。这四个接口的访问日志应省略查询参数。

Turnstile 脚本和 iframe 由浏览器从 `https://challenges.cloudflare.com` 加载。部署若设置了 CSP，需允许该域名用于脚本和 iframe。

## 目录

```
src/
├── api/                  # ApiClient（request.ts）、多标签页同步（auth-sync.ts）与按业务划分的请求函数
├── api/schemas/          # 接口响应的 Zod schema；类型全部由 z.infer 推导，不再手写
├── queries/              # 按模块的 TanStack Query queryOptions 工厂与 QueryClient（client.ts）
├── domain/               # 业务规则纯函数：计费表达式、VIP 等级、余额续航、日志元数据、密钥表单等
├── utils/                # 与业务无关的工具：数字 / 金额格式化、日期、时间范围、剪贴板
├── lib/                  # 路由辅助、shadcn 的 cn()
├── hooks/                # 登录态（useSyncExternalStore）、URL 查询参数状态、侧栏悬停预取
├── components/ui/        # 由 shadcn CLI 生成后按设计系统手工调整过（文件头有说明）；重新 add 会覆盖这些修改，需要手动合并
├── components/app-shell/ # 侧栏展开状态、悬停防抖等外壳逻辑
├── styles/               # motion.css（缓动、浮层进出、骨架扫光）、shell.css（侧栏与右上角状态卡）、login-progress.css（登录后进度屏）
├── components/           # 侧栏、顶栏、统计卡、分页等通用组件
├── layouts/app-layout.tsx
├── pages/                # 登录、总览、API 密钥、用量记录、个人信息、404（按路由懒加载）
└── router.tsx            # 路由表、登录守卫、页面标题
```

## 约定

- 登录态只存在内存里的 `ApiClient`（`src/api/request.ts`），React 通过 `useAuth()` 订阅；身份变化时自动清空除站点配置外的全部查询缓存。
- 登录后进度屏：只有在本标签页完成登录（密码或两步验证）时，才会在跳转到控制台期间显示全屏进度屏（`components/login-progress.tsx`，Blip 沿刻度条奔跑）；刷新页面恢复会话、其他标签页同步过来的登录仍只显示骨架屏。进度跟随真实加载：目标页面的代码加载完之前不超过 42%，首屏请求结束之前不超过 90%，全部就绪后才跑满并揭开。首屏请求在页面出现 2.5 秒后仍未结束则直接放行，整体最长 8 秒；这些阈值和判定逻辑在 `lib/login-progress.ts`，有单元测试。两端都是转场：进场时登录页留在进度屏下面，表单上浮淡出、背景 0.3 秒盖严后才跳转（`router.tsx` 的 `GuestOnly`，等待期间目标页面的代码和首屏数据已在并行加载），左上角品牌与登录页同位置同尺寸所以不动；揭开时进度条下沉，品牌滑到控制台自己的品牌上（侧栏 Logo，或手机顶栏的 Logo 和文字，靠 `app-brand.tsx` 的 `data-brand` 标记定位），侧栏、顶栏和页面区块依次升起（被进度屏盖住期间页面区块的入场动画是暂停的）。`docs/login-progress.html` 是它的独立演示页（单文件、不依赖后端，从登录页点击登录走完整个流程，可重播、慢放、定格到任意进度），样式、进度逻辑和转场与组件一比一，改动组件时需同步。
- 多标签页：登录、退出、刷新令牌轮换通过 `BroadcastChannel("mltvrs_auth")` 通知其他标签页；会改动刷新 Cookie 的请求（登录、刷新、退出）用 Web Locks 跨标签页串行，避免两个标签页同时轮换同一个刷新令牌。收到“已过期”的标签页会先自己刷新确认，不直接信任广播。
- 服务端数据统一走 TanStack Query：页面通过 `src/queries/*` 的 `queryOptions` 工厂取数（`useQuery(keyQueries.list(page))`），不要在组件里手写 query key；`/api/status` 全局共享 5 分钟，个人资料在页面间共享，卸载即取消请求；只有网络错误、429、5xx 会自动重试一次。
- 新增接口：先在 `api/schemas/` 写 schema 并导出 `z.infer` 类型，再在 `api/` 写请求函数，最后在 `queries/` 写工厂。
- 筛选、分页、时间范围、详情抽屉 ID 存在 URL 查询参数里（`useSearchState` + 每页的字段表，如 `pages/usage/search.ts`），刷新和分享链接可还原；非法参数按字段回退到默认值。
- 侧栏悬停 80 ms 或获得焦点时按 `pages/prefetch.ts` 预取目标页的首屏数据。只预取轻量查询；全量扫描（用量合计、趋势、热力图）不预取。依赖“现在”的查询用 `minuteAnchor()` 对齐到分钟，预取与页面挂载得到同一个 key。
- 完整密钥（查看密钥）和编辑前的密钥详情直接请求、不进入缓存；关闭弹窗即从内存清除。
- 主题偏好保存在 `localStorage` 的 `api-console-theme`（与旧版同名），只有浅色 / 深色两档，点右上角圆形按钮切换；首次访问按系统偏好决定初始值。
- 视觉 token（色阶、圆角、字重补偿、缓动、阴影）集中在 `src/index.css`，设计基准是根目录的 `demo.html`。

## 参考文档之外的接口

「模型列表」页面用到两个 `newapi_backend_api_reference_for_claude.md` 未收录的只读接口，字段已按上游源码（QuantumNous/new-api）与部署实例的实际回包核对：

| 方法 | 路径 | 用途 | 说明 |
|---|---|---|---|
| GET | `/api/pricing` | 模型价格、厂商、分组倍率、接口类型 | `vendors`、`group_ratio`、`supported_endpoint` 与 `data` 同级返回；价格表达式（`billing_mode: "tiered_expr"`）的系数为美元 / 1M tokens，`fixed(x)` 为美元 / 次 |
| GET | `/api/perf-metrics/summary?hours=24` | 各模型近 24 小时成功率、平均耗时、输出速度 | 只包含有调用的模型；不提供首响耗时（TTFT） |

价格表达式只解析 `[条件 ?] tier("名称", p * x + c * y …) [: …]` 与 `fixed(x)` 两种形式，其余表达式在页面上原样展示。
