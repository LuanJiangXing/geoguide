<div align="center">

# GeoGuide

**面向地理发现与 GeoGuessr 竞技对战的社区共建交互式实战图鉴与知识库**

[![License: CC BY-NC-SA 4.0](https://img.shields.io/badge/License-CC%20BY--NC--SA%204.0-orange.svg)](https://creativecommons.org/licenses/by-nc-sa/4.0/)
[![Platform](https://img.shields.io/badge/Platform-Vercel-black.svg)](https://vercel.com)
[![Database](https://img.shields.io/badge/Database-Turso%20LibSQL-00ED64.svg)](https://turso.tech)

[**English**](README.md) | [**简体中文**](README_zh.md)

</div>

---

## 项目定位与解决的痛点

**GeoGuide** 是一个开源的交互式地理图鉴与 Meta 知识库平台，专为 **GeoGuessr 竞技选手、街景探索者与地理科普爱好者** 设计。

传统的 GeoGuessr 学习材料多为动辄上百页的 Google Docs、Notion 笔记或静态截图。当攻略里写着*“某国北部沿线常见红土与特定电杆”*时，玩家往往无法确切知道这个“北部”具体切在哪个地理纬度、沿哪条公路分布，也无法通过实景验证光照与季节差异。

**GeoGuide 的核心解法：将文字描述彻底转化为地图上可触碰、可验证的经纬对象：**
- 每一条地理特征（Meta）均以高精度**多边形（Polygon）**或**公路折线（Polyline）**精准勾勒在真实地图上；
- 点击任意区域，左侧展开精炼要点笔记与标签，右侧同屏联动**真实的 Google 360° 交互式街景**，并锁定作者推荐的最佳视线朝向（Heading）、仰角（Pitch）与视场角（FOV）。

---

## 核心特色与功能模块

- **全球热力地图与 235 国直投解锁 (World Map & Direct Global Submissions)**
  - 首页矢量世界地图实时呈现各国 Meta 收录密度，并按收录数与最新投稿时间自动排序；
  - 悬停高亮并支持领土联动（如中国联动台湾、香港、澳门）；
  - 点击地图任意未收录国家，或在提交页搜索全球 **235 个国家/地区** 均可直接投稿，首条过审后自动解锁该国。
- **高精度矢量图层体系 (Geometry Layers)**
  - **彩色多边形 (Polygons)**：采用黄金比例色环着色，清晰界定地貌、植被、土壤过渡带与行政区域；
  - **公路折线 (Polylines)**：专为沿线特征（标柱、护栏、路面标线等）定制的折线绘制与修剪工具；
  - **缩放聚散 (Dot Collapse)**：低缩放层级下小区域自动收拢为点标记，放大后平滑展开为真实边界。
- **360° 街景联动与历史全景 (Street View Embed)**
  - 原生内嵌 Google Street View iframe，首帧即时挂载，完整支持特定 `pano` 标识的历史街景捕获；
  - 街景浏览零 Google Maps JavaScript API 配额消耗。
- **开箱即用与零 Key 优雅降级 (Zero-Key Out-of-the-Box)**
  - 默认基于 **OpenStreetMap / CartoDB 瓦片** 运行，**无需任何 API Key 即可完整浏览地图与图层**；
  - 配置可选的 Google Maps API Key 后即可启用内嵌街景与 Google 底图切换。
- **分栏投稿工作台与社区审核 (Submit Studio & Moderation)**
  - **可调分栏工作台**：支持自由拖拽调宽与左右互换的地图/表单分栏、在线绘制与 **KML / GeoJSON 导入**、弹出式标签选择，以及「特定区域」与「国家通用」双范围独立草稿自动保存；
  - **8 类出处自动识别**：粘贴 Plonk It、RMRG、YouTube、Bilibili、Google Docs、Discord 等来源链接即可自动识别并展示对应出处徽章；
  - **上下文快捷入口**：`/explore` 顶部正中常驻极简 `+ Add Meta`（与国家通用攻略星标共存），点击即可直接选择区域性或国家性投稿；
  - **审核队列与社区反馈**：支持 `Pending / Approved / Rejected / Flagged / Trash` 状态流转与批量审核；内置 6 项独立互动反馈（GOAT、喜欢、实用等）及 25 位贡献者 **星图画布**。
- **贡献者成长与个性化装扮 (Contributor Progression)**
  - **7 档贡献者路线**：随过审投稿解锁里程碑头衔与双槽头像框装饰，支持全站成就解锁庆祝弹窗；
  - **自定义头像**：支持本地上传、前端正方形裁剪与一键还原 Discord 原头像。
- **复习工具箱与流畅体验 (Study Toolkit)**
  - **国家范围切换与侧滑筛选**：支持在「仅看当前国家」与「全球漫游」间切换，配备右侧展开的标签筛选与贡献者筛选面板；
  - **收藏夹工具栏**：支持按时间排序、按国家筛选（含条目计数）与关键词搜索；
  - **对比模式 (Compare Mode)**：同屏并排对比两处易混淆区域或公路线索；
  - **直链分享**：支持复制精确直链（`/explore?country=...&region=...`）与富媒体预览卡，方便赛后复盘；
  - **主题与原生交互**：全局支持浅色/深色模式切换、统一原生 `<dialog>` 弹窗通知与平滑面板淡入淡出动效。

---

## 技术架构与技术栈

GeoGuide 坚持极轻量、快速加载的工程哲学，全站无重型前端打包工具绑架：

- **前端 (Frontend)**：原生 JavaScript (Vanilla ES6+)、[Leaflet.js](https://leafletjs.com/)、[Geoman](https://geoman.io/) 几何编辑器、CSS3 变量与 Flexbox/Grid。
- **后端服务 (Backend)**：部署在 [Vercel](https://vercel.com/) 上的 Serverless Functions (Node.js)。
- **边缘数据库 (Database)**：[Turso](https://turso.tech/) (基于 LibSQL / SQLite 的分布式边缘数据库)。
- **用户鉴权 (Auth)**：Discord OAuth2（可选，用于社区提交与身份标识）。
- **AI 辅助 (AI Translation)**：DeepSeek API（用于外语笔记的一键机翻）。

---

## 快速上手与本地运行

### 方式一：轻量静态快速预览（无需任何 API Key）

如果您只想本地快速预览 UI 界面与地图核心功能：

```bash
# 克隆公开仓库
git clone https://github.com/LuanJiangXing/geoguide.git
cd geoguide

# 使用任意静态服务器托管 public 目录
npx serve public
# 或者使用 Python 启动
python3 -m http.server 8080 --directory public
```

在浏览器打开 `http://localhost:8080` 即可浏览完整的前端地图与图层功能。

---

### 方式二：全栈完整开发环境（启用后端与街景）

如需体验完整的投稿提交、审核后台以及 360° 真实街景：

#### 1. 安装依赖
```bash
npm install
```

#### 2. 配置环境变量
复制环境配置模板：
```bash
cp .env.example .env.local
```

编辑 `.env.local` 填入您的凭据（按需配置）：
```bash
# Google Maps API Key（可选，用于街景嵌入）
GOOGLE_MAPS_API_KEY=your_google_maps_api_key_here

# Turso 数据库连接（可选，用于自建数据存储）
TURSO_URL=libsql://your-database-name.turso.io
TURSO_TOKEN=your_turso_auth_token_here

# 审核后台登录密码（/review.html）
admin_password=your_secure_password
```

> **提示**：Google Maps API Key 需在 [Google Cloud 控制台](https://console.cloud.google.com/) 启用 **Maps Embed API** 与 **Maps JavaScript API**；其余可选变量（Discord OAuth2、超管 ID、DeepSeek 翻译等）见 [`.env.example`](.env.example)。

#### 3. 构建与本地运行
```bash
# 根据环境变量生成前端 config.js
npm run build

# 使用 Vercel CLI 本地联调后端 API
npx vercel dev
```

---

## 贡献与共建

欢迎来自全球各地的地理发现者与 GeoGuessr 爱好者共同维护：
- **提交问题或需求建议**：欢迎提交 [GitHub Issue](https://github.com/LuanJiangXing/geoguide/issues)；
- **代码或地图数据贡献**：欢迎发起 [Pull Request](https://github.com/LuanJiangXing/geoguide/pulls)。

---

## 开源许可证

本项目基于 [知识共享 署名-非商业性使用-相同方式共享 4.0 国际许可协议 (CC BY-NC-SA 4.0)](LICENSE) 开源。

> **严格禁止任何形式的商业用途。** 仅供个人非商业性学习、研究与交流使用；任何非商业衍生修改必须保留原作者署名，并以相同方式共享。
