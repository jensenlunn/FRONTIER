# FRONTIER

[English](README.md) | **简体中文**

**一个零卡片、透明化的 AI 前沿门户与接地语义模型顾问，构建于无边界实时 WebGL 世界之中——基于 Vite 6、Three.js、自定义 GLSL 着色器与 Cloudflare Workers。**

在线站点：[loop.gv.uy](https://loop.gv.uy/)

> **数据快照：** `2026-12-24` · **已索引 42 个模型**（`10` 个每日核验旗舰 + `32` 个目录/同门/历史模型，分布于 `10` 个实验室分片） · **包版本：** `1.1.0`（最新里程碑 tag：`v1.2.0`）

## 多语言简介

- **English (`en`)**: FRONTIER maps 10 leading Global and China AI labs inside a real-time obsidian mirror sea, volumetric mist, Antarctic aurora, and 28K-particle WebGL scene, paired with a streaming Cloudflare Workers AI + Qdrant semantic model advisor (`FRONTIER AI`).
- **中文 (`zh`)**: FRONTIER 在实时 WebGL 黑曜石镜海、低空体积雾、液态丝绸南极极光与 28,000 粒子星群世界中呈现全球与中国 10 大 AI 实验室旗舰模型，并内置基于 Cloudflare Workers AI 与 Qdrant 的流式语义顾问（`FRONTIER AI`）。
- **العربية (`ar`)**: بوابة ذكاء اصطناعي شفافة بلا بطاقات تستعرض أبرز 10 مختبرات عالمية وصينية داخل مشهد WebGL فوري، مع مستشار دلالي متدفق (`FRONTIER AI`) مدعوم بـ Cloudflare Workers AI وQdrant.
- **Français (`fr`)**: Portail IA transparent sans cartes réunissant 10 laboratoires mondiaux et chinois dans une scène WebGL temps réel (mer miroir, brume volumétrique, aurore australe, 28K particules), accompagné d’un conseiller sémantique en streaming (`FRONTIER AI`).
- **Русский (`ru`)**: Прозрачный AI-портал без карточек, объединяющий 10 ведущих мировых и китайских лабораторий в WebGL-сцене реального времени, со встроенным потоковым семантическим советником (`FRONTIER AI`) на базе Cloudflare Workers AI и Qdrant.
- **Español (`es`)**: Portal de IA transparente sin tarjetas que reúne 10 laboratorios globales y chinos en un mundo WebGL en tiempo real, junto con un asesor semántico en streaming (`FRONTIER AI`) impulsado por Cloudflare Workers AI y Qdrant.

## 核心特性

### 实时 3D 世界（`src/scene/AetherScene.js`）
- **无垠黑曜石镜海**：`220 × 220` 镜面水体平面，集成反射光线虹彩映射、大范围粒子反光、6 槽指针同心涟漪缓冲（`RIPPLE_SLOTS = 6`）、水下焦散与 Blueprint 建筑线框网格。
- **液态丝绸南极极光（`Aurora Australis`）**：自治 `32s` 周期的全天域极光着色器，结合持续倾角/轨道漂移与 C∞ 旋转波 FBM。
- **贴水低空体积雾**：三层相位错开的程序化低空雾层，由 `256 × 256` 雾噪声纹理（`_createMistNoiseTexture(256)`）驱动，响应径向光波脉冲并在 Blueprint 模式下平滑消隐。
- **28,000 粒子 GPU 星群（`PARTICLE_COUNT = 28000`）**：完全由顶点着色器驱动，在四种形态（环面结、双螺旋塔、行星轨道环、波浪地平线）间以 `8.2s` 周期自治演化，并支持光标排斥。
- **虹彩液态玻璃碑体（Monolith）**：实时有机形变与菲涅耳色散，随 Reality（`11.5s`）↔ Blueprint（`7.4s`）自治切换及 `6.8s` 径向呼吸脉冲同步律动。
- **渲染器校准**：采用 `ACESFilmicToneMapping`（`exposure: 1.12`）、自适应 `antialias`（`dpr < 1.5`），并在揭幕幕布后预编译着色器（`renderer.compile`）以避免首帧卡顿。

### 零卡片门户、编排与排版（`index.html`, `src/ui/`, `src/styles/`）
- **径向流光首屏揭幕（`EntryReveal.js`, `entry.css`）**：等待自托管 `@fontsource/*` 字体（超时 `1200ms`）与前两帧 WebGL 就绪（超时 `1500ms`）后，从右上角微光球扩散 `920ms` 径向 mask 光波；刷新或复用会话时自动跳过幕布（`data-entry="refresh"`），`prefers-reduced-motion` 下退化为 `200ms` 透明度淡出。
- **右上角一体化触发器（`FRONTIER` → `FRONTIER AI`）**：右锚点词标通过 `min-width` 锁定防抖动，旁侧配备旋转的 6 色虹彩微光球。桌面端悬停/聚焦时以 CSS Grid 轨道丝滑展开 `FRONTIER AI`；触控设备默认展开。快捷键：`/`（关闭且焦点不在输入框时）、`Cmd/Ctrl + K`、`ESC`（关闭并归还焦点）。
- **量子粒子群变文字（`SwarmTextMorph.js`）**：按需将实验室名与旗舰模型名光栅化为高 DPI 离线精灵（`MAX_MORPH_PTS = 1350`），沿**二次贝塞尔曲线 + 正弦涡旋扰动**轨迹飞跃凝聚，分 3 个色彩桶批处理渲染，辅以 20 颗环绕余烬精灵、`IntersectionObserver` 视口裁剪（`rootMargin: '250px 0px'`）与 `6200ms` 跨屏 AI 聚光灯扫掠。
- **磁吸滚动编排（`MagneticScrollController.js`）**：零劫持 5 态 FSM（`IDLE`、`USER_SCROLL`、`SETTLE_WAIT`、`MAGNETIC_GLIDE`、`SUSPENDED`），惯性结束后温和吸附至 4 个舞台：
  1. 主视觉（`#vista`）
  2. 全球 AI 实验室（`.stage-left`）：**OpenAI、Anthropic、DeepMind、xAI、Mistral**
  3. 中国 AI 实验室（`.stage-right`）：**DeepSeek、Qwen、Kimi、Zhipu、MiniMax**
  4. 地平线页脚与模型中心（`#horizon`）：**Hugging Face、ModelScope、Ollama、Civitai**、每日核验时间戳（`LAST_CHECKED`）以及 `BEYOND` 传送门（**Briarhold**、**Exit Lens**）。
- **自托管设计系统（`src/styles/main.css`, `vite.config.js`）**：在 `#04070c` 底色上构建零卡片透明排版，集成 `@fontsource/syne`（700/800）、`@fontsource/plus-jakarta-sans`（400/500/600）与 `@fontsource/jetbrains-mono`（400/500）。自定义 Vite 插件 `preloadCriticalFonts` 预加载 7 个 `.woff2` 字体文件，PostCSS 插件将 `@fontsource` 的 `@font-face` 设为 `font-display: block`。

### FRONTIER AI 语义顾问（`src/ui/FrontierCommand.js`, `worker/index.js`）
- **零卡片流式命令帷幕**：通过 SSE（`text/event-stream`）连接 `POST /api/ask`（支持 JSON 自动回退），内置 `AbortController` 竞态取消、4 个预设提示词（`Coding & Agents`、`3D / WebGL`、`Open-Weight`、`1M Context`）、`10Hz` 思考耗时遥测、可点击向量匹配信号徽章，以及一键 `MORPH` 跨屏跳转至推荐实验室。
- **粒子凝聚成字流式渲染（`ParticleTextStream.js`）**：基于定容 SoA 环形缓冲（`MAX_ACTIVE_PARTICLES = 1600`）与 256 容量字形 LRU 缓存，将流式 token 沿**二次贝塞尔曲线 + 正弦涡旋扰动**凝聚为清晰 DOM 文字，前沿附带 18 颗余烬微粒。
- **无边框 WebGL 边缘流光（`FrontierAura.js`）**：Apple Intelligence 风格层流边缘光晕，以 `0.5×` CSS 分辨率运行并采用双 VBO 架构（稳态 4 边 `104px` 条带，波前过渡切回全屏三角形），`idle` 态自动停用 rAF：
  - **揭幕波（Intro Wave）**：自 `.frontier-dot` 向外扩散 `920ms`
  - **开启波（Open Wave）**：自触发原点向外绽放 `1250ms`（`mix(sCurve, quadOut, 0.58)`）
  - **提交波（Submit Wave）**：自 `<input>` 实时光标坐标（`_caretMirror`）发射 `1250ms` 因果冲击波（暖问冷答色板）
  - **收拢波（Close Wave）**：向微光球内缩收拢 `920ms`

### 边缘 RAG、接地约束与安全管线（`worker/index.js`）
- **Workers AI 模型路由**：
  - 主对话模型：`@cf/zai-org/glm-4.7-flash`（`chat_template_kwargs: { enable_thinking: false }`、`temperature: 0`、`max_tokens: 896`）
  - 回退模型链：`@cf/meta/llama-4-scout-17b-16e-instruct` → `@cf/meta/llama-3.3-70b-instruct-fp8-fast`
  - 向量嵌入模型：`@cf/baai/bge-m3`（同步时每批 `20` 条）
  - 按 `site_info`、`off_topic`、单模型查询、3 模型对比与 4–5 模型榜单动态生成仅限上限（ceiling-only）的长度提示词。
- **Qdrant 向量检索与增量同步**：
  - 集合名：`frontier_models`（`Cosine`、`QDRANT_MIN_TOP_SCORE = 0.54`、`with_payload: ['model']` 投影以压缩载荷）。
  - 基于 SHA-256 `contentHash` 的增量同步（`POST /api/sync` 支持 `?force=true` 或 `{ force: true }`；Cron 为每日 `0 0 * * *` UTC（北京时间 `08:00 CST` / 冬令时 `16:00 PST` / 夏令时 `17:00 PDT`））。仅对新增或变更档案重新向量化与 upsert，完整 scroll 后安全清理过期 ID。
  - **CJK Bigram 词法回退**：模块启动预计算小写检索文本，针对中文连续字符提取 2 字 bigram，确保 Qdrant 不可用时仍能准确排序。
- **闭世界接地与查询理解**：
  - 3 模式意图路由（`model_advisor`、`site_info`、`off_topic`），输出自动清洗 `<think>`/Markdown 并归一化排名标记（`#1` → `1.`）。
  - **11 步硬过滤与时效排序**：发布年份/时效意图、指定实验室（通过 `src/data/labRegistry.js` 统一中英与产品线别名）、排除实验室、区域（`Global`/`China`）、排除区域、开源/闭源权重、`1M+` 上下文、原生音视频输入、向量嵌入专模及网络安全专模；通用查询自动隔离非对话专用模型，对 `wantsLatest` 施加候选池相对时效加权并在 Top 3 保留当前旗舰对照，命中 0 项时显式返回 `Unmet Constraints` 与 `Year Constraint` 提示。
  - **多模型直接对比**（`2–5` 模型）、`untrackedMention` 未收录提示与预计算 `GLOBAL_INDEX_LEADERS` 边界（`speed`、`cheapestBlended`、`lmArenaText`、`aaIndexV51`）。
  - **AA Intelligence Index 版本标签**：旗舰默认 `v5.1`，历史/扩展条目显式标注 `v5.0.1`、`v4.3`、`mid-2026`、`legacy`，防止跨量纲误比。
- **边缘缓存、限流与访问控制**：
  - Cloudflare `caches.default` 边缘缓存（`ASK_CACHE_TTL_SEC = 3600`），缓存键包含 `CATALOG_CACHE_VERSION`（含 `PROFILE_DOC_VERSION = 'v2'`）、当前对话模型、语言桶（`zh`/`en`）、经 NFKC 与实验室同义词折叠的归一化查询及流式标识；写入门禁确保未接地的 `model_advisor` 回答不会入缓存。
  - 严格 Origin 白名单（`loop.gv.uy`、`.loop.gv.uy`、`localhost`、`127.0.0.1`）与 IP 滑动窗口限流（`20 req / 60s`）。
  - `POST /api/sync` 使用常量时间 `Authorization: Bearer ${SYNC_SECRET}` 鉴权；错误响应与 `GET /api/health` 均已脱敏，不暴露内部后端细节。

## 已核验模型注册表（`2026-12-24`）

`src/data/modelProfiles.js` 将 **`benchmarks.json`（`10` 个当前旗舰）** 与 **`src/data/catalog/*.json`（`10` 个实验室分片共 `32` 个同门/开源/历史模型，经 `src/data/catalog/index.js` 聚合）** 合并为 **42 个索引档案**。首页 `src/data/flagshipModels.js` 当前展示的 10 大旗舰目标如下：

| 阵营 | 实验室 | 当前旗舰 | AA Index (`v5.1`) | LMArena Elo | 输出速度 (`tok/s`) | 混合单价 (`$/1M`) |
| :--- | :--- | :--- | ---: | ---: | ---: | ---: |
| 全球 | OpenAI | `GPT-6.3 Astra` | `61` | `1552` | `52` | `$16.00` |
| 全球 | Anthropic | `Claude Opus 5.6` | `65` | — | `128` | `$8.00` |
| 全球 | DeepMind | `Gemini 4 Carbon` | `55` | `1528` | `93` | `$8.00` |
| 全球 | xAI | `Grok 4.7` | `34` | `1442` | `83` | `$3.00` |
| 全球 | Mistral | `Mistral 5 Flash` | `37` | — | `175` | `$0.308` |
| 中国 | DeepSeek | `DeepSeek-V4.1-Flash` | `38` | — | `246` | `$0.525` |
| 中国 | Qwen | `Qwen4-Max` | `39` | — | `86` | `$2.12` |
| 中国 | Kimi | `Kimi K3.1 Pro` | `43` | `1485` | `37` | `$4.00` |
| 中国 | Zhipu | `GLM-5.4` | `37` | — | `100` | `$2.15` |
| 中国 | MiniMax | `MiniMax M4` | `43` | `1458` | `84` | `$1.38` |

`benchmarks.json` 跟踪来源：`LMArena`、`Artificial Analysis`、`SWE-bench Verified`、`LiveCodeBench`、`GPQA Diamond` 与 `Official Model Cards`。

## 项目结构

```text
.
├── index.html                        # 零卡片布局、一体化 FRONTIER AI 触发器与对话帷幕
├── public/
│   ├── _headers                      # 静态资源不可变缓存与安全响应头
│   └── favicon.svg                   # Aether Monolith SVG 图标
├── src/
│   ├── main.js                       # 应用启动、自治节拍、滚动渐隐与首屏揭幕编排
│   ├── audio/SoundEngine.js          # 可选程序化 Web Audio 合成引擎（当前未默认挂载）
│   ├── data/
│   │   ├── flagshipModels.js         # 10 大首页旗舰映射与 LAST_CHECKED 日期
│   │   ├── benchmarks.json           # 旗舰模型多维基准数据与来源
│   │   ├── labRegistry.js            # 统一 10 家实验室中英/产品线别名与 inferTaskType
│   │   ├── catalog/                  # 10 个实验室分片 JSON（32 个目录模型）+ index.js 聚合入口
│   │   └── modelProfiles.js          # 统一 42 模型索引档案、AA 版本标签与 v2 双语向量文档
│   ├── scene/AetherScene.js          # Three.js 场景、极光、体积雾、镜海与 28K 粒子群
│   ├── styles/
│   │   ├── entry.css                 # 首屏揭幕幕布、微光球呼吸与防抖动词标锁定
│   │   └── main.css                  # 字体排印、暖问冷答色板、零卡片布局与帷幕动效
│   └── ui/
│       ├── EntryReveal.js            # 首屏/刷新状态机与径向 mask 揭幕
│       ├── InteractionEngine.js      # 单对象零 GC 阻尼 rAF 指针与滚动循环
│       ├── MagneticScrollController.js # 零劫持 4 阶段磁吸滚动状态机
│       ├── SwarmTextMorph.js         # 实验室名 → 旗舰贝塞尔粒子群变与聚光灯扫掠
│       ├── FrontierCommand.js        # FRONTIER AI 对话框、SSE 流式与光标冲击波
│       ├── FrontierAura.js           # 0.5× 双 VBO WebGL 边缘流光（揭幕/开/提交/关波）
│       └── ParticleTextStream.js     # SoA 环形缓冲粒子凝聚成字流式渲染器
├── tests/                            # 零依赖 Node 回归与目录完整性测试套件
├── worker/                           # 模块化 Cloudflare Worker 后端
│   ├── index.js                      # 轻量路由入口（/api/health、/api/sync、/api/ask）与定时同步
│   ├── config.js                     # 运行时常量、目录摘要哈希与实验室规则
│   ├── httpSecurity.js               # 可配置 ALLOWED_ORIGINS CORS、限流与输入清洗
│   ├── intent.js                     # 意图识别、排除条件、时间意图与多轮上下文解析
│   ├── matching.js                   # 显式模型匹配、词法打分与推荐实验室检测
│   ├── ranking.js                    # 多信号基准排序与指标徽章格式化
│   ├── prompting.js                  # 接地证据块、提示词构造与输出清洗
│   ├── aiClient.js                   # Workers AI 向量化与多模型回退/流式调用
│   ├── qdrantSync.js                 # Qdrant 检索与 contentHash 增量同步（/api/sync）
│   ├── askHandler.js                 # /api/ask 主流程编排、Edge Cache 与 JSON 响应
│   └── askStream.js                  # SSE 流式响应管线与边缘缓存帧写入
├── wrangler.jsonc                    # Cloudflare Workers 静态资源、AI 绑定与定时任务配置
├── vite.config.js                    # Vite 6 构建、Three.js 分包与字体预加载/block 插件
└── package.json                      # 依赖（three、vite、@fontsource/*）与脚本
```

## 本地开发

```bash
npm install
npm test         # 运行零依赖回归与目录完整性测试
npm run dev      # http://localhost:5173
npm run build    # 构建产物输出至 ./dist（base: './'）
npm run preview
```

如需通过 Wrangler 本地调试 Worker API，可复制 `.dev.vars.example` 为 `.dev.vars` 并填入机密变量：

```bash
QDRANT_URL=https://your-cluster.qdrant.io
QDRANT_API_KEY=your-qdrant-api-key
SYNC_SECRET=your-sync-bearer-secret
```

## API 接口

| 方法 | 路径 | 鉴权 / 限制 | 用途 |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/health` | 公开 | 返回 `{ ok, lastChecked, profilesLoaded }` |
| `POST` | `/api/ask` | Origin 白名单 + IP 限流（`20/min`） | 流式（`text/event-stream`）或 JSON 语义模型顾问 |
| `POST` | `/api/sync` | `Authorization: Bearer ${SYNC_SECRET}` | 增量 `contentHash` Qdrant 同步（支持 `?force=true` 或 `{ force: true }` 全量重建） |

## 配置与部署

- **Cloudflare Workers Static Assets + Workers AI**（主部署方式，配置见 `wrangler.jsonc`，`compatibility_date: 2026-12-18`，Worker 名称 `frontier`，Cron `0 0 * * *` UTC）：
  - **Binding**：`AI`（Workers AI）、`ASSETS`（`./dist`，SPA 回退，`run_worker_first: ["/api/*"]`）
  - **Vars**：`QDRANT_COLLECTION`（`frontier_models`）、`EMBED_MODEL`（`@cf/baai/bge-m3`）、`CHAT_MODEL`（`@cf/zai-org/glm-4.7-flash`）、`ALLOWED_ORIGINS`（`loop.gv.uy,.loop.gv.uy`，自托管可替换为自定义域名，`localhost`/`127.0.0.1` 始终放行）
  - **Secrets**：`QDRANT_URL`、`QDRANT_API_KEY`、`SYNC_SECRET`
  ```bash
  npm run build && npx wrangler deploy
  ```
- **纯静态托管**：`./dist` 使用相对路径 `base: './'` 并附带 `public/_headers`（`/assets/*` 不可变缓存、HTML `must-revalidate`，以及 `X-Content-Type-Options`、`Referrer-Policy`、`Permissions-Policy` 安全头）。纯静态托管仅运行完整 3D 门户，`/api/*` 需配合 Worker 后端。

## 版本与已知备注

- `package.json` 版本为 `1.1.0`，最新里程碑 tag / Release 为 `v1.2.0`（`FRONTIER AI & Bidirectional Aura`）。
- `src/audio/SoundEngine.js` 提供可选的程序化 Web Audio 合成音效（drone 与 chime），当前为独立模块，尚未挂载到 `src/main.js`。
- `ParticleTextStream.js` 与 `SwarmTextMorph.js` 仅在初始化时检测一次 `prefers-reduced-motion`；`EntryReveal`、`FrontierAura` 与 `MagneticScrollController` 支持运行时动态响应。
- `src/data/benchmarks.json` 中的 `GPT-6.3 Astra` 后续可补充短别名 `gpt-6.3`，以增强单 token 精确匹配率。

## 开源协议

本项目基于 [MIT License](./LICENSE) 开源。
