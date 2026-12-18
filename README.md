# AETHER // MONOLITH

**A museum-grade interactive WebGL portfolio built with Vite 6, Three.js, custom GLSL shaders, and procedural Web Audio.**  
**博物馆级交互式 WebGL 个人网站，基于 Vite 6、Three.js、全定制 GLSL 着色器与程序化 Web Audio 声景构建。**

## Visual Architecture / 视觉架构

- **Blueprint-to-Reality Atrium | 蓝图至实景中庭**：12 根黑曜石粗野主义立柱与顶梁，开场 2.6 秒内从青色 CAD 建筑线框蓝图平滑实体化为体积光与物理光影中庭（支持右上角一键切换，快捷键 `B`）。
- **24K GPU Morphing Point Cloud | 2.4 万粒子 GPU 变形点云**：全 GPU 顶点着色器驱动，在神经网络环面结、双螺旋塔、土星轨道环、地形波浪 4 大雕塑形态间丝滑旋涡变形，并响应光标排斥力。
- **Iridescent Liquid-Glass Monolith | 虹彩液态玻璃单石**：3D Simplex 噪声有机形变 + 菲涅尔光学色散 + 镜面水波焦散地板（6 槽位同心涟漪缓冲）。
- **Procedural Web Audio | 程序化 Web Audio 音景**：零外部音频文件，实时合成和声氛围、光标速度调制低通滤波器与形态切换和弦。

## Local Development / 本地开发

```bash
npm install
npm run dev
npm run build
```

## 1-Click Deployment / 一键部署

- **Cloudflare Workers Static Assets**: `npm run build && npx wrangler deploy`（已内置 `wrangler.jsonc`）
- **Vercel**: 直接导入本仓库即可自动识别 Vite 构建 `./dist`
- **GitHub Pages**: 使用 Vite 相对路径 `base: './'`，推送 `./dist` 或启用 GitHub Actions Pages 工作流即可零配置发布
