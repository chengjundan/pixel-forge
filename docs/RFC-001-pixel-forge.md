# RFC-001: Pixel Forge — AI 驱动的二次元像素肖像生成平台

| 字段 | 值 |
|------|-----|
| **状态** | Draft |
| **作者** | — |
| **创建日期** | 2026-03-30 |
| **最后更新** | 2026-03-30 |

---

## 1. 概述

Pixel Forge 是一个 Web 平台，用户上传照片后，系统通过 AI 识别图片内容并生成二次元像素风格的卡通肖像。生成结果可在内置像素编辑器中进行画笔微调，放大后每个像素块显示对应的色号编码（类似数字油画）。

### 1.1 核心价值

- **不是滤镜，是创作**：AI 理解图片语义后重新生成像素画，而非简单降采样
- **可编辑**：用户可对 AI 生成结果进行逐像素微调
- **可落地**：带色号的像素画可用于拼豆、十字绣、像素画打印等实体制作

### 1.2 目标用户

| 用户群 | 场景 |
|--------|------|
| 二次元爱好者 | 把自己照片变成像素风头像 |
| 手工爱好者 | 生成拼豆/十字绣图纸（带色号） |
| 社交用户 | 生成个性化像素头像用于社交平台 |
| 创作者 | 快速生成像素画素材并微调 |

---

## 2. 功能需求

### 2.1 图片上传与 AI 生成

```
用户上传图片 → AI 内容识别 → 二次元风格化 → 像素化 + 调色板量化 → 输出像素画 + 色号映射
```

**详细流程：**

| 步骤 | 说明 | 技术手段 |
|------|------|---------|
| 上传 | 支持 JPG/PNG/WebP，≤10MB | 前端压缩 + OSS 直传 |
| 内容识别 | 识别主体（人像/动物/物品/场景） | Vision Model 或 SD ControlNet |
| 风格转换 | 生成二次元卡通风格图 | Stable Diffusion img2img + Anime LoRA |
| 结构保持 | 保留原图构图和关键特征 | ControlNet (Canny/OpenPose/Depth) |
| 像素化 | 降采样至目标分辨率 | Lanczos 缩放 |
| 色彩量化 | 限定调色板颜色数 | K-Means / Median Cut 量化 |
| 色号分配 | 每种颜色分配唯一编码 | 色相分组 + 亮度排序 |

**用户可控参数：**

| 参数 | 范围 | 默认值 | 说明 |
|------|------|--------|------|
| 像素分辨率 | 32×32 ~ 128×128 | 48×48 | 输出像素画尺寸 |
| 调色板颜色数 | 8 ~ 64 | 24 | 使用的颜色种类 |
| 风格预设 | 可爱/酷/写实/Q版 | 可爱 | AI 生成风格倾向 |
| 结构保持强度 | 0.1 ~ 1.0 | 0.6 | 与原图的相似程度 |

### 2.2 像素画编辑器

核心交互区域，用于查看和微调 AI 生成的像素画。

**画布功能：**

| 功能 | 说明 | 优先级 |
|------|------|--------|
| 缩放 | 鼠标滚轮/触控缩放，支持 1x~40x | P0 |
| 平移 | 拖拽移动画布 | P0 |
| 网格显示 | 放大后显示像素网格线 | P0 |
| 色号标注 | 放大到一定倍率后，每个像素块内显示色号编码 | P0 |
| 画笔工具 | 单格填色，从调色板选色 | P0 |
| 油漆桶 | 连续同色区域填充 | P1 |
| 吸色器 | 点击像素获取其颜色和色号 | P1 |
| 橡皮擦 | 还原为透明/背景色 | P1 |
| 撤销/重做 | 操作历史栈，支持 Ctrl+Z / Ctrl+Y | P0 |
| 图层 | 支持多图层叠加（后期） | P2 |

**色号编码规则：**

```
格式: {色相字母}{序号}

色相分组:
  R = 红色系 (Red)
  G = 绿色系 (Green)
  B = 蓝色系 (Blue)
  H = 灰棕色系 (Hue-neutral)
  F = 肤色系 (Flesh)
  M = 中间色系 (Mid-tone)
  P = 紫色系 (Purple)
  Y = 黄色系 (Yellow)
  O = 橙色系 (Orange)
  W = 白色系 (White)
  K = 黑色系 (Black)

序号: 同色系内按亮度排列，数字越大越深

示例: H16 = 灰棕色系第16号(中深), B23 = 蓝色系第23号(深蓝)
```

