# FRONTIER

**A zero-card, transparent futuristic AI portal set inside an unbounded real-time WebGL world — built with Vite 6, Three.js, and custom GLSL shaders.**  
**无卡片、全通透的未来感前沿 AI 导航门户，悬浮于无垠实时 3D WebGL 黑镜海与以太粒子场之上，基于 Vite 6、Three.js 与全定制 GLSL 着色器构建。**

## Visual & Interactive Architecture / 视觉与交互架构

- **Endless Obsidian Mirror Sea | 无垠黑镜海**：`220 × 220` 深邃镜面水体，支持基于反射射线的中心以太虹彩倒影与广域粒子云柔光倒影、6 槽位鼠标同心涟漪缓冲、水底焦散以及 Blueprint 建筑测绘网格。
- **Water-Skimming Volumetric Mist | 贴水体积薄雾**：3 层 FBM 程序化低空薄雾以不同相位缓慢漂流，借空气透视建立无界纵深，响应径向脉冲光波散射并在 Blueprint 模式下自动隐去。
- **28K Wide-Field GPU Particle Swarm | 2.8 万广域以太粒子场**：全 GPU 顶点着色器驱动，采用五次平滑缓动（quintic smootherstep）与错峰群聚变形，在神经网络环面结、双螺旋塔、行星轨道环、波浪地平线 4 大形态间自由切换，辅以 15% 广域星尘外层（`R = 8.5–22.0`）及光标排斥交互。
- **Iridescent Liquid-Glass Monolith | 虹彩液态玻璃核心**：3D Simplex 噪声实时有机形变 + 菲涅尔光学色散，与自主编排的 Reality ↔ Blueprint 切换和呼吸脉冲同步律动。
- **Zero-Card AI Frontier Portal | 无卡片通透 AI 门户**：摒弃传统遮挡式卡片与冗余 HUD，采用左/右错落半屏热区与底部四等分 Hub 布局，集成 **OpenAI、Anthropic、DeepMind、xAI、Mistral、DeepSeek、Qwen、Kimi、Zhipu、MiniMax、Hugging Face、ModelScope、Ollama、Perplexity** 一键直达。

## Local Development / 本地开发

```bash
npm install
npm run dev
npm run build
```

## Deployment / 部署

- **Cloudflare Workers Static Assets**: `npm run build && npx wrangler deploy`（已内置 `wrangler.jsonc`）
- **Vercel**: 直接导入本仓库即可自动识别 Vite 构建 `./dist`
- **GitHub Pages**: 使用 Vite 相对路径 `base: './'`，推送 `./dist` 或启用 GitHub Actions Pages 工作流即可零配置发布
