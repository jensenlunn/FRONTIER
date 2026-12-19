# FRONTIER

**A zero-card, transparent futuristic AI portal set inside an unbounded real-time WebGL world — built with Vite 6, Three.js, and custom GLSL shaders.**  
**无卡片、全通透的未来感前沿 AI 导航门户，悬浮于无垠实时 3D WebGL 黑镜海与以太粒子场之上，基于 Vite 6、Three.js 与全定制 GLSL 着色器构建。**

## Visual & Interactive Architecture / 视觉与交互架构

- **Endless Obsidian Mirror Sea | 无垠黑镜海**：`220 × 220` 深邃镜面水体，支持基于反射射线的中心以太虹彩倒影与广域粒子云柔光倒影、6 槽位鼠标同心涟漪缓冲、水底焦散以及 Blueprint 建筑测绘网格。
- **Water-Skimming Volumetric Mist | 贴水体积薄雾**：3 层 FBM 程序化低空薄雾以不同相位缓慢漂流，借空气透视建立无界纵深，响应径向脉冲光波散射并在 Blueprint 模式下自动隐去。
- **28K Wide-Field GPU Particle Swarm | 2.8 万广域以太粒子场**：全 GPU 顶点着色器驱动，采用五次平滑缓动（quintic smootherstep）与错峰群聚变形，在神经网络环面结、双螺旋塔、行星轨道环、波浪地平线 4 大形态间自由切换，辅以 15% 广域星尘外层（`R = 8.5–22.0`）及光标排斥交互。
- **Iridescent Liquid-Glass Monolith | 虹彩液态玻璃核心**：3D Simplex 噪声实时有机形变 + 菲涅尔光学色散，与自主编排的 Reality ↔ Blueprint 切换和呼吸脉冲同步律动；内置 WebGL 异常降级与 `webglcontextlost` 恢复兜底。
- **Zero-Card AI Frontier Portal | 无卡片通透 AI 门户**：摒弃传统遮挡式卡片与冗余 HUD，采用 4 个独立全屏阶段（首屏 Vista、左翼全球实验室、右翼中国实验室、底部四等分 Hub + `BEYOND` 传送门），集成 **OpenAI、Anthropic、DeepMind、xAI、Mistral、DeepSeek、Qwen、Kimi、Zhipu、MiniMax、Hugging Face、ModelScope、Ollama、Civitai** 一键直达。
- **Quantum Swarm Text Morph | 量子粒子群文字变形**：`src/ui/SwarmTextMorph.js` 为第 2、3 屏 AI 实验室链接提供悬停/聚焦粒子打散重组动效，通过预渲染高清字形精灵与 3 桶批处理路径实现零闪屏 120fps 变形至旗舰模型名；旗舰模型映射集中维护于 `src/data/flagshipModels.js`。
- **Zero-Hijack Magnetic Scroll | 零劫持四阶段磁吸滚屏**：`src/ui/MagneticScrollController.js` 绝不拦截原生滚轮/触屏惯性，结合 `scrollend`、EMA 速度估计与触点守卫，在滚动自然停稳后以距离自适应五次曲线平滑居中对齐 4 个全屏阶段。
- **BEYOND Portal | 底部 BEYOND 传送门**：页脚左下角集成可悬停/点击展开的 `BEYOND` 入口，通往外部扩展世界（如 `Briarhold`）。

## Project Structure / 项目结构

```text
├── public/
│   └── favicon.svg                 # 几何棱镜 SVG 图标
├── src/
│   ├── data/
│   │   └── flagshipModels.js       # 第 2/3 屏 AI 实验室 → 旗舰模型悬停变形配置
│   ├── scene/
│   │   └── AetherScene.js          # WebGL 黑镜海、体积雾、液态玻璃核心与 28K 粒子场
│   ├── styles/
│   │   └── main.css                # 无卡片排版、聚光灯聚焦与响应式布局
│   ├── ui/
│   │   ├── InteractionEngine.js    # 统一单 RAF 帧循环、后台暂停与平滑滚动/指针阻尼
│   │   ├── MagneticScrollController.js  # 零劫持四阶段居中磁吸滚屏控制器
│   │   └── SwarmTextMorph.js       # 量子粒子群文字变形引擎
│   └── main.js                     # 应用启动、滚动渐隐编排与自主场景节奏控制
├── index.html
├── vite.config.js
└── wrangler.jsonc
```

## Local Development / 本地开发

```bash
npm install
npm run dev
npm run build
```

## Deployment / 部署

- **Cloudflare Workers Static Assets**: `npm run build && npx wrangler deploy`（已内置 `wrangler.jsonc`，Worker 名为 `frontier`）
- **Vercel**: 直接导入本仓库即可自动识别 Vite 构建 `./dist`
- **GitHub Pages**: 使用 Vite 相对路径 `base: './'`，推送 `./dist` 或启用 GitHub Actions Pages 工作流即可零配置发布