### 2.3 导出

| 格式 | 说明 | 优先级 |
|------|------|--------|
| PNG | 原始像素画（可选放大倍数） | P0 |
| PNG + 色号 | 带网格和色号标注的图纸 | P0 |
| PDF | 打印友好的色号图纸（A4分页） | P1 |
| JSON | 像素数据 + 调色板，可再次导入编辑 | P1 |
| SVG | 矢量格式，无损缩放 | P2 |

### 2.4 用户系统

| 功能 | 说明 | 优先级 |
|------|------|--------|
| 注册/登录 | 邮箱 + OAuth (Google/GitHub) | P1 |
| 作品保存 | 云端保存用户创作 | P1 |
| 作品画廊 | 公开展示社区作品 | P2 |
| 免登录体验 | 未登录可使用全部功能，限每日 3 次生成 | P0 |

---

## 3. 技术架构

### 3.1 系统架构图

```
                        ┌─────────────────┐
                        │   CDN (Vercel)  │
                        └────────┬────────┘
                                 │
                                 ▼
┌──────────────────────────────────────────────────────┐
│                 前端 (Next.js 14+)                     │
│                                                        │
│  ┌────────────┐  ┌────────────────┐  ┌─────────────┐ │
│  │  上传页面   │  │  像素画编辑器   │  │  作品画廊   │  │
│  │            │  │  (Canvas API)  │  │             │  │
│  └─────┬──────┘  └───────┬────────┘  └─────────────┘ │
└────────┼─────────────────┼───────────────────────────┘
         │   REST / WebSocket                │
         ▼                 ▼
┌──────────────────────────────────────────────────────┐
│                后端 (Node.js + Fastify)                │
│                                                        │
│  ┌──────────┐  ┌───────────┐  ┌───────────────────┐  │
│  │ 上传服务  │  │ 作品 CRUD  │  │  生成任务管理      │  │
│  │          │  │           │  │  (状态推送 via WS) │  │
│  └────┬─────┘  └─────┬─────┘  └─────────┬─────────┘  │
│       │              │                   │             │
│       ▼              ▼                   ▼             │
│  ┌─────────┐  ┌───────────┐     ┌─────────────┐      │
│  │ S3/OSS  │  │ PostgreSQL│     │ BullMQ 队列 │      │
│  └─────────┘  └───────────┘     └──────┬──────┘      │
└─────────────────────────────────────────┼─────────────┘
                                          │
                                          ▼
┌──────────────────────────────────────────────────────┐
│               AI Worker (Python)                      │
│                                                        │
│  ┌────────────────────────────────────────────────┐   │
│  │ 1. 接收任务 (从 BullMQ/Redis 队列)              │   │
│  │ 2. 调用 Stable Diffusion API                    │   │
│  │    - img2img + ControlNet + Anime LoRA          │   │
│  │ 3. 后处理                                       │   │
│  │    - Lanczos 降采样                              │   │
│  │    - K-Means 色彩量化                            │   │
│  │    - 色号编码分配                                │   │
│  │ 4. 结果回写 (PostgreSQL + S3)                    │   │
│  │ 5. 通知完成 (Redis Pub/Sub → WebSocket)          │   │
│  └────────────────────────────────────────────────┘   │
└──────────────────────────────────────────────────────┘
```

### 3.2 技术栈选型

| 层级 | 技术 | 选型理由 |
|------|------|---------|
| **前端框架** | Next.js 14+ (App Router) | SSR/SSG 混合、API Routes 内置、Vercel 部署方便 |
| **UI 组件** | Tailwind CSS + Shadcn/UI | 开发效率高、设计一致性好 |
| **像素编辑器** | 原生 Canvas API (自研) | 像素画是网格操作非自由绘图，自研更轻量可控 |
| **状态管理** | Zustand | 轻量、适合编辑器状态管理 |
| **后端框架** | Node.js + Fastify | 高性能、TypeScript 支持好、与前端统一语言 |
| **实时通信** | WebSocket (ws 库) | 生成进度推送、低延迟 |
| **任务队列** | BullMQ + Redis | 成熟的 Node.js 队列方案、支持重试/延迟/优先级 |
| **数据库** | PostgreSQL | 可靠、JSON 支持好(存像素数据)、全文搜索 |
| **对象存储** | AWS S3 / 阿里云 OSS | 存储上传图片和生成结果 |
| **AI 推理** | Replicate API (初期) → 自部署 SD (后期) | 初期零运维快速验证，后期降本 |
| **部署** | Vercel (前端) + Railway/Fly.io (后端) | 低运维成本、自动扩缩 |

