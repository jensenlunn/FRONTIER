# FRONTIER

[English](README.md) | **简体中文**

**无卡片、全通透的未来感前沿 AI 导航门户与语义模型顾问，悬浮于无垠实时 3D WebGL 黑镜海与以太粒子场之上，基于 Vite 6、Three.js、自定义 GLSL 着色器与 Cloudflare Workers 构建。**

线上地址：[loop.gv.uy](https://loop.gv.uy/)

## 核心特性

### 实时 3D 世界（`src/scene/AetherScene.js`）
- **无垠黑镜海**：`220 × 220` 深邃镜面水体，支持基于反射射线的虹彩倒影、广域粒子柔光倒影、6 槽位鼠标同心涟漪缓冲、水底焦散以及 Blueprint 建筑测绘网格。
- **贴水体积薄雾**：3 层 FBM 程序化低空薄雾以不同相位缓慢漂流，借空气透视建立无界纵深，响应径向光波脉冲散射并在 Blueprint 模式下自动隐去。
- **2.8 万广域 GPU 粒子场**：全 GPU 顶点着色器驱动，采用五次平滑缓动（quintic smootherstep）在 4 大形态（环面结、双螺旋塔、行星轨道环、波浪地平线）间自由变形，辅以 15% 广域星尘外层与光标排斥交互。
- **虹彩液态玻璃核心**：3D Simplex 噪声实时有机形变与菲涅尔光学色散，与自主编排的 Reality ↔ Blueprint 切换和呼吸脉冲同步律动。

### 无卡片门户与动效（`index.html`、`src/ui/`）
- **右上角一体化触发入口（`FRONTIER` → `FRONTIER AI`）**：品牌字标锚定在右上角，左侧保留 `9px` 旋转 6 色虹彩微光球。桌面端悬停或键盘聚焦时，通过 CSS Grid 轨道零抖动平滑展开为 `FRONTIER AI`，停留 `480ms` 后错拍浮现 `Press /` 提示；触屏端默认常驻展示 `FRONTIER AI`。支持 `/`、`Cmd/Ctrl + K` 快捷唤起与 `ESC` 关闭后焦点回弹。
- **粒子群文字变形（`SwarmTextMorph.js`）**：悬停任意实验室名称可实时变形为当前旗舰模型名，从 `FRONTIER AI` 跳转过来时触发聚光灯扫光锁定。
- **磁吸四段式滚动（`MagneticScrollController.js`）**：顺滑衔接 Hero 视界、全球 AI 实验室（**OpenAI、Anthropic、DeepMind、xAI、Mistral**）、中国 AI 实验室（**DeepSeek、Qwen、Kimi、Zhipu、MiniMax**）与居中模型枢纽（**Hugging Face、ModelScope、Ollama、Civitai**）。
- **每日核验时间戳与 `BEYOND` 入口**：页脚自动读取 `src/data/flagshipModels.js` 中的核验日期，并提供悬浮 `BEYOND` 传送门（**Briarhold**）。

### FRONTIER AI 语义顾问（`src/ui/FrontierCommand.js`、`worker/index.js`）
- **无卡片流式对话层**：通过 `/api/ask` 实时 SSE 流式输出，内置 `THINKING` 计时遥测、可点击向量匹配信号条与一键跨页 `MORPH` 定位跳转。
- **量子粒子聚字渲染（`ParticleTextStream.js`）**：流式文本经轻量 Canvas 粒子凝聚为清晰 DOM 排版。
- **双向 WebGL 边缘流光（`FrontierAura.js`）**：无边框、无噪点的 Apple Intelligence 风格层流光晕，按 CSS 像素校准并具备 `idle` / `ambient` / `active` 三态状态机。
  - **打开**：以右上角微光球圆心为锚点向外扩散径向光波（`1250ms`）。
  - **关闭**：对称向内收拢的回收光波（`920ms`），逐边剥离光晕并在光球处触发柔和的珠光吸光脉冲。
- **三模态意图路由与基准重排**：基于 `src/data/benchmarks.json` 与 `src/data/modelProfiles.js` 在 `model_advisor`、`site_info`、`off_topic` 间智能路由，支持每日定时同步任务（`0 0 * * *`）。

## 项目结构

```text
.
├── index.html                          # 无卡片布局、右上角 FRONTIER AI 入口与对话框
├── src/
│   ├── main.js                         # 应用启动、自主节奏与双向滚动渐隐
│   ├── audio/SoundEngine.js            # 可选环境音效引擎
│   ├── data/
│   │   ├── flagshipModels.js           # 每日核验旗舰模型表与 LAST_CHECKED 日期
│   │   ├── modelProfiles.js            # 用于向量化与 RAG 的模型档案
│   │   └── benchmarks.json             # 多维基准评测指标
│   ├── scene/AetherScene.js            # Three.js 场景、着色器与 2.8 万粒子场
│   ├── styles/main.css                 # 排版、右锚定展开与对话框过渡动效
│   └── ui/
│       ├── InteractionEngine.js        # 指针速度与归一化滚动采样
│       ├── MagneticScrollController.js # 四段式平滑磁吸滚动控制
│       ├── SwarmTextMorph.js           # 实验室名称 → 旗舰模型粒子变形
│       ├── FrontierCommand.js          # FRONTIER AI 对话框、SSE 流与光球吸光联动
│       ├── FrontierAura.js             # 无边框 WebGL 双向径向流光
│       └── ParticleTextStream.js       # 粒子凝聚流式文本渲染器
├── worker/index.js                     # 边缘 API（/api/health、/api/sync、/api/ask）与定时同步
├── wrangler.jsonc                      # Cloudflare Workers 静态资源与 AI 绑定配置
└── vite.config.js                      # Vite 构建配置（base: './'）
```

## 本地开发

```bash
npm install
npm run dev
npm run build
npm run preview
```

## API 接口

| 方法 | 路径 | 说明 |
| :--- | :--- | :--- |
| `GET` | `/api/health` | 服务健康检查 |
| `POST` | `/api/ask` | 流式（`text/event-stream`）或 JSON 语义模型顾问 |
| `POST` | `/api/sync` | 将旗舰模型档案重新索引至向量集合 |

## 部署

- **Cloudflare Workers Static Assets + Workers AI**（主部署方式，已内置 `wrangler.jsonc`）：
  ```bash
  npm run build && npx wrangler deploy
  ```
- **静态托管（Vercel / GitHub Pages）**：构建产物位于 `./dist`（`base: './'`），静态模式可运行完整 3D 门户；`/api/*` 接口依赖 Worker 后端。

## 版本说明

当前 `package.json` 版本为 `1.1.0`（里程碑变更见 Git Tags / Releases）。
