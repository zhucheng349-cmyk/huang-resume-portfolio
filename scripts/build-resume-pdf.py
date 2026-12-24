import base64
from pathlib import Path
from playwright.sync_api import sync_playwright
import pymupdf

PROJECT_ROOT = Path(__file__).resolve().parent.parent
ASSETS_DIR = PROJECT_ROOT / "public" / "assets"
QR_PATH = ASSETS_DIR / "extracted_qr_0.png"
OUT_PDF = ASSETS_DIR / "黄祝城-视频剪辑-个人简历.pdf"
PREVIEW_PNG = PROJECT_ROOT / "data" / "resume-pdf-preview.png"


def build_html(qr_b64: str) -> str:
    return f"""<!DOCTYPE html>
<html lang="zh-CN">
<head>
<meta charset="UTF-8" />
<style>
  @page {{
    size: A4 portrait;
    margin: 0;
  }}
  * {{
    box-sizing: border-box;
    -webkit-print-color-adjust: exact;
    print-color-adjust: exact;
  }}
  html, body {{
    margin: 0;
    padding: 0;
    width: 210mm;
    height: 297mm;
    overflow: hidden;
    background: #ffffff;
    color: #1c2532;
    font-family: "Microsoft YaHei", "PingFang SC", "Noto Sans SC", sans-serif;
    font-size: 9.2pt;
    line-height: 1.56;
  }}
  .page {{
    display: grid;
    grid-template-columns: 67mm 143mm;
    width: 210mm;
    height: 297mm;
  }}

  /* ================= LEFT SIDEBAR ================= */
  .sidebar {{
    background: #0f1a27;
    color: #e8eff7;
    padding: 13mm 7.5mm 10mm 8.5mm;
    display: flex;
    flex-direction: column;
    position: relative;
  }}
  .sidebar::after {{
    content: "";
    position: absolute;
    top: 0;
    right: 0;
    width: 2px;
    height: 100%;
    background: linear-gradient(180deg, #27b5cc 0%, rgba(39, 181, 204, 0.25) 60%, rgba(39, 181, 204, 0.06) 100%);
  }}

  .name-block {{
    margin-bottom: 5.5mm;
  }}
  .name-orn {{
    display: flex;
    align-items: center;
    gap: 5px;
    margin-bottom: 3mm;
  }}
  .name-orn i {{
    display: inline-block;
    width: 5px;
    height: 5px;
    border-radius: 50%;
    background: #3bc9df;
  }}
  .name-orn span {{
    display: inline-block;
    width: 34px;
    height: 1.2px;
    background: linear-gradient(90deg, #3bc9df, transparent);
  }}
  .name {{
    margin: 0;
    font-size: 22pt;
    font-weight: 700;
    letter-spacing: 2px;
    color: #ffffff;
    line-height: 1.15;
  }}
  .role-title {{
    margin: 2.2mm 0 0.8mm;
    font-size: 10.5pt;
    font-weight: 600;
    color: #5cd7ea;
    letter-spacing: 0.6px;
  }}
  .role-sub {{
    margin: 0;
    font-size: 8.2pt;
    color: #93a7be;
  }}

  .side-divider {{
    height: 1px;
    background: rgba(180, 212, 238, 0.14);
    margin: 4mm 0;
  }}

  .meta-list {{
    display: flex;
    flex-direction: column;
    gap: 2.3mm;
    font-size: 8.3pt;
  }}
  .meta-row {{
    display: grid;
    grid-template-columns: 14.5mm 1fr;
    gap: 2mm;
    align-items: baseline;
  }}
  .meta-k {{
    color: #7e94ad;
    font-size: 7.9pt;
  }}
  .meta-v {{
    color: #eff6fc;
    font-weight: 500;
    word-break: break-all;
  }}
  .meta-v.email-stack {{
    font-family: "Consolas", "JetBrains Mono", monospace;
    font-size: 7.6pt;
    line-height: 1.48;
  }}

  .side-section {{
    margin-top: 4.2mm;
  }}
  .side-heading {{
    display: flex;
    align-items: center;
    gap: 6px;
    font-size: 8.6pt;
    font-weight: 600;
    color: #9bb4cc;
    letter-spacing: 0.8px;
    margin: 0 0 2.8mm;
  }}
  .side-heading::after {{
    content: "";
    flex: 1;
    height: 1px;
    background: rgba(164, 204, 232, 0.16);
  }}

  .chip-wrap {{
    display: flex;
    flex-wrap: wrap;
    gap: 4.5px;
  }}
  .side-chip {{
    padding: 2.5px 7px;
    border-radius: 3.5px;
    font-size: 7.8pt;
    background: rgba(255, 255, 255, 0.06);
    border: 0.7px solid rgba(176, 210, 236, 0.18);
    color: #e5eff9;
  }}
  .side-chip.accent {{
    background: rgba(45, 190, 214, 0.16);
    border-color: rgba(74, 209, 230, 0.42);
    color: #d9f9ff;
    font-weight: 600;
  }}
  .side-chip.platform {{
    background: rgba(245, 185, 81, 0.12);
    border-color: rgba(245, 185, 81, 0.32);
    color: #fae3b2;
  }}

  .biz-list {{
    display: flex;
    flex-direction: column;
    gap: 4.5px;
  }}
  .biz-item {{
    padding: 3.5px 7.5px;
    border-left: 2px solid #2eb6cc;
    background: rgba(255, 255, 255, 0.04);
    font-size: 7.9pt;
    color: #d7e4f2;
    line-height: 1.4;
  }}

  /* QR Card */
  .qr-card {{
    margin-top: auto;
    background: #ffffff;
    border-radius: 7px;
    padding: 4.5mm 4.5mm 4mm;
    text-align: center;
    color: #1a2433;
  }}
  .qr-card img {{
    display: block;
    width: 35mm;
    height: 35mm;
    margin: 0 auto 2.5mm;
    image-rendering: crisp-edges;
  }}
  .qr-title {{
    margin: 0;
    font-size: 8.8pt;
    font-weight: 700;
    color: #101b29;
  }}
  .qr-desc {{
    margin: 1mm 0 0;
    font-size: 7.4pt;
    color: #5b6b7f;
    line-height: 1.38;
  }}

  /* ================= RIGHT MAIN CONTENT ================= */
  .main {{
    padding: 12mm 11mm 9mm 10.5mm;
    display: flex;
    flex-direction: column;
    justify-content: space-between;
  }}

  .block {{
    margin-bottom: 4.5mm;
  }}
  .block:last-of-type {{
    margin-bottom: 0;
  }}

  .sec-head {{
    display: flex;
    align-items: center;
    gap: 8px;
    margin-bottom: 3.2mm;
    padding-bottom: 1.8mm;
    border-bottom: 1.2px solid #dde6ef;
    position: relative;
  }}
  .sec-head::before {{
    content: "";
    position: absolute;
    left: 0;
    bottom: -1.2px;
    width: 24mm;
    height: 1.6px;
    background: #1b8fa4;
  }}
  .sec-icon {{
    width: 17px;
    height: 17px;
    border-radius: 4px;
    background: #edf7f9;
    border: 0.8px solid #bde3ea;
    color: #147c8f;
    display: grid;
    place-items: center;
    flex-shrink: 0;
  }}
  .sec-title {{
    margin: 0;
    font-size: 11.4pt;
    font-weight: 700;
    color: #101b29;
    letter-spacing: 0.8px;
  }}
  .sec-rule-tail {{
    margin-left: auto;
    font-size: 7.8pt;
    color: #6b7d93;
  }}

  /* Profile / Strengths */
  .profile-list {{
    margin: 0;
    padding: 0;
    list-style: none;
    display: flex;
    flex-direction: column;
    gap: 2.1mm;
  }}
  .profile-list li {{
    position: relative;
    padding-left: 11px;
    font-size: 8.65pt;
    color: #2c3849;
    text-align: justify;
    line-height: 1.54;
  }}
  .profile-list li::before {{
    content: "";
    position: absolute;
    left: 0;
    top: 6px;
    width: 4.5px;
    height: 4.5px;
    border-radius: 50%;
    background: #1b8fa4;
  }}
  .profile-list strong {{
    color: #0f1a27;
    font-weight: 700;
  }}

  /* Experience */
  .exp-top {{
    display: flex;
    align-items: center;
    justify-content: space-between;
    margin-bottom: 2.5mm;
  }}
  .exp-company-wrap {{
    display: flex;
    align-items: center;
    gap: 7px;
  }}
  .exp-company {{
    margin: 0;
    font-size: 10.6pt;
    font-weight: 700;
    color: #101b29;
  }}
  .exp-role {{
    padding: 1.5px 7px;
    border-radius: 3px;
    background: #e9f6f8;
    border: 0.7px solid #b4dfe7;
    color: #126f80;
    font-size: 8pt;
    font-weight: 600;
  }}
  .exp-date {{
    font-family: "Consolas", monospace;
    font-size: 8.4pt;
    color: #5b6e84;
  }}

  .flow-strip {{
    display: flex;
    align-items: center;
    justify-content: space-between;
    background: #f5f9fc;
    border: 0.8px solid #dce7f0;
    border-left: 3px solid #1b8fa4;
    border-radius: 4px;
    padding: 2mm 3mm;
    margin-bottom: 2.8mm;
    font-size: 7.9pt;
    color: #243548;
  }}
  .flow-step {{
    font-weight: 600;
  }}
  .flow-arrow {{
    color: #1b8fa4;
    font-weight: 700;
  }}

  .exp-bullets {{
    margin: 0;
    padding: 0;
    list-style: none;
    display: flex;
    flex-direction: column;
    gap: 2.1mm;
  }}
  .exp-bullets li {{
    position: relative;
    padding-left: 11px;
    font-size: 8.65pt;
    color: #2c3849;
    line-height: 1.54;
    text-align: justify;
  }}
  .exp-bullets li::before {{
    content: "";
    position: absolute;
    left: 0;
    top: 6px;
    width: 4.5px;
    height: 4.5px;
    border-radius: 50%;
    background: #1b8fa4;
  }}
  .exp-bullets strong {{
    color: #0f1a27;
  }}

  /* AI Workflow Table-like Rows */
  .kv-grid {{
    display: flex;
    flex-direction: column;
    gap: 2.2mm;
  }}
  .kv-row {{
    display: grid;
    grid-template-columns: 15mm 1fr;
    gap: 2.5mm;
    align-items: baseline;
    font-size: 8.5pt;
  }}
  .kv-k {{
    font-weight: 700;
    color: #147c8f;
    font-size: 8.3pt;
  }}
  .kv-v {{
    color: #253344;
    line-height: 1.5;
    font-size: 8.3pt;
  }}

  /* Education Box */
  .edu-box {{
    display: flex;
    align-items: center;
    justify-content: space-between;
    background: #f5f9fc;
    border: 0.8px solid #dce7f0;
    border-left: 3px solid #1b8fa4;
    border-radius: 4px;
    padding: 3mm 4mm;
  }}
  .edu-school-row {{
    display: flex;
    align-items: center;
    gap: 7px;
  }}
  .edu-school {{
    margin: 0;
    font-size: 10pt;
    font-weight: 700;
    color: #101b29;
  }}
  .edu-degree {{
    padding: 1px 6px;
    border-radius: 3px;
    background: #e6f5f7;
    color: #126f80;
    font-size: 7.8pt;
    font-weight: 600;
  }}
  .edu-major {{
    margin: 1mm 0 0;
    font-size: 8.4pt;
    color: #53667c;
  }}
  .edu-date {{
    font-family: "Consolas", monospace;
    font-size: 8.5pt;
    color: #5b6e84;
  }}

  .main-footer {{
    padding-top: 2.5mm;
    border-top: 0.8px solid #e4ebf2;
    display: flex;
    justify-content: space-between;
    font-size: 7.6pt;
    color: #8294a9;
  }}
</style>
</head>
<body>
  <div class="page">
    <!-- LEFT SIDEBAR -->
    <aside class="sidebar">
      <div class="name-block">
        <div class="name-orn"><i></i><span></span></div>
        <h1 class="name">黄祝城</h1>
        <p class="role-title">视频剪辑 · 信息流投放</p>
        <p class="role-sub">信息流广告 · 短视频内容 · AI 工作流</p>
      </div>

      <div class="side-divider"></div>

      <div class="meta-list">
        <div class="meta-row"><span class="meta-k">性别年龄</span><span class="meta-v">男 · 22 岁</span></div>
        <div class="meta-row"><span class="meta-k">当前状态</span><span class="meta-v">已离职（录用后一周内到岗）</span></div>
        <div class="meta-row"><span class="meta-k">现居地址</span><span class="meta-v">广东梅州丰顺（入职附近租房）</span></div>
        <div class="meta-row"><span class="meta-k">剪辑投放</span><span class="meta-v">2 年剪辑 · 1 年投放（日耗 1W+）</span></div>
        <div class="meta-row"><span class="meta-k">期望城市</span><span class="meta-v">梅州 · 厦门 · 广州（可现场面试）</span></div>
        <div class="meta-row"><span class="meta-k">期望薪资</span><span class="meta-v">6-10K（过往 10K）</span></div>
        <div class="meta-row">
          <span class="meta-k">联系邮箱</span>
          <span class="meta-v email-stack">248327837@qq.com<br/>15676774017@163.com</span>
        </div>
      </div>

      <div class="side-section">
        <h2 class="side-heading">核心技能</h2>
        <div class="chip-wrap">
          <span class="side-chip accent">剪映（主力）</span>
          <span class="side-chip">Premiere</span>
          <span class="side-chip">达芬奇</span>
          <span class="side-chip">After Effects</span>
          <span class="side-chip">Photoshop</span>
        </div>
      </div>

      <div class="side-section">
        <h2 class="side-heading">投放实操平台</h2>
        <div class="chip-wrap">
          <span class="side-chip platform">巨量 AD</span>
          <span class="side-chip platform">巨量星图</span>
          <span class="side-chip platform">DOU+</span>
          <span class="side-chip platform">小红书聚光</span>
          <span class="side-chip platform">腾讯 ADQ</span>
          <span class="side-chip platform">闲鱼超级曝光</span>
        </div>
      </div>

      <div class="side-section">
        <h2 class="side-heading">核心能力</h2>
        <div class="biz-list">
          <div class="biz-item">爆款素材持续产出与批量放量</div>
          <div class="biz-item">流行热点与同行爆款实时拆解跟进</div>
          <div class="biz-item">以投放数据反哺剪辑，AI 提效提质</div>
        </div>
      </div>

      <div class="qr-card">
        <img src="data:image/png;base64,{qr_b64}" alt="作品集二维码" />
        <p class="qr-title">作品集 · 扫码查看</p>
        <p class="qr-desc">54 部广告与短视频精选作品<br/>已分类整理至百度网盘</p>
      </div>
    </aside>

    <!-- RIGHT MAIN COLUMN -->
    <main class="main">
      <div>
        <!-- SECTION 1: PROFILE -->
        <section class="block">
          <div class="sec-head">
            <span class="sec-icon">
              <svg viewBox="0 0 16 16" width="11" height="11"><circle cx="8" cy="5.5" r="2.6" fill="none" stroke="currentColor" stroke-width="1.5"/><path d="M3 13.5c.8-2.4 2.7-3.5 5-3.5s4.2 1.1 5 3.5" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/></svg>
            </span>
            <h2 class="sec-title">个人优势</h2>
          </div>
          <ul class="profile-list">
            <li><strong>多类目剪辑实战：</strong>2 年信息流剪辑经验，长期负责<strong>生活服务、游戏、优惠券推广</strong>类目内容产出；剪映为工作主力，同时熟练使用 PR、PS、AE、达芬奇等专业创作工具，批量粗剪混剪与高质量精剪均能高效胜任。</li>
            <li><strong>剪辑与投放双视角闭环：</strong>兼具 <strong>1 年信息流投放操盘经验</strong>（类目与剪辑素材一致，<strong>日均消耗稳定过万</strong>），熟练使用<strong>巨量 AD、巨量星图、DOU+、小红书聚光、腾讯 ADQ、闲鱼超级曝光</strong>等平台，能直接依据消耗、点击率与转化复盘优化视频结构与风格。</li>
            <li><strong>AI 生产力落地：</strong>深度掌握即梦、ChatGPT、DeepSeek Harness、本地 Minimax H3 等热门 AI 工具，能够结合实际业务场景落地至日常剪辑工作流，显著提升人效与成片表现力。</li>
            <li><strong>高敏度网感与热点融合：</strong>日常紧跟抖音热梗、收藏热门 BGM、关注平台挑战赛及红果短剧内容生态，善于将当下热点自然融入商业创作，兼顾原生网感与转化效率。</li>
            <li><strong>平台规则与抗压协作：</strong>熟悉抖音流量分发逻辑与广告审核红线；善于跨部门沟通协作，勤恳踏实，对高强度投放节奏和快迭代周期具备出色的抗压与适应能力。</li>
          </ul>
        </section>

        <!-- SECTION 2: EXPERIENCE -->
        <section class="block">
          <div class="sec-head">
            <span class="sec-icon">
              <svg viewBox="0 0 16 16" width="11" height="11"><rect x="2" y="4.5" width="12" height="8.5" rx="1.5" fill="none" stroke="currentColor" stroke-width="1.5"/><path d="M5.5 4.5V3.4A1.4 1.4 0 0 1 6.9 2h2.2a1.4 1.4 0 0 1 1.4 1.4v1.1" fill="none" stroke="currentColor" stroke-width="1.5"/></svg>
            </span>
            <h2 class="sec-title">工作经历</h2>
          </div>

          <div class="exp-top">
            <div class="exp-company-wrap">
              <h3 class="exp-company">厦门步庭科技有限公司</h3>
              <span class="exp-role">剪辑部门主管</span>
            </div>
            <span class="exp-date">2024.08 — 2026（已离职）</span>
          </div>

          <div class="flow-strip">
            <span class="flow-step">脚本撰写</span><span class="flow-arrow">→</span>
            <span class="flow-step">素材准备</span><span class="flow-arrow">→</span>
            <span class="flow-step">剪辑制作</span><span class="flow-arrow">→</span>
            <span class="flow-step">发布投放</span><span class="flow-arrow">→</span>
            <span class="flow-step">评论区管理</span><span class="flow-arrow">→</span>
            <span class="flow-step">数据复盘优化</span>
          </div>

          <ul class="exp-bullets">
            <li><strong>广告素材主导产出：</strong>主导负责生活服务、游戏、优惠券推广类目的广告素材产出，独立跑通从脚本撰写、前期素材准备、剪辑成片、发布投放、评论区管理到数据统计复盘与后续优化的全流程闭环。</li>
            <li><strong>多平台信息流投放操盘（1 年）：</strong>亲自操盘与剪辑同垂类的信息流付费投放，熟练运营<strong>巨量 AD、巨量星图、DOU+、小红书聚光、腾讯 ADQ、闲鱼超级曝光</strong>等渠道，稳定实现<strong>日均过万消耗</strong>，以一线投放数据直接指导爆款素材拆解与放量迭代。</li>
            <li><strong>跨岗协同与素材资产管理：</strong>深度配合策划、摄影与投放团队对齐分镜及拍摄需求，系统化管理素材库，确保素材持续稳定覆盖后续剪辑与投放节奏。</li>
            <li><strong>团队管理与 KPI 达成：</strong>统筹剪辑团队日常管理，培训指导剪辑员工提升专业技术水平；对齐公司最新业务战略，对接运营投放侧数据意见，对团队整体 KPI 指标负责。</li>
            <li><strong>公司 AI 工作流实战落地：</strong>负责推动公司 AI 工具运用，手把手教导员工使用 AI 工具实现提效提质，输出可实战复用的 AI 内容生产工作流。</li>
            <li><strong>离职说明：</strong>因原公司业务项目转型，发展方向不再契合个人长期职业规划；目前可配合现场面试，确认录用后一周内即可到岗并在公司附近租房稳定工作。</li>
          </ul>
        </section>

        <!-- SECTION 3: AI & WORKFLOW -->
        <section class="block">
          <div class="sec-head">
            <span class="sec-icon">
              <svg viewBox="0 0 16 16" width="11" height="11"><path d="M8 1.8 9.6 6 14 7.5 9.6 9 8 13.2 6.4 9 2 7.5 6.4 6Z" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linejoin="round"/></svg>
            </span>
            <h2 class="sec-title">AI 工具与工作流</h2>
          </div>
          <div class="kv-grid">
            <div class="kv-row">
              <span class="kv-k">智能体</span>
              <span class="kv-v">Codex · Antigravity · DeepSeek Harness</span>
            </div>
            <div class="kv-row">
              <span class="kv-k">生成工具</span>
              <span class="kv-v">即梦 · 本地 Minimax H3 · ChatGPT · NanoBanana · 本地千问编辑 · Moss 生图</span>
            </div>
          </div>
        </section>

        <!-- SECTION 4: EDUCATION -->
        <section class="block">
          <div class="sec-head">
            <span class="sec-icon">
              <svg viewBox="0 0 16 16" width="11" height="11"><path d="M8 2.5 1.5 6 8 9.5 14.5 6 8 2.5Zm-4.5 5.2v3.6c0 1.2 2 2.2 4.5 2.2s4.5-1 4.5-2.2V7.7" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round"/></svg>
            </span>
            <h2 class="sec-title">教育经历</h2>
          </div>
          <div class="edu-box">
            <div>
              <div class="edu-school-row">
                <h3 class="edu-school">广州工商学院</h3>
                <span class="edu-degree">本科</span>
              </div>
              <p class="edu-major">数字媒体艺术（数字娱乐方向）</p>
            </div>
            <span class="edu-date">2021 — 2025</span>
          </div>
        </section>
      </div>

      <footer class="main-footer">
        <span>黄祝城 · 视频剪辑 / 信息流广告投放</span>
        <span>联系邮箱：248327837@qq.com</span>
      </footer>
    </main>
  </div>
</body>
</html>
"""


def main():
    qr_b64 = base64.b64encode(QR_PATH.read_bytes()).decode("ascii")
    html = build_html(qr_b64)
    tmp_html = PROJECT_ROOT / "data" / "resume-print.html"
    tmp_html.write_text(html, encoding="utf-8")

    with sync_playwright() as p:
        browser = p.chromium.launch(executable_path=r"C:\Program Files\Google\Chrome\Application\chrome.exe")
        page = browser.new_page(viewport={"width": 794, "height": 1123})
        page.set_content(html, wait_until="load")
        page.pdf(
            path=str(OUT_PDF),
            format="A4",
            print_background=True,
            margin={"top": "0", "right": "0", "bottom": "0", "left": "0"},
            prefer_css_page_size=True,
        )
        browser.close()

    # Verify page count & render preview PNG for visual inspection
    doc = pymupdf.open(str(OUT_PDF))
    print(f"PDF generated: {OUT_PDF} ({OUT_PDF.stat().st_size} bytes, {len(doc)} page(s))")
    pix = doc[0].get_pixmap(dpi=160)
    pix.save(str(PREVIEW_PNG))
    doc.close()
    print(f"Preview saved: {PREVIEW_PNG}")


if __name__ == "__main__":
    main()