### 3.3 AI 生成管线详细设计

#### 3.3.1 模型选型

```
基础模型:    Stable Diffusion XL 1.0 (或 SD 1.5 for 更快速度)
结构控制:    ControlNet v1.1
             - Canny (边缘检测，通用)
             - OpenPose (人体姿态，人像场景)
             - Depth (深度图，场景/物品)
风格模型:    Anime LoRA (如 Counterfeit-V3.0, AnythingV5)
像素风微调:  Pixel Art LoRA (可选，强化像素感)
```

#### 3.3.2 Replicate API 调用流程

```python
# 伪代码 - AI Worker 核心逻辑

async def generate_pixel_portrait(task):
    image_url = task.input_image_url
    params = task.params  # resolution, colors, style, strength

    # Step 1: 检测图片内容类型
    content_type = detect_content(image_url)  # person / animal / object / scene

    # Step 2: 选择合适的 ControlNet 预处理器
    if content_type == "person":
        controlnet = "openpose"
    elif content_type == "scene":
        controlnet = "depth"
    else:
        controlnet = "canny"

    # Step 3: 调用 Stable Diffusion img2img
    anime_image = await replicate.run(
        "stability-ai/sdxl:xxx",
        input={
            "image": image_url,
            "prompt": f"anime style, {params.style_preset}, pixel art ready, "
                      f"clean lines, vibrant colors, chibi",
            "negative_prompt": "realistic, photo, blurry, noisy, complex background",
            "strength": params.structure_strength,  # 0.4~0.8
            "controlnet": controlnet,
            "controlnet_conditioning_scale": 0.7,
            "num_inference_steps": 30,
            "guidance_scale": 7.5,
        }
    )

    # Step 4: 像素化后处理
    pixel_result = pixelize(
        anime_image,
        target_size=params.resolution,    # 32~128
        max_colors=params.palette_size,   # 8~64
    )

    return pixel_result
```

#### 3.3.3 像素化算法

```python
import numpy as np
from PIL import Image
from sklearn.cluster import KMeans
import colorsys

def pixelize(image: Image, target_size: int = 48, max_colors: int = 24):
    """
    将 AI 生成的二次元图转为像素画 + 调色板 + 色号映射
    """
    # 1. 降采样
    img = image.resize((target_size, target_size), Image.LANCZOS)
    pixels = np.array(img).reshape(-1, 3)

    # 2. K-Means 色彩量化
    kmeans = KMeans(n_clusters=max_colors, random_state=42, n_init=10)
    labels = kmeans.fit_predict(pixels)
    palette = kmeans.cluster_centers_.astype(np.uint8)

    # 3. 为每种颜色分配色号
    color_codes = []
    for i, color in enumerate(palette):
        r, g, b = color
        h, s, v = colorsys.rgb_to_hsv(r / 255, g / 255, b / 255)

        # 色相分组
        if s < 0.1:                                    # 低饱和度
            if v > 0.9: prefix = "W"                   # 白
            elif v < 0.15: prefix = "K"                # 黑
            else: prefix = "H"                          # 灰
        elif 0.95 < h or h <= 0.05: prefix = "R"      # 红
        elif 0.05 < h <= 0.11: prefix = "O"            # 橙
        elif 0.11 < h <= 0.19: prefix = "Y"            # 黄
        elif 0.19 < h <= 0.44: prefix = "G"            # 绿
        elif 0.44 < h <= 0.72: prefix = "B"            # 蓝
        elif 0.72 < h <= 0.83: prefix = "P"            # 紫
        else: prefix = "M"                              # 品红/洋红

        # 亮度作为序号 (1~99)
        brightness_idx = int((1 - v) * 30) + 1
        code = f"{prefix}{brightness_idx}"

        # 去重处理
        while code in [c["code"] for c in color_codes]:
            brightness_idx += 1
            code = f"{prefix}{brightness_idx}"

        color_codes.append({
            "code": code,
            "hex": f"#{r:02x}{g:02x}{b:02x}",
            "rgb": [int(r), int(g), int(b)],
        })

    # 4. 构建像素矩阵
    pixel_matrix = labels.reshape(target_size, target_size).tolist()

    return {
        "width": target_size,
        "height": target_size,
        "palette": color_codes,
        "pixels": pixel_matrix,
    }
```

### 3.4 编辑器数据模型

```typescript
// 核心数据结构

interface PixelArtwork {
  id: string;
  width: number;                // 像素画宽 (32~128)
  height: number;               // 像素画高 (32~128)
  palette: PaletteColor[];      // 调色板
  pixels: number[][];           // 二维数组，值为 palette 索引
  history: HistoryEntry[];      // 操作历史（撤销/重做）
  metadata: ArtworkMetadata;
}

interface PaletteColor {
  code: string;    // 色号: "H16", "B23"
  hex: string;     // 颜色值: "#5a4a3a"
  rgb: [number, number, number];
  name?: string;   // 可选的中文名: "深棕"
  count?: number;  // 该颜色使用的像素数
}

interface HistoryEntry {
  type: "paint" | "fill" | "batch";
  changes: PixelChange[];       // 被修改的像素
  timestamp: number;
}

interface PixelChange {
  x: number;
  y: number;
  oldColorIndex: number;
  newColorIndex: number;
}

interface ArtworkMetadata {
  sourceImageUrl?: string;      // 原始上传图片
  generatedAt?: string;         // AI 生成时间
  style: string;                // 使用的风格预设
  resolution: number;           // 像素分辨率
}
```

### 3.5 Canvas 编辑器渲染逻辑

```typescript
// 核心渲染函数 (伪代码)

class PixelEditor {
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private artwork: PixelArtwork;
  private zoom: number = 1;
  private offset: { x: number; y: number } = { x: 0, y: 0 };

  // 色号显示阈值: 每个像素块在屏幕上 >= 28px 时显示色号
  private CODE_DISPLAY_THRESHOLD = 28;

  render() {
    const cellSize = this.zoom * this.baseCellSize;
    const { width, height, pixels, palette } = this.artwork;

    this.ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);

    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        const colorIndex = pixels[y][x];
        const color = palette[colorIndex];
        const screenX = x * cellSize + this.offset.x;
        const screenY = y * cellSize + this.offset.y;

        // 跳过视口外的像素 (性能优化)
        if (screenX + cellSize < 0 || screenX > this.canvas.width) continue;
        if (screenY + cellSize < 0 || screenY > this.canvas.height) continue;

        // 1. 填充颜色
        this.ctx.fillStyle = color.hex;
        this.ctx.fillRect(screenX, screenY, cellSize, cellSize);

        // 2. 网格线 (zoom > 某阈值才显示)
        if (cellSize >= 8) {
          this.ctx.strokeStyle = "rgba(0,0,0,0.15)";
          this.ctx.strokeRect(screenX, screenY, cellSize, cellSize);
        }

        // 3. 色号标注 (像素块足够大时显示)
        if (cellSize >= this.CODE_DISPLAY_THRESHOLD) {
          const textColor = this.getContrastColor(color.hex);
          this.ctx.fillStyle = textColor;
          this.ctx.font = `${Math.min(cellSize * 0.3, 14)}px monospace`;
          this.ctx.textAlign = "center";
          this.ctx.textBaseline = "middle";
          this.ctx.fillText(
            color.code,
            screenX + cellSize / 2,
            screenY + cellSize / 2
          );
        }
      }
    }
  }

  /** 根据背景色自动选黑/白文字 */
  private getContrastColor(hex: string): string {
    const r = parseInt(hex.slice(1, 3), 16);
    const g = parseInt(hex.slice(3, 5), 16);
    const b = parseInt(hex.slice(5, 7), 16);
    const luminance = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
    return luminance > 0.5 ? "#000000" : "#ffffff";
  }
}
```

---

## 4. API 设计

### 4.1 核心接口

```
POST   /api/upload              上传图片
POST   /api/generate            创建生成任务
GET    /api/generate/:taskId    查询生成状态/结果
WS     /ws/generate/:taskId     实时生成进度推送

POST   /api/artworks            保存作品
GET    /api/artworks/:id        获取作品详情
PUT    /api/artworks/:id        更新作品
DELETE /api/artworks/:id        删除作品
GET    /api/artworks            列表（支持分页）

GET    /api/gallery             公开画廊
POST   /api/auth/login          登录
POST   /api/auth/register       注册
```

### 4.2 关键接口详情

#### 创建生成任务

```http
POST /api/generate
Content-Type: application/json

{
  "imageUrl": "https://oss.xxx.com/uploads/abc123.jpg",
  "params": {
    "resolution": 48,
    "paletteSize": 24,
    "style": "cute",
    "structureStrength": 0.6
  }
}
```

**响应：**

```json
{
  "taskId": "task_abc123",
  "status": "queued",
  "estimatedWaitSeconds": 15
}
```

#### WebSocket 进度推送

```json
// 连接: ws://api.example.com/ws/generate/task_abc123

// 服务端推送:
{"event": "progress", "data": {"step": "analyzing",    "progress": 10}}
{"event": "progress", "data": {"step": "generating",   "progress": 40}}
{"event": "progress", "data": {"step": "pixelizing",   "progress": 80}}
{"event": "progress", "data": {"step": "encoding",     "progress": 95}}
{"event": "complete", "data": {"artworkId": "art_xyz", "previewUrl": "..."}}
```

#### 作品数据结构

```json
{
  "id": "art_xyz",
  "width": 48,
  "height": 48,
  "palette": [
    {"code": "H16", "hex": "#5a4a3a", "rgb": [90, 74, 58]},
    {"code": "B23", "hex": "#1a2a4a", "rgb": [26, 42, 74]},
    {"code": "F11", "hex": "#d4a574", "rgb": [212, 165, 116]}
  ],
  "pixels": [[0, 0, 1, 2, ...], [0, 1, 1, 2, ...], ...],
  "sourceImageUrl": "https://...",
  "createdAt": "2026-03-30T12:00:00Z"
}
```

---

## 5. 数据库设计

```sql
-- 用户表
CREATE TABLE users (
  id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  email         VARCHAR(255) UNIQUE NOT NULL,
  password_hash VARCHAR(255),
  nickname      VARCHAR(50),
  avatar_url    TEXT,
  oauth_provider VARCHAR(20),     -- google / github / null
  oauth_id      VARCHAR(255),
  daily_generates INT DEFAULT 0,   -- 今日已生成次数
  daily_reset_at  TIMESTAMP,
  created_at    TIMESTAMP DEFAULT NOW(),
  updated_at    TIMESTAMP DEFAULT NOW()
);

-- 生成任务表
CREATE TABLE generation_tasks (
  id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id       UUID REFERENCES users(id),
  session_id    VARCHAR(64),       -- 未登录用户用 session 关联
  input_image   TEXT NOT NULL,     -- 原始图片 URL
  params        JSONB NOT NULL,    -- 生成参数
  status        VARCHAR(20) DEFAULT 'queued',  -- queued/processing/done/failed
  progress      INT DEFAULT 0,
  error_message TEXT,
  artwork_id    UUID,              -- 生成完成后关联的作品
  created_at    TIMESTAMP DEFAULT NOW(),
  completed_at  TIMESTAMP
);

-- 作品表
CREATE TABLE artworks (
  id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id       UUID REFERENCES users(id),
  session_id    VARCHAR(64),
  title         VARCHAR(100),
  width         INT NOT NULL,
  height        INT NOT NULL,
  palette       JSONB NOT NULL,    -- 调色板数组
  pixels        JSONB NOT NULL,    -- 像素矩阵 (或用 BYTEA 存二进制)
  preview_url   TEXT,              -- 预览图 URL
  source_image  TEXT,              -- 原始图片 URL
  is_public     BOOLEAN DEFAULT FALSE,
  view_count    INT DEFAULT 0,
  like_count    INT DEFAULT 0,
  created_at    TIMESTAMP DEFAULT NOW(),
  updated_at    TIMESTAMP DEFAULT NOW()
);

-- 索引
CREATE INDEX idx_tasks_user ON generation_tasks(user_id);
CREATE INDEX idx_tasks_status ON generation_tasks(status);
CREATE INDEX idx_artworks_user ON artworks(user_id);
CREATE INDEX idx_artworks_public ON artworks(is_public, like_count DESC);
```

---

## 6. 非功能需求

### 6.1 性能

| 指标 | 目标 |
|------|------|
| 页面首屏加载 | < 2s (LCP) |
| AI 生成耗时 | < 30s (P95) |
| 编辑器帧率 | ≥ 30fps (48×48 画布) |
| 编辑器帧率 | ≥ 20fps (128×128 画布) |
| 作品保存 | < 500ms |

### 6.2 可用性

- 生成失败自动重试 1 次
- 队列任务超时 60s 后标记失败
- AI 服务不可用时显示友好提示，不影响编辑功能

### 6.3 安全

| 项目 | 措施 |
|------|------|
| 上传校验 | 文件类型白名单 + 文件头校验 + 大小限制 |
| 内容审核 | 上传图片经过 NSFW 检测，拒绝违规内容 |
| 频率限制 | 未登录 3次/天，登录 20次/天，付费无限制 |
| 数据隔离 | 非公开作品仅本人可见 |

### 6.4 成本估算 (月)

| 项目 | 方案 | 预估成本 |
|------|------|---------|
| 前端托管 | Vercel Free/Pro | $0 ~ $20 |
| 后端服务 | Railway / Fly.io | $5 ~ $25 |
| 数据库 | Supabase / Neon (PostgreSQL) | $0 ~ $25 |
| 对象存储 | S3 / R2 (Cloudflare) | $1 ~ $10 |
| AI 推理 | Replicate (按量) | $0.01~0.05/张 |
| Redis | Upstash | $0 ~ $10 |
| **总计 (1000 张/月)** | | **~$30 ~ $100** |
| **总计 (10000 张/月)** | | **~$150 ~ $600** |

---

## 7. 开发计划

### Phase 1: MVP (2 周)

```
目标: 跑通核心链路 — 上传 → 生成 → 查看 → 基本编辑

Week 1:
  ├── 前端: 项目初始化 + 上传页面 + 生成等待 UI
  ├── 后端: 上传接口 + 生成任务管理 + Replicate 接入
  └── AI: img2img + 像素化管线调通

Week 2:
  ├── 前端: Canvas 编辑器 (缩放/画笔/色号显示)
  ├── 后端: 作品保存/读取
  └── 联调 + 基本样式
```

### Phase 2: 完善体验 (2 周)

```
目标: 编辑器完善 + 用户系统 + 导出

Week 3:
  ├── 编辑器: 油漆桶 / 吸色器 / 撤销重做
  ├── 导出: PNG / 带色号 PNG
  └── AI: 风格预设调优 + ControlNet 参数优化

Week 4:
  ├── 用户: 注册登录 (OAuth)
  ├── 作品: 保存/列表/删除
  └── 频率限制 + NSFW 检测
```

### Phase 3: 上线运营 (1 周)

```
目标: 部署上线 + 社区功能

Week 5:
  ├── 部署: 生产环境搭建
  ├── 画廊: 公开作品展示
  ├── 分享: 社交分享链接
  └── 监控 + 日志 + 告警
```

---

## 8. 风险与缓解

| 风险 | 影响 | 可能性 | 缓解策略 |
|------|------|--------|---------|
| AI 生成效果不稳定 | 用户体验差 | 高 | 提供多次重新生成 + 参数调节 + 多种风格预设 |
| 人像相似度低 | 用户觉得"不像自己" | 中 | 调高 ControlNet 强度 + 提供相似度滑块 |
| 像素化后丢失细节 | 辨识度差 | 中 | 提供多种分辨率(32~128) + 色彩数量可调 |
| Replicate API 延迟/不稳定 | 生成慢或失败 | 中 | 异步队列 + 自动重试 + 备用 API |
| 上传违规图片 | 法律风险 | 中 | NSFW 检测前置 + 人工审核机制 |
| 大调色板色号冲突 | 编号不唯一 | 低 | 色号生成算法已含去重逻辑 |

---

## 9. 开放问题

- [ ] 是否需要支持移动端编辑？（触控操作差异大）
- [ ] 是否需要多人协作编辑同一像素画？
- [ ] 商业模式：免费增值 / 订阅 / 单次付费？
- [ ] 是否需要支持自定义调色板（如特定拼豆品牌色卡）？
- [ ] 是否考虑离线 PWA 支持？

---

## 10. 参考

- [Stable Diffusion XL](https://stability.ai/stable-diffusion)
- [ControlNet](https://github.com/lllyasviel/ControlNet)
- [Replicate API](https://replicate.com)
- [Canvas API MDN](https://developer.mozilla.org/en-US/docs/Web/API/Canvas_API)
- 像素画编辑器参考: Piskel, Aseprite, Lospec
