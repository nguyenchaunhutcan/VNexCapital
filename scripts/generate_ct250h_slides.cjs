const path = require("path");
const fs = require("fs");
const pptxgen = require("pptxgenjs");
const sharp = require("sharp");

const ROOT = "D:/Project_CT250H_NienLuanChuyenNganh";
const OUT_PPTX = path.join(ROOT, "docs/bao_cao_nien_luan/SLIDE_BAO_CAO_CT250H.pptx");

// Color Palette: Jade Fintech & Academic Deep Navy (No '#' prefix!)
const C = {
  NAVY: "0F172A",       // Dark cover / conclusion / header text
  NAVY_CARD: "1E293B",  // Dark card surface
  NAVY_LINE: "334155",  // Dark card border
  JADE: "059669",       // Primary emerald / jade brand
  JADE_DARK: "047857",  // Deep emerald
  JADE_LIGHT: "ECFDF5", // Soft jade tint
  JADE_MINT: "6EE7B7",  // Bright mint on dark slides
  AMBER: "D97706",      // Gold / highlight / warning stat
  AMBER_LIGHT: "FFFBEB",
  SKY: "0284C7",        // Secondary tech / savings blue
  SKY_LIGHT: "F0F9FF",
  ROSE: "DC2626",       // Risk / bear / alert
  ROSE_LIGHT: "FEF2F2",
  PURPLE: "7C3AED",     // Research / NLP accent
  PURPLE_LIGHT: "F5F3FF",
  WHITE: "FFFFFF",
  CARD_BG: "F8FAFC",
  BORDER: "E2E8F0",
  TEXT: "0F172A",
  MUTED: "475569",
  SUBTLE: "64748B",
  ICE: "CBD5E1",
};

const FONT_HEAD = "Cambria";
const FONT_BODY = "Calibri";
const FONT_MONO = "Courier New";

// Inline crisp vector icons rasterized at 256px via sharp
const SVG_PATHS = {
  shield: '<path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/><path d="m9 12 2 2 4-4"/>',
  layers: '<polygon points="12 2 2 7 12 12 22 7 12 2"/><polyline points="2 17 12 22 22 17"/><polyline points="2 12 12 17 22 12"/>',
  book: '<path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20"/><path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z"/>',
  cpu: '<rect x="4" y="4" width="16" height="16" rx="2"/><rect x="9" y="9" width="6" height="6"/><path d="M9 1v3M15 1v3M9 20v3M15 20v3M20 9h3M20 14h3M1 9h3M1 14h3"/>',
  trend: '<polyline points="22 7 13.5 15.5 8.5 10.5 2 17"/><polyline points="16 7 22 7 22 13"/>',
  target: '<circle cx="12" cy="12" r="10"/><circle cx="12" cy="12" r="6"/><circle cx="12" cy="12" r="2"/>',
  database: '<ellipse cx="12" cy="5" rx="9" ry="3"/><path d="M21 12c0 1.66-4 3-9 3s-9-1.34-9-3"/><path d="M3 5v14c0 1.66 4 3 9 3s9-1.34 9-3V5"/>',
  sparkles: '<path d="m12 3-1.9 5.8a2 2 0 0 1-1.3 1.3L3 12l5.8 1.9a2 2 0 0 1 1.3 1.3L12 21l1.9-5.8a2 2 0 0 1 1.3-1.3L21 12l-5.8-1.9a2 2 0 0 1-1.3-1.3Z"/>',
  check: '<path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"/><polyline points="22 4 12 14.01 9 11.01"/>',
  chart: '<line x1="18" y1="20" x2="18" y2="10"/><line x1="12" y1="20" x2="12" y2="4"/><line x1="6" y1="20" x2="6" y2="14"/>',
  network: '<circle cx="18" cy="5" r="3"/><circle cx="6" cy="12" r="3"/><circle cx="18" cy="19" r="3"/><line x1="8.59" y1="13.51" x2="15.42" y2="17.49"/><line x1="15.41" y1="6.51" x2="8.59" y2="10.49"/>',
  award: '<circle cx="12" cy="8" r="6"/><path d="M15.477 12.89 17 22l-5-3-5 3 1.523-9.11"/>',
  alert: '<path d="m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3Z"/><line x1="12" y1="9" x2="12" y2="13"/><line x1="12" y1="17" x2="12.01" y2="17"/>',
  sliders: '<line x1="4" y1="21" x2="4" y2="14"/><line x1="4" y1="10" x2="4" y2="3"/><line x1="12" y1="21" x2="12" y2="12"/><line x1="12" y1="8" x2="12" y2="3"/><line x1="20" y1="21" x2="20" y2="16"/><line x1="20" y1="12" x2="20" y2="3"/><line x1="1" y1="14" x2="7" y2="14"/><line x1="9" y1="8" x2="15" y2="8"/><line x1="17" y1="16" x2="23" y2="16"/>',
};

async function makeIcon(name, strokeHex) {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="256" height="256" viewBox="0 0 24 24" fill="none" stroke="#${strokeHex}" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">${SVG_PATHS[name]}</svg>`;
  const buf = await sharp(Buffer.from(svg)).png().toBuffer();
  return "image/png;base64," + buf.toString("base64");
}

function mkShadow() {
  return { type: "outer", color: "0F172A", blur: 6, offset: 2, angle: 45, opacity: 0.07 };
}

function addBulletList(slide, items, x, y, w, h, opts = {}) {
  const fontSize = opts.fontSize || 12.5;
  const color = opts.color || C.TEXT;
  const spaceAfter = opts.paraSpaceAfter !== undefined ? opts.paraSpaceAfter : 5;
  const runs = [];
  items.forEach((it, idx) => {
    const isLast = idx === items.length - 1;
    if (typeof it === "string") {
      runs.push({
        text: it,
        options: { bullet: true, breakLine: !isLast, fontSize, color, fontFace: FONT_BODY, paraSpaceAfter: spaceAfter },
      });
    } else {
      // { bold: "...", rest: "..." }
      runs.push({
        text: it.bold + " ",
        options: { bullet: true, bold: true, fontSize, color: it.boldColor || C.NAVY, fontFace: FONT_BODY },
      });
      runs.push({
        text: it.rest,
        options: { breakLine: !isLast, fontSize, color, fontFace: FONT_BODY, paraSpaceAfter: spaceAfter },
      });
    }
  });
  slide.addText(runs, { x, y, w, h, valign: "top", margin: 0 });
}

async function buildPresentation() {
  const pres = new pptxgen();
  pres.layout = "LAYOUT_16x9"; // 10.0" x 5.625"
  pres.author = "Nhom Sinh Vien CT250H - DH Can Tho";
  pres.company = "Truong CNTT va TT - Dai hoc Can Tho";
  pres.subject = "Bao cao Nien luan Chuyen nganh KTPM (CT250H)";
  pres.title = "Nen tang Quan ly Tai san va Co van Dau tu Tich hop Du bao Hoc may VN-Index";

  // Pre-render icon cache
  const icons = {
    shieldJade: await makeIcon("shield", C.JADE),
    shieldWhite: await makeIcon("shield", C.WHITE),
    layersJade: await makeIcon("layers", C.JADE),
    layersSky: await makeIcon("layers", C.SKY),
    bookJade: await makeIcon("book", C.JADE),
    bookAmber: await makeIcon("book", C.AMBER),
    bookPurple: await makeIcon("book", C.PURPLE),
    cpuJade: await makeIcon("cpu", C.JADE),
    cpuSky: await makeIcon("cpu", C.SKY),
    trendJade: await makeIcon("trend", C.JADE),
    trendAmber: await makeIcon("trend", C.AMBER),
    trendWhite: await makeIcon("trend", C.WHITE),
    targetJade: await makeIcon("target", C.JADE),
    targetAmber: await makeIcon("target", C.AMBER),
    dbSky: await makeIcon("database", C.SKY),
    dbJade: await makeIcon("database", C.JADE),
    sparklesPurple: await makeIcon("sparkles", C.PURPLE),
    sparklesJade: await makeIcon("sparkles", C.JADE),
    checkJade: await makeIcon("check", C.JADE),
    checkWhite: await makeIcon("check", C.WHITE),
    chartJade: await makeIcon("chart", C.JADE),
    chartSky: await makeIcon("chart", C.SKY),
    networkPurple: await makeIcon("network", C.PURPLE),
    awardJade: await makeIcon("award", C.JADE),
    awardAmber: await makeIcon("award", C.AMBER),
    awardSky: await makeIcon("award", C.SKY),
    alertRose: await makeIcon("alert", C.ROSE),
    alertAmber: await makeIcon("alert", C.AMBER),
    slidersJade: await makeIcon("sliders", C.JADE),
  };

  function addIconBadge(slide, iconData, x, y, size, circleFill) {
    slide.addShape(pres.ShapeType.ellipse, {
      x, y, w: size, h: size,
      fill: { color: circleFill },
      line: { color: circleFill, pt: 0.5 },
    });
    const pad = size * 0.22;
    slide.addImage({
      data: iconData,
      x: x + pad,
      y: y + pad,
      w: size - pad * 2,
      h: size - pad * 2,
    });
  }

  function addCard(slide, x, y, w, h, fill = C.CARD_BG, border = C.BORDER, useShadow = true) {
    const opts = {
      x, y, w, h,
      fill: { color: fill },
      line: { color: border, pt: 0.8 },
      rectRadius: 0.08,
    };
    if (useShadow) opts.shadow = mkShadow();
    slide.addShape(pres.ShapeType.roundRect, opts);
  }

  // Standard content header + subtle academic citation footer
  function setupLightSlide(slide, sectionTag, tagFill, tagText, title, slideNum, refFooter) {
    slide.background = { color: C.WHITE };
    // Pill badge top-left (motif: rounded badge + icon circles, NO accent lines!)
    slide.addShape(pres.ShapeType.roundRect, {
      x: 0.5, y: 0.30, w: 2.85, h: 0.26,
      fill: { color: tagFill },
      line: { color: tagFill, pt: 0.5 },
      rectRadius: 0.13,
    });
    slide.addText(sectionTag.toUpperCase(), {
      x: 0.5, y: 0.30, w: 2.85, h: 0.26,
      fontFace: FONT_BODY, fontSize: 8.5, bold: true, color: tagText,
      align: "center", valign: "middle", charSpacing: 0.8, margin: 0,
    });
    // Slide number badge top-right
    slide.addShape(pres.ShapeType.ellipse, {
      x: 9.16, y: 0.28, w: 0.34, h: 0.34,
      fill: { color: C.CARD_BG },
      line: { color: C.BORDER, pt: 0.75 },
    });
    slide.addText(String(slideNum).padStart(2, "0"), {
      x: 9.16, y: 0.28, w: 0.34, h: 0.34,
      fontFace: FONT_BODY, fontSize: 9.5, bold: true, color: C.MUTED,
      align: "center", valign: "middle", margin: 0,
    });
    // Slide title (single-line safe sizing)
    const titleSize = title.length > 58 ? 18.2 : 19.2;
    slide.addText(title, {
      x: 0.5, y: 0.62, w: 9.0, h: 0.42,
      fontFace: FONT_HEAD, fontSize: titleSize, bold: true, color: C.NAVY,
      valign: "middle", margin: 0,
    });
    // Academic citation footer
    if (refFooter) {
      slide.addText(refFooter, {
        x: 0.5, y: 5.26, w: 9.0, h: 0.22,
        fontFace: FONT_BODY, fontSize: 8.5, italic: true, color: C.SUBTLE,
        valign: "middle", margin: 0,
      });
    }
  }

  // =========================================================================
  // SLIDE 1: DARK COVER SLIDE
  // =========================================================================
  {
    const s = pres.addSlide();
    s.background = { color: C.NAVY };

    // Subtle decorative geometric circles in top-right (motif: circles)
    s.addShape(pres.ShapeType.ellipse, {
      x: 7.7, y: -0.9, w: 3.2, h: 3.2,
      fill: { color: C.JADE, transparency: 88 },
      line: { color: C.JADE, transparency: 80, pt: 1 },
    });
    s.addShape(pres.ShapeType.ellipse, {
      x: 8.4, y: 0.5, w: 2.1, h: 2.1,
      fill: { color: C.SKY, transparency: 90 },
      line: { color: C.SKY, transparency: 82, pt: 1 },
    });

    // University Header Pill
    s.addShape(pres.ShapeType.roundRect, {
      x: 0.6, y: 0.52, w: 5.65, h: 0.34,
      fill: { color: C.NAVY_CARD },
      line: { color: C.NAVY_LINE, pt: 0.8 },
      rectRadius: 0.17,
    });
    s.addText("TRƯỜNG ĐẠI HỌC CẦN THƠ  •  TRƯỜNG CNTT & TT  •  KHOA CNPM", {
      x: 0.6, y: 0.52, w: 5.65, h: 0.34,
      fontFace: FONT_BODY, fontSize: 9.5, bold: true, color: C.JADE_MINT,
      align: "center", valign: "middle", charSpacing: 0.8, margin: 0,
    });

    s.addText("NIÊN LUẬN CHUYÊN NGÀNH KỸ THUẬT PHẦN MỀM (CT250H)", {
      x: 0.6, y: 1.02, w: 8.8, h: 0.30,
      fontFace: FONT_BODY, fontSize: 12, bold: true, color: C.ICE,
      margin: 0, charSpacing: 1.2,
    });

    // Main Title
    s.addText("NỀN TẢNG QUẢN LÝ TÀI SẢN & CỐ VẤN ĐẦU TƯ\nTÍCH HỢP MÔ HÌNH TỔ HỢP DỰ BÁO VN-INDEX", {
      x: 0.6, y: 1.40, w: 8.8, h: 1.18,
      fontFace: FONT_HEAD, fontSize: 27, bold: true, color: C.WHITE,
      valign: "top", margin: 0,
    });

    s.addText("Kết hợp Sổ cái kép ACID, Tối ưu danh mục Markowitz – MiFID II, Zero-Trust AI Copilot\nvà Nghiên cứu Học máy Tổ hợp Đa Góc Nhìn (Boruta • mRMR • Đồ thị Nhân quả Tin tức)", {
      x: 0.6, y: 2.66, w: 8.6, h: 0.56,
      fontFace: FONT_BODY, fontSize: 13, color: C.ICE,
      valign: "top", margin: 0,
    });

    // 4 Highlight Metric Badges
    const kpis = [
      { num: "ACID 100%", lbl: "Sổ cái kép & Lô 100 HOSE", col: C.JADE_MINT },
      { num: "< 3 ms", lbl: "Suy luận ONNX trong JVM", col: "38BDF8" },
      { num: "60,85%", lbl: "Mean 5Y Macro-F1 (T+20)", col: "FBBF24" },
      { num: "15.665", lbl: "Bài báo Kiểm định Granger", col: "C4B5FD" },
    ];
    kpis.forEach((k, i) => {
      const bx = 0.6 + i * 2.24;
      s.addShape(pres.ShapeType.roundRect, {
        x: bx, y: 3.42, w: 2.08, h: 0.86,
        fill: { color: C.NAVY_CARD },
        line: { color: C.NAVY_LINE, pt: 0.8 },
        rectRadius: 0.08,
      });
      s.addText(k.num, {
        x: bx + 0.12, y: 3.50, w: 1.84, h: 0.40,
        fontFace: FONT_HEAD, fontSize: 20, bold: true, color: k.col,
        margin: 0,
      });
      s.addText(k.lbl, {
        x: bx + 0.12, y: 3.92, w: 1.84, h: 0.28,
        fontFace: FONT_BODY, fontSize: 9.5, color: C.ICE,
        margin: 0,
      });
    });

    // Presenter & Advisor Info Box
    s.addShape(pres.ShapeType.roundRect, {
      x: 0.6, y: 4.50, w: 8.8, h: 0.78,
      fill: { color: C.NAVY_CARD },
      line: { color: C.NAVY_LINE, pt: 0.8 },
      rectRadius: 0.08,
    });
    s.addText([
      { text: "Nhóm sinh viên thực hiện: ", options: { bold: true, color: C.JADE_MINT } },
      { text: "[Điền Họ tên & MSSV 3 thành viên]      ", options: { color: C.WHITE } },
      { text: "Giảng viên hướng dẫn: ", options: { bold: true, color: C.JADE_MINT } },
      { text: "Thầy Thanh  •  Cần Thơ, 12/2026", options: { color: C.WHITE } },
    ], {
      x: 0.8, y: 4.50, w: 8.4, h: 0.78,
      fontFace: FONT_BODY, fontSize: 11.5, valign: "middle", margin: 0,
    });

    s.addNotes("Kính chào Thầy và Hội đồng chấm học phần Niên luận chuyên ngành Kỹ thuật phần mềm CT250H. Đề tài của nhóm em giải quyết trọn vẹn hai trụ cột: (1) Xây dựng nền tảng quản lý tài sản & Robo-Advisor chuẩn kỹ thuật phần mềm tài chính, và (2) Nghiên cứu chuyên sâu hệ thống mô hình học máy tổ hợp dự báo xu hướng VN-Index chu kỳ T+20 có kiểm chứng học thuật chặt chẽ.");
  }

  // =========================================================================
  // SLIDE 2: BÀI TOÁN THỰC TIỄN & MỤC TIÊU KÉP (SE + ML SCIENCE)
  // =========================================================================
  {
    const s = pres.addSlide();
    setupLightSlide(
      s,
      "Tổng quan & Đặt vấn đề",
      C.JADE_LIGHT,
      C.JADE_DARK,
      "Khoảng Trống Thực Tiễn & Định Hướng Giải Pháp Kép",
      2,
      "Cơ sở học thuật: Markowitz (J. Finance, 1952)  •  MiFID II Suitability  •  López de Prado (Advances in Financial ML, Wiley 2018)"
    );

    // Left Card: Software Engineering Challenge
    addCard(s, 0.5, 1.18, 4.35, 2.75, C.CARD_BG, C.BORDER);
    addIconBadge(s, icons.shieldJade, 0.70, 1.35, 0.44, C.JADE_LIGHT);
    s.addText("Thách thức Kỹ thuật Phần mềm Tài chính", {
      x: 1.24, y: 1.37, w: 3.45, h: 0.40,
      fontFace: FONT_HEAD, fontSize: 14, bold: true, color: C.NAVY, valign: "middle", margin: 0,
    });
    addBulletList(s, [
      { bold: "Sai lệch số dư Floating-Point:", rest: "Các app ghi chép thông thường thiếu bất biến kế toán, dễ lệch tiền khi giao dịch đồng thời hoặc tái tục lãi tiết kiệm." },
      { bold: "Danh mục tĩnh (Frozen SAA):", rest: "Chỉ khảo sát rủi ro 1 lần khiến nhà đầu tư hứng trọn các đợt sụt giảm chu kỳ (như VN-Index 2022 giảm >35%)." },
      { bold: "Rủi ro ảo giác LLM (Hallucination):", rest: "Chatbot tài chính tự tính nhẩm số liệu hoặc khuyên đặt lệnh thiếu kiểm soát rủi ro và bước lô sàn HOSE (100 cp)." },
    ], 0.70, 1.88, 3.95, 1.95, { fontSize: 11.2, paraSpaceAfter: 6 });

    // Right Card: Machine Learning Research Challenge
    addCard(s, 5.15, 1.18, 4.35, 2.75, C.CARD_BG, C.BORDER);
    addIconBadge(s, icons.trendAmber, 5.35, 1.35, 0.44, C.AMBER_LIGHT);
    s.addText("Thách thức Khoa học Học máy Chuỗi Thời gian", {
      x: 5.89, y: 1.37, w: 3.45, h: 0.40,
      fontFace: FONT_HEAD, fontSize: 14, bold: true, color: C.NAVY, valign: "middle", margin: 0,
    });
    addBulletList(s, [
      { bold: "Phi dừng & Tỷ lệ Tín hiệu/Nhiễu thấp:", rest: "Dự báo T+1 bị nhiễu trắng áp đảo; ngưỡng cố định ±5% mất ý nghĩa khi biến động thị trường đổi pha." },
      { bold: "Bẫy rò rỉ tương lai (Data Leakage):", rest: "Chia ngẫu nhiên 80/20 hoặc chồng lấn nhãn 20 phiên làm phồng điểm ảo, thất bại khi chạy thực tế." },
      { bold: "Lời nguyền số chiều (Curse of Dimensionality):", rest: "Mở rộng lên 257 đặc trưng (514 chiều) trên ~4.500 phiên khiến mô hình đơn lẻ quá khớp nghiêm trọng." },
    ], 5.35, 1.88, 3.95, 1.95, { fontSize: 11.2, paraSpaceAfter: 6 });

    // Bottom Unified Architecture Banner
    addCard(s, 0.5, 4.10, 9.0, 1.02, C.NAVY, C.NAVY_LINE, false);
    addIconBadge(s, icons.checkWhite, 0.72, 4.37, 0.48, C.JADE);
    s.addText("GIẢI PHÁP ĐỀ XUẤT (50% HỆ THỐNG PHẦN MỀM  +  50% NGHIÊN CỨU HỌC MÁY)", {
      x: 1.36, y: 4.22, w: 7.9, h: 0.26,
      fontFace: FONT_BODY, fontSize: 11, bold: true, color: C.JADE_MINT, charSpacing: 0.6, margin: 0,
    });
    s.addText("Kết hợp lõi Sổ cái kép ACID + Tối ưu Markowitz–MiFID II + Zero-Trust AI Copilot (Java 21 / PostgreSQL 16 / ONNX < 3 ms) với Hệ thống nghiên cứu dự báo VN-Index T+20 đa tầng (Ultra-Ensemble v3/v4, Boruta + mRMR và Đồ thị nhân quả 15.665 bài báo).", {
      x: 1.36, y: 4.50, w: 7.95, h: 0.52,
      fontFace: FONT_BODY, fontSize: 11.2, color: C.WHITE, margin: 0,
    });

    s.addNotes("Slide 2 nêu rõ lý do đề tài kết hợp chặt giữa Kỹ thuật phần mềm và Khoa học dữ liệu. Ở góc độ phần mềm, quản lý tài sản đòi hỏi Sổ cái kép chuẩn ngân hàng và cơ chế chống ảo giác AI. Ở góc độ nghiên cứu, dự báo thị trường Việt Nam phải giải quyết 3 bài toán kinh điển: ngưỡng biến động động, chống rò rỉ thời gian (Purged Walk-Forward) và xử lý lời nguyền số chiều trên 257 đặc trưng.");
  }

  // =========================================================================
  // SLIDE 3: PHẦN I - KIẾN TRÚC TỔNG THỂ MODULAR MONOLITH (HEXAGONAL)
  // =========================================================================
  {
    const s = pres.addSlide();
    setupLightSlide(
      s,
      "Phần I • Kiến trúc Phần mềm (1/7)",
      C.SKY_LIGHT,
      C.SKY,
      "Kiến Trúc Modular Monolith (Hexagonal) & Hạ Tầng Triển Khai",
      3,
      "Cơ sở kỹ thuật: Ports & Adapters (Cockburn, 2005)  •  ONNX Runtime JVM [T4]  •  PostgreSQL 16 Isolation [T9]  •  Cloudflare Edge [T6-T8]"
    );

    // 4 Architectural Tier Cards (Left-to-Right Flow)
    const tiers = [
      {
        title: "1. Client & Edge",
        sub: "Cloudflare + Vite SPA",
        bg: C.SKY_LIGHT,
        icon: icons.layersSky,
        pts: ["React 18/19 + TypeScript", "Vite SPA (~20MB Nginx)", "Cloudflare CDN, TLS & Bot Fight Mode", "Recharts & TanStack Query"],
      },
      {
        title: "2. Core Backend",
        sub: "Java 21 • Spring Boot 3.3",
        bg: C.JADE_LIGHT,
        icon: icons.shieldJade,
        pts: ["Spring Security 6 + JWT", "ACID Double-Entry Ledger", "Markowitz MVO Solver", "Spring Batch Nightly Audit"],
      },
      {
        title: "3. AI & ONNX",
        sub: "Zero-Python Runtime",
        bg: C.PURPLE_LIGHT,
        icon: icons.cpuSky,
        pts: ["ONNX Runtime nhúng JVM", "Suy luận T+20 < 3 ms", "Spring AI Zero-Trust Tool", "Kiểm tra Parity & Checksum"],
      },
      {
        title: "4. Unified Data",
        sub: "PostgreSQL 16 Duy Nhất",
        bg: C.AMBER_LIGHT,
        icon: icons.dbJade,
        pts: ["Bảng Sổ cái bất biến ACID", "pgvector (HNSW Index)", "Full-Text Search (GIN)", "Loại bỏ lỗi Dual-Write"],
      },
    ];

    tiers.forEach((t, i) => {
      const cx = 0.5 + i * 2.30;
      addCard(s, cx, 1.18, 2.10, 2.75, C.CARD_BG, C.BORDER);
      addIconBadge(s, t.icon, cx + 0.14, 1.32, 0.40, t.bg);
      s.addText(t.title, {
        x: cx + 0.60, y: 1.30, w: 1.40, h: 0.24,
        fontFace: FONT_HEAD, fontSize: 12.2, bold: true, color: C.NAVY, margin: 0,
      });
      s.addText(t.sub, {
        x: cx + 0.60, y: 1.53, w: 1.40, h: 0.20,
        fontFace: FONT_BODY, fontSize: 9.2, bold: true, color: C.JADE_DARK, margin: 0,
      });
      addBulletList(s, t.pts, cx + 0.14, 1.88, 1.84, 1.92, { fontSize: 10.3, paraSpaceAfter: 5 });

      if (i < 3) {
        s.addText("→", {
          x: cx + 2.10, y: 2.35, w: 0.20, h: 0.35,
          fontFace: FONT_BODY, fontSize: 15, bold: true, color: C.JADE, align: "center", valign: "middle", margin: 0,
        });
      }
    });

    // Bottom Key Architectural Trade-off Decisions (2 Columns)
    addCard(s, 0.5, 4.10, 4.38, 1.04, C.JADE_LIGHT, "A7F3D0", false);
    s.addText("Quyết định 1: Tại sao chọn React + Vite thay vì Next.js SSR?", {
      x: 0.68, y: 4.18, w: 4.05, h: 0.24,
      fontFace: FONT_HEAD, fontSize: 11.5, bold: true, color: C.JADE_DARK, margin: 0,
    });
    s.addText("Dashboard tài sản cá nhân nằm sau lớp xác thực JWT (không cần SEO), giúp loại bỏ lỗi Hydration trên biểu đồ tài chính và giảm RAM container từ ~300MB xuống ~20MB.", {
      x: 0.68, y: 4.44, w: 4.05, h: 0.60,
      fontFace: FONT_BODY, fontSize: 10.2, color: C.TEXT, margin: 0,
    });

    addCard(s, 5.12, 4.10, 4.38, 1.04, C.SKY_LIGHT, "BAE6FD", false);
    s.addText("Quyết định 2: Tại sao nhúng ONNX vào JVM + gom về PostgreSQL 16?", {
      x: 5.30, y: 4.18, w: 4.05, h: 0.24,
      fontFace: FONT_HEAD, fontSize: 11.5, bold: true, color: C.SKY, margin: 0,
    });
    s.addText("Chạy mô hình trực tiếp trong RAM Java (< 3ms) xóa bỏ độ trễ mạng & chi phí duy trì Python microservice; gom Relational + pgvector về 1 CSDL đảm bảo giao dịch ACID tuyệt đối.", {
      x: 5.30, y: 4.44, w: 4.05, h: 0.60,
      fontFace: FONT_BODY, fontSize: 10.2, color: C.TEXT, margin: 0,
    });

    s.addNotes("Ở tiêu chí đánh giá Kiến trúc & Khoa học máy tính (20% điểm học phần), nhóm áp dụng kiến trúc Modular Monolith theo mẫu Ports & Adapters. Hai quyết định thiết kế đắt giá nhất là: (1) Nhúng thẳng ONNX Runtime vào JVM để suy luận dưới 3ms không cần Python server lúc chạy thật, và (2) Hợp nhất dữ liệu giao dịch ACID, trạng thái EMA và Vector Store pgvector vào duy nhất PostgreSQL 16.");
  }

  // =========================================================================
  // SLIDE 4: LÕI SỔ CÁI KÉP (ACID DOUBLE-ENTRY LEDGER) & ĐỐI SOÁT
  // =========================================================================
  {
    const s = pres.addSlide();
    setupLightSlide(
      s,
      "Phần I • Nghiệp vụ Lõi (2/7)",
      C.SKY_LIGHT,
      C.SKY,
      "Lõi Sổ Cái Kép (Double-Entry Bookkeeping) & Kiểm Toán Tự Động",
      4,
      "Chuẩn mực kế toán & CSDL: Pacioli Double-Entry Invariant  •  NUMERIC(19,4) Exact Arithmetic  •  Pessimistic Locking (SELECT FOR UPDATE)"
    );

    // Left: Accounting Invariant + Concurrency
    addCard(s, 0.5, 1.18, 4.25, 3.92, C.CARD_BG, C.BORDER);
    addIconBadge(s, icons.dbSky, 0.68, 1.34, 0.42, C.SKY_LIGHT);
    s.addText("Bất Biến Kế Toán & Chống Tranh Chấp", {
      x: 1.18, y: 1.36, w: 3.4, h: 0.36,
      fontFace: FONT_HEAD, fontSize: 13.8, bold: true, color: C.NAVY, valign: "middle", margin: 0,
    });

    // Formula box
    addCard(s, 0.68, 1.84, 3.88, 0.60, C.NAVY, C.NAVY_LINE, false);
    s.addText("∑ Debit (Ghi Nợ) − ∑ Credit (Ghi Có) ≡ 0", {
      x: 0.68, y: 1.84, w: 3.88, h: 0.60,
      fontFace: FONT_MONO, fontSize: 10.5, bold: true, color: C.JADE_MINT,
      align: "center", valign: "middle", margin: 0,
    });

    addBulletList(s, [
      { bold: "Append-Only Immutability:", rest: "Không bao giờ UPDATE/DELETE trực tiếp số dư; mọi biến động (nạp vốn, mua CP, tất toán vàng) đều sinh cặp bút toán đối ứng." },
      { bold: "Số học chính xác tuyệt đối:", rest: "Sử dụng BigDecimal (Java) & NUMERIC(19,4) (PostgreSQL), loại bỏ 100% sai số dấu phẩy động IEEE 754." },
      { bold: "Khóa bi quan thứ tự định trước:", rest: "Sắp xếp ID tài khoản tăng dần trước khi SELECT ... FOR UPDATE, chống cả Race Condition lẫn Deadlock." },
      { bold: "Spring Batch Nightly Worker:", rest: "Tự động tính lãi tích lũy sổ tiết kiệm hàng đêm, tái tục lãi kép đáo hạn và quét đối soát toàn hệ thống." },
    ], 0.68, 2.58, 3.88, 2.40, { fontSize: 10.5, paraSpaceAfter: 5 });

    // Right Top: Sample Double-Entry Ledger Table
    addCard(s, 4.95, 1.18, 4.55, 2.52, C.CARD_BG, C.BORDER);
    s.addText("Minh họa Bút toán: Mua 1.000 CP FPT giá 130.000đ (Phí 0,15%)", {
      x: 5.10, y: 1.28, w: 4.25, h: 0.26,
      fontFace: FONT_HEAD, fontSize: 11.0, bold: true, color: C.NAVY, margin: 0,
    });

    const ledgerRows = [
      [
        { text: "Tài khoản Sổ cái", options: { bold: true, color: C.WHITE, fill: { color: C.NAVY } } },
        { text: "Loại", options: { bold: true, color: C.WHITE, fill: { color: C.NAVY }, align: "center" } },
        { text: "Ghi Nợ (Debit)", options: { bold: true, color: C.WHITE, fill: { color: C.NAVY }, align: "right" } },
        { text: "Ghi Có (Credit)", options: { bold: true, color: C.WHITE, fill: { color: C.NAVY }, align: "right" } },
      ],
      [
        { text: "ASSET:STOCK:FPT", options: { fontFace: FONT_MONO, fontSize: 9.0 } },
        { text: "Tài sản", options: { align: "center" } },
        { text: "130.000.000 đ", options: { align: "right", bold: true, color: C.JADE_DARK } },
        { text: "0 đ", options: { align: "right", color: C.SUBTLE } },
      ],
      [
        { text: "EXPENSE:FEE:BROKER", options: { fontFace: FONT_MONO, fontSize: 9.0 } },
        { text: "Chi phí", options: { align: "center" } },
        { text: "195.000 đ", options: { align: "right", bold: true, color: C.AMBER } },
        { text: "0 đ", options: { align: "right", color: C.SUBTLE } },
      ],
      [
        { text: "ASSET:CASH:VND", options: { fontFace: FONT_MONO, fontSize: 9.0 } },
        { text: "Tiền mặt", options: { align: "center" } },
        { text: "0 đ", options: { align: "right", color: C.SUBTLE } },
        { text: "130.195.000 đ", options: { align: "right", bold: true, color: C.ROSE } },
      ],
      [
        { text: "TỔNG CÂN ĐỐI", options: { bold: true, fill: { color: C.JADE_LIGHT } } },
        { text: "ACID OK", options: { bold: true, align: "center", color: C.JADE_DARK, fill: { color: C.JADE_LIGHT } } },
        { text: "130.195.000 đ", options: { bold: true, align: "right", fill: { color: C.JADE_LIGHT } } },
        { text: "130.195.000 đ", options: { bold: true, align: "right", fill: { color: C.JADE_LIGHT } } },
      ],
    ];
    s.addTable(ledgerRows, {
      x: 5.10, y: 1.62, w: 4.25,
      colW: [1.63, 0.62, 1.00, 1.00],
      rowH: 0.34,
      fontFace: FONT_BODY, fontSize: 9.4, color: C.TEXT,
      border: { pt: 0.5, color: C.BORDER },
      valign: "middle",
    });

    // Right Bottom: Compound Interest & Audit Guarantee
    addCard(s, 4.95, 3.82, 4.55, 1.28, C.JADE_LIGHT, "A7F3D0", false);
    addIconBadge(s, icons.checkJade, 5.12, 4.02, 0.40, C.WHITE);
    s.addText("Động cơ Lãi kép & Kiểm toán Độc lập", {
      x: 5.62, y: 3.96, w: 3.7, h: 0.26,
      fontFace: FONT_HEAD, fontSize: 12, bold: true, color: C.JADE_DARK, margin: 0,
    });
    s.addText("Tự động hạch toán lãi dự thu hàng ngày A = P × (r / 365) và nhập gốc khi đáo hạn. Kiểm thử độc lập (ledger-integrity.json) xác nhận độ lệch tổng sổ cái bằng đúng 0.0000 VND trên mọi kịch bản.", {
      x: 5.62, y: 4.25, w: 3.72, h: 0.75,
      fontFace: FONT_BODY, fontSize: 10.3, color: C.TEXT, margin: 0,
    });

    s.addNotes("Slide 4 trình bày lõi nghiệp vụ kế toán ngân hàng: Sổ cái kép (Double-Entry Ledger). Thay vì lưu một cột balance dễ bị sai lệch khi hai giao dịch chạy song song, mọi giao dịch mua cổ phiếu, vàng hay gửi tiết kiệm đều ghi cặp Nợ - Có cân bằng tuyệt đối đến 4 chữ số thập phân.");
  }

  // =========================================================================
  // SLIDE 5: KHẢO SÁT KHẨU VỊ RỦI RO MIFID II / SEC -> HỆ SỐ LAMBDA & SAA
  // =========================================================================
  {
    const s = pres.addSlide();
    setupLightSlide(
      s,
      "Phần I • Định lượng Rủi ro (3/7)",
      C.SKY_LIGHT,
      C.SKY,
      "Lượng Hóa Khẩu Vị Rủi Ro Chuẩn MiFID II & Mỏ Neo Chiến Lược SAA",
      5,
      "Cơ sở lý thuyết: MiFID II (EU Directive 2014/65/EU)  •  SEC Rule 206(4)-7  •  Kahneman & Tversky (Prospect Theory / Loss Aversion, 1979)"
    );

    // Top 2 Pillars: Risk Capacity vs Risk Tolerance
    addCard(s, 0.5, 1.16, 4.38, 1.48, C.SKY_LIGHT, "BAE6FD", false);
    addIconBadge(s, icons.shieldJade, 0.68, 1.32, 0.40, C.WHITE);
    s.addText("Trục 1: Năng lực Chịu rủi ro (Risk Capacity)", {
      x: 1.18, y: 1.30, w: 3.55, h: 0.26,
      fontFace: FONT_HEAD, fontSize: 12.2, bold: true, color: C.NAVY, margin: 0,
    });
    s.addText("Đo lường khách quan khả năng tài chính (Câu 1: Kỳ hạn tích sản 1–5+ năm; Câu 2: Tỷ lệ dòng tiền thặng dư & Quỹ khẩn cấp 3–6 tháng). Ngăn người dùng đưa tiền sinh hoạt ngắn hạn vào tài sản biến động cao.", {
      x: 1.18, y: 1.60, w: 3.55, h: 0.92,
      fontFace: FONT_BODY, fontSize: 10.3, color: C.TEXT, margin: 0,
    });

    addCard(s, 5.12, 1.16, 4.38, 1.48, C.AMBER_LIGHT, "FDE68A", false);
    addIconBadge(s, icons.slidersJade, 5.30, 1.32, 0.40, C.WHITE);
    s.addText("Trục 2: Tâm lý Chịu rủi ro (Risk Tolerance)", {
      x: 5.80, y: 1.30, w: 3.55, h: 0.26,
      fontFace: FONT_HEAD, fontSize: 12.2, bold: true, color: C.NAVY, margin: 0,
    });
    s.addText("Đo lường chủ quan mức ác cảm thua lỗ — Loss Aversion (Câu 3: Mục tiêu sinh lời; Câu 4: Stress-test phản ứng khi danh mục giảm -15%; Câu 5: Kinh nghiệm thực chiến). Thang chuẩn hóa 0–100 điểm.", {
      x: 5.80, y: 1.60, w: 3.55, h: 0.92,
      fontFace: FONT_BODY, fontSize: 10.3, color: C.TEXT, margin: 0,
    });

    // Mapping Formula Banner
    addCard(s, 0.5, 2.78, 9.0, 0.54, C.NAVY, C.NAVY_LINE, false);
    s.addText("Ánh xạ Toán học:  Risk Score S ∈ [0, 100]  ⟶  Hệ số ngại rủi ro λ = 10,0 − 0,09 × S ∈ [1,0 ; 10,0]", {
      x: 0.5, y: 2.78, w: 9.0, h: 0.54,
      fontFace: FONT_MONO, fontSize: 10.2, bold: true, color: C.JADE_MINT,
      align: "center", valign: "middle", margin: 0,
    });

    // Bottom Table: SAA Baseline Matrix
    const saaRows = [
      [
        { text: "Phân nhóm Nhà đầu tư", options: { bold: true, color: C.WHITE, fill: { color: C.NAVY } } },
        { text: "Điểm S", options: { bold: true, color: C.WHITE, fill: { color: C.NAVY }, align: "center" } },
        { text: "Hệ số λ", options: { bold: true, color: C.WHITE, fill: { color: C.NAVY }, align: "center" } },
        { text: "Cổ phiếu (SAA)", options: { bold: true, color: C.WHITE, fill: { color: C.JADE_DARK }, align: "center" } },
        { text: "Vàng (SAA)", options: { bold: true, color: C.WHITE, fill: { color: C.AMBER }, align: "center" } },
        { text: "Tiết kiệm (SAA)", options: { bold: true, color: C.WHITE, fill: { color: C.SKY }, align: "center" } },
      ],
      [
        { text: "1. Bảo toàn vốn (Conservative)", options: { bold: true } },
        { text: "0 – 30", options: { align: "center" } },
        { text: "7,3 – 10,0", options: { align: "center", fontFace: FONT_MONO } },
        { text: "15%", options: { align: "center", bold: true, color: C.JADE_DARK } },
        { text: "25%", options: { align: "center", bold: true, color: C.AMBER } },
        { text: "60%", options: { align: "center", bold: true, color: C.SKY } },
      ],
      [
        { text: "2. Cân bằng (Moderate / Balanced)", options: { bold: true, fill: { color: C.CARD_BG } } },
        { text: "31 – 65", options: { align: "center", fill: { color: C.CARD_BG } } },
        { text: "4,1 – 7,2", options: { align: "center", fontFace: FONT_MONO, fill: { color: C.CARD_BG } } },
        { text: "35%", options: { align: "center", bold: true, color: C.JADE_DARK, fill: { color: C.CARD_BG } } },
        { text: "35%", options: { align: "center", bold: true, color: C.AMBER, fill: { color: C.CARD_BG } } },
        { text: "30%", options: { align: "center", bold: true, color: C.SKY, fill: { color: C.CARD_BG } } },
      ],
      [
        { text: "3. Tăng trưởng (Aggressive Growth)", options: { bold: true } },
        { text: "66 – 100", options: { align: "center" } },
        { text: "1,0 – 4,0", options: { align: "center", fontFace: FONT_MONO } },
        { text: "60%", options: { align: "center", bold: true, color: C.JADE_DARK } },
        { text: "25%", options: { align: "center", bold: true, color: C.AMBER } },
        { text: "15%", options: { align: "center", bold: true, color: C.SKY } },
      ],
    ];
    s.addTable(saaRows, {
      x: 0.5, y: 3.46, w: 9.0,
      colW: [2.75, 1.05, 1.20, 1.33, 1.33, 1.34],
      rowH: 0.39,
      fontFace: FONT_BODY, fontSize: 10.3, color: C.TEXT,
      border: { pt: 0.5, color: C.BORDER },
      valign: "middle",
    });

    s.addNotes("Slide 5 giải thích cơ sở khoa học của bộ khảo sát khẩu vị rủi ro: tuân thủ chuẩn MiFID II châu Âu bằng cách tách biệt Năng lực tài chính khách quan (Risk Capacity) và Tâm lý chịu đựng chủ quan (Risk Tolerance), từ đó ánh xạ tuyến tính ra hệ số ngại rủi ro Lambda đưa trực tiếp vào hàm thỏa dụng Markowitz.");
  }

  // =========================================================================
  // SLIDE 6: TỐI ƯU HÓA DANH MỤC ĐỘNG (SAA + ML TAA + MARKOWITZ + LÔ 100)
  // =========================================================================
  {
    const s = pres.addSlide();
    setupLightSlide(
      s,
      "Phần I • Tối ưu Danh mục (4/7)",
      C.SKY_LIGHT,
      C.SKY,
      "Cơ Chế Tái Cơ Cấu Động: Neo SAA + Ra-Đa TAA + Markowitz MVO",
      6,
      "Cơ sở toán học: Mean-Variance Optimization (Markowitz, 1952)  •  Tactical Asset Allocation Safety Band (±15%)  •  HOSE Board Lot Truncation"
    );

    // Top 3-Step Pipeline Cards
    const steps = [
      {
        badge: "TẦNG 1 • CON NGƯỜI",
        title: "Mỏ neo Chiến lược (SAA)",
        desc: "Khảo sát rủi ro cố định hệ số λ ∈ [1, 10] và tỷ trọng chuẩn w_SAA dài hạn.",
        fill: C.CARD_BG,
        icon: icons.targetJade,
      },
      {
        badge: "TẦNG 2 • HỌC MÁY T+20",
        title: "Ra-đa Chiến thuật (TAA)",
        desc: "Mô hình ONNX xuất tín hiệu s_i ∈ {-1, 0, +1} & độ tin cậy P_i cập nhật kỳ vọng μ_i(t).",
        fill: C.JADE_LIGHT,
        icon: icons.cpuJade,
      },
      {
        badge: "TẦNG 3 • BỘ GIẢI LỒI JAVA",
        title: "Markowitz + Quy đổi Lô",
        desc: "Giải tối ưu bậc hai trong biên an toàn ±15% & làm tròn lô 100 CP HOSE / chỉ vàng.",
        fill: C.SKY_LIGHT,
        icon: icons.chartSky,
      },
    ];
    steps.forEach((st, i) => {
      const sx = 0.5 + i * 3.08;
      addCard(s, sx, 1.16, 2.84, 1.56, st.fill, C.BORDER);
      addIconBadge(s, st.icon, sx + 0.14, 1.30, 0.38, C.WHITE);
      s.addText(st.badge, {
        x: sx + 0.60, y: 1.28, w: 2.1, h: 0.18,
        fontFace: FONT_BODY, fontSize: 8.5, bold: true, color: C.JADE_DARK, margin: 0,
      });
      s.addText(st.title, {
        x: sx + 0.60, y: 1.46, w: 2.1, h: 0.24,
        fontFace: FONT_HEAD, fontSize: 11.8, bold: true, color: C.NAVY, margin: 0,
      });
      s.addText(st.desc, {
        x: sx + 0.14, y: 1.80, w: 2.56, h: 0.82,
        fontFace: FONT_BODY, fontSize: 10.2, color: C.TEXT, margin: 0,
      });
      if (i < 2) {
        s.addText("→", {
          x: sx + 2.84, y: 1.75, w: 0.24, h: 0.35,
          fontFace: FONT_BODY, fontSize: 15, bold: true, color: C.JADE, align: "center", valign: "middle", margin: 0,
        });
      }
    });

    // Bottom Left: Mathematical Formulation Card
    addCard(s, 0.5, 2.90, 4.75, 2.22, C.NAVY, C.NAVY_LINE, false);
    s.addText("Mô Hình Hóa Toán Học Trong Bộ Giải Java", {
      x: 0.70, y: 3.02, w: 4.35, h: 0.28,
      fontFace: FONT_HEAD, fontSize: 12.8, bold: true, color: C.JADE_MINT, margin: 0,
    });
    s.addText([
      { text: "1. Hàm mục tiêu: ", options: { bold: true, color: C.WHITE } },
      { text: "max U(w) = wᵀμ(t) − ½ λ·wᵀΣ(t)w\n", options: { fontFace: FONT_MONO, color: C.JADE_MINT } },
      { text: "2. Kỳ vọng động: ", options: { bold: true, color: C.WHITE } },
      { text: "μ_i(t) = μ_hist × (1 + Signal_i × P_conf)\n", options: { fontFace: FONT_MONO, color: "FDE68A" } },
      { text: "3. Biên an toàn: ", options: { bold: true, color: C.WHITE } },
      { text: "|w_i − w_i,SAA| ≤ 15%, ∑w_i = 1, w_i ≥ 0\n", options: { fontFace: FONT_MONO, color: "BAE6FD" } },
      { text: "4. Lô chẵn HOSE: ", options: { bold: true, color: C.WHITE } },
      { text: "Q_stock = ⌊(V × w_s / P) / 100⌋ × 100", options: { fontFace: FONT_MONO, color: C.WHITE } },
    ], {
      x: 0.70, y: 3.42, w: 4.40, h: 1.56,
      fontFace: FONT_BODY, fontSize: 9.2, lineSpacingMultiple: 1.45, margin: 0,
    });

    // Bottom Right: Why Safety Band +-15% + Cash Sweep
    addCard(s, 5.45, 2.90, 4.05, 2.22, C.CARD_BG, C.BORDER);
    s.addText("Ý nghĩa Thực tiễn & Bảo vệ Nhà đầu tư", {
      x: 5.65, y: 3.02, w: 3.65, h: 0.28,
      fontFace: FONT_HEAD, fontSize: 12.8, bold: true, color: C.NAVY, margin: 0,
    });
    addBulletList(s, [
      { bold: "Không giao 100% quyền cho AI:", rest: "Biên an toàn ±15% đảm bảo ngay cả khi ML dự báo sai pha, danh mục vẫn nằm trong ngưỡng chịu đựng tâm lý của người dùng." },
      { bold: "Xử lý tiền lẻ (Odd-lot Sweep):", rest: "Phần vốn dư sau khi làm tròn lô 100 CP HOSE và chỉ vàng tự động cộng dồn về Tiết kiệm/Tiền mặt sinh lãi." },
      { bold: "Kiểm chứng lịch sử 2020–2026:", rest: "Giảm sâu nhất (Max Drawdown) chỉ 19,54% so với 42,29% khi giữ nguyên ETF E1VFVN30." },
    ], 5.65, 3.38, 3.68, 1.66, { fontSize: 10.2, paraSpaceAfter: 5 });

    s.addNotes("Slide 6 kết nối trực tiếp phần Học máy vào phần Hệ thống: Mô hình ML không tự ý đánh tất tay (all-in) mà đóng vai trò Ra-đa chiến thuật TAA điều chỉnh vector lợi suất kỳ vọng mu(t) của bài toán Markowitz trong hành lang an toàn ±15% quanh mỏ neo SAA của từng cá nhân.");
  }

  // =========================================================================
  // SLIDE 7: ZERO-TRUST AI FINANCIAL COPILOT & IN-DB HYBRID SEARCH (RRF)
  // =========================================================================
  {
    const s = pres.addSlide();
    setupLightSlide(
      s,
      "Phần I • Trợ lý AI An toàn (5/7)",
      C.PURPLE_LIGHT,
      C.PURPLE,
      "Zero-Trust Financial Copilot & Tra Cứu Lai RRF Thuần PostgreSQL",
      7,
      "Cơ sở khoa học: Reciprocal Rank Fusion — Cormack, Clarke & Buettcher (SIGIR 2009)  •  HNSW Vector Graph (Malkov & Yashunin, IEEE TPAMI 2020)"
    );

    // Left Column: In-Database Hybrid Search RRF Architecture
    addCard(s, 0.5, 1.18, 4.65, 3.92, C.CARD_BG, C.BORDER);
    addIconBadge(s, icons.sparklesPurple, 0.68, 1.34, 0.42, C.PURPLE_LIGHT);
    s.addText("In-Database Hybrid Search (SQL RRF CTE)", {
      x: 1.18, y: 1.36, w: 3.8, h: 0.36,
      fontFace: FONT_HEAD, fontSize: 13.5, bold: true, color: C.NAVY, valign: "middle", margin: 0,
    });

    // Two mini search branches
    addCard(s, 0.68, 1.84, 2.06, 0.92, C.PURPLE_LIGHT, "DDD6FE", false);
    s.addText("Semantic Search\npgvector (HNSW)", {
      x: 0.78, y: 1.92, w: 1.86, h: 0.38,
      fontFace: FONT_HEAD, fontSize: 10.8, bold: true, color: C.PURPLE, align: "center", margin: 0,
    });
    s.addText("Bắt ngữ nghĩa khái niệm tài chính tương đồng", {
      x: 0.78, y: 2.34, w: 1.86, h: 0.34,
      fontFace: FONT_BODY, fontSize: 9.3, color: C.TEXT, align: "center", margin: 0,
    });

    addCard(s, 2.90, 1.84, 2.06, 0.92, C.SKY_LIGHT, "BAE6FD", false);
    s.addText("Lexical Search\ntsvector (GIN Index)", {
      x: 3.00, y: 1.92, w: 1.86, h: 0.38,
      fontFace: FONT_HEAD, fontSize: 10.8, bold: true, color: C.SKY, align: "center", margin: 0,
    });
    s.addText("Khớp chính xác mã CP (FPT, VCB), thuật ngữ, con số", {
      x: 3.00, y: 2.34, w: 1.86, h: 0.34,
      fontFace: FONT_BODY, fontSize: 9.3, color: C.TEXT, align: "center", margin: 0,
    });

    // RRF Formula Box
    addCard(s, 0.68, 2.90, 4.28, 0.60, C.NAVY, C.NAVY_LINE, false);
    s.addText("RRF(d) = 1 / (k + rank_vec(d)) + 1 / (k + rank_fts(d))   (k = 60)", {
      x: 0.68, y: 2.90, w: 4.28, h: 0.60,
      fontFace: FONT_MONO, fontSize: 10.2, bold: true, color: C.JADE_MINT,
      align: "center", valign: "middle", margin: 0,
    });

    addBulletList(s, [
      { bold: "Không cần chuẩn hóa thang đo:", rest: "Hợp nhất Cosine Distance và BM25/ts_rank ngay trong 1 câu truy vấn CTE của PostgreSQL 16." },
      { bold: "Độ trễ cực thấp & đồng bộ ACID:", rest: "Không phải vận hành thêm Pinecone/Milvus hay đồng bộ dữ liệu ngoài." },
    ], 0.68, 3.64, 4.28, 1.35, { fontSize: 10.4, paraSpaceAfter: 5 });

    // Right Column: 3 Zero-Trust Guardrails
    addCard(s, 5.35, 1.18, 4.15, 3.92, C.CARD_BG, C.BORDER);
    addIconBadge(s, icons.shieldJade, 5.53, 1.34, 0.42, C.JADE_LIGHT);
    s.addText("3 Nguyên Tắc Bảo Mật Zero-Trust LLM", {
      x: 6.03, y: 1.36, w: 3.3, h: 0.36,
      fontFace: FONT_HEAD, fontSize: 13.5, bold: true, color: C.NAVY, valign: "middle", margin: 0,
    });

    const rules = [
      {
        t: "1. LLM Không Tự Làm Toán (Deterministic Math)",
        d: "Mọi số dư NAV, tỷ trọng Markowitz, lô chẵn 100 CP và điểm dự báo ONNX đều do Java tính chính xác rồi cấp qua Read-Only Tool Calling.",
        bg: C.JADE_LIGHT,
      },
      {
        t: "2. Chống Prompt Injection & Cô lập Ngữ cảnh",
        d: "User ID trích xuất trực tiếp từ JWT SecurityContext ở tầng Java; LLM không thể truy vấn chéo danh mục của tài khoản khác.",
        bg: C.SKY_LIGHT,
      },
      {
        t: "3. Human-in-the-Loop Bắt Buộc",
        d: "Copilot chỉ giải thích lý do tái cơ cấu và dẫn nguồn; người dùng tự quyết định giao dịch thực tế và xác nhận trước khi ghi Sổ cái.",
        bg: C.AMBER_LIGHT,
      },
    ];
    rules.forEach((r, idx) => {
      const ry = 1.86 + idx * 1.04;
      addCard(s, 5.53, ry, 3.78, 0.92, r.bg, C.BORDER, false);
      s.addText(r.t, {
        x: 5.67, y: ry + 0.08, w: 3.52, h: 0.24,
        fontFace: FONT_HEAD, fontSize: 10.8, bold: true, color: C.NAVY, margin: 0,
      });
      s.addText(r.d, {
        x: 5.67, y: ry + 0.34, w: 3.52, h: 0.52,
        fontFace: FONT_BODY, fontSize: 9.7, color: C.TEXT, margin: 0,
      });
    });

    s.addNotes("Slide 7 thể hiện chiều sâu Khoa học máy tính ở mảng RAG & Bảo mật AI: Sử dụng thuật toán Reciprocal Rank Fusion (Cormack et al., SIGIR 2009) chạy thuần bằng SQL CTE kết hợp chỉ mục HNSW của pgvector và GIN Full-Text Search, đồng thời khóa chặt quyền của LLM theo mô hình Zero-Trust.");
  }

  // =========================================================================
  // SLIDE 8: GIAO DIỆN SẢN PHẨM THỰC TẾ (PRODUCT DEMO SHOWCASE)
  // =========================================================================
  {
    const s = pres.addSlide();
    setupLightSlide(
      s,
      "Phần I • Sản phẩm Thực tế (6/7)",
      C.JADE_LIGHT,
      C.JADE_DARK,
      "Giao Diện Sản Phẩm Web VNxCapital (Clean Fintech Light Mode)",
      8,
      "Minh chứng kiểm thử giao diện: docs/ui/comparison-redesign-evidence/  •  docs/ui/market-redesign-evidence/ (Responsive Desktop & Mobile)"
    );

    // Left Browser Frame: Investment Comparison (1600x1145 -> ratio 1.397)
    addCard(s, 0.5, 1.16, 4.78, 3.96, C.CARD_BG, C.BORDER);
    s.addText("Đối sánh Hiệu suất: Tiết kiệm vs. ETF vs. Markowitz", {
      x: 0.68, y: 1.25, w: 4.42, h: 0.26,
      fontFace: FONT_HEAD, fontSize: 11.8, bold: true, color: C.NAVY, margin: 0,
    });
    // Exact ratio 1.397: w = 4.44 -> h = 3.18
    s.addImage({
      path: path.join(ROOT, "docs/ui/comparison-redesign-evidence/desktop.png"),
      x: 0.67, y: 1.56, w: 4.44, h: 3.18,
    });
    s.addText("Vốn 100tr (2020–2026): Markowitz đạt 228,7tr (+86,7tr hơn NH), giảm sâu nhất chỉ 19,54% so với 42,29% của ETF.", {
      x: 0.67, y: 4.78, w: 4.44, h: 0.30,
      fontFace: FONT_BODY, fontSize: 9.2, color: C.MUTED, margin: 0,
    });

    // Right Browser Frame: Market Research VN-Index & VN100 (1440x1372 -> ratio 1.050)
    addCard(s, 5.48, 1.16, 4.02, 3.96, C.CARD_BG, C.BORDER);
    s.addText("Không gian Nghiên cứu Thị trường & Tín hiệu", {
      x: 5.66, y: 1.25, w: 3.68, h: 0.26,
      fontFace: FONT_HEAD, fontSize: 11.8, bold: true, color: C.NAVY, margin: 0,
    });
    // Exact ratio 1.050: h = 3.16 -> w = 3.32 (centered in 4.02 card)
    s.addImage({
      path: path.join(ROOT, "docs/ui/market-redesign-evidence/desktop-light.png"),
      x: 5.83, y: 1.56, w: 3.32, h: 3.16,
    });
    s.addText("Theo dõi VN-Index, 100 mã cổ phiếu, Vàng, MA20/50/200, RSI(14) & trạng thái dự báo T+20 minh bạch ngày dữ liệu.", {
      x: 5.64, y: 4.78, w: 3.70, h: 0.30,
      fontFace: FONT_BODY, fontSize: 9.2, color: C.MUTED, margin: 0,
    });

    s.addNotes("Slide 8 trưng bày sản phẩm thực tế (chiếm 30% trọng số chấm điểm Demo trong đề cương CT250H). Giao diện sử dụng ngôn ngữ thiết kế Jade Light Mode chuẩn ngân hàng số, hiển thị minh bạch đường cong tài sản thực thu sau phí/lãi rút sớm và trạng thái dự báo VN-Index.");
  }

  // =========================================================================
  // SLIDE 9: QUẢN LÝ DỰ ÁN, BẢO MẬT ĐA TẦNG & KIỂM THỬ CHẤT LƯỢNG (SQA)
  // =========================================================================
  {
    const s = pres.addSlide();
    setupLightSlide(
      s,
      "Phần I • Quản lý & Kiểm thử (7/7)",
      C.SKY_LIGHT,
      C.SKY,
      "Quản Lý Dự Án, Đảm Bảo Chất Lượng (SQA) & Bảo Mật Vận Hành",
      9,
      "Đáp ứng chuẩn đầu ra CT250H (CO3–CO6): Kế hoạch kiểm thử, Quản lý cấu hình, Kiểm toán bảo mật & Phối hợp nhóm 3 thành viên"
    );

    // 3 Equal Columns covering Teamwork, Automated QA/Parity, Security/DevOps
    const cols = [
      {
        icon: icons.layersJade,
        bg: C.JADE_LIGHT,
        title: "Phối hợp Nhóm & Cấu hình",
        items: [
          { bold: "Mô hình 3 thành viên:", rest: "Mỗi thành viên tự xây dựng pipeline từ CSV → Feature → 14 thuật toán (D0 / D1 / D2) và phụ trách module Web/Backend." },
          { bold: "Quản lý cấu hình chặt:", rest: "Git + GitNexus phân tích phạm vi ảnh hưởng (blast radius) trước khi sửa mã; đóng băng checksum 100+ artifact." },
          { bold: "Truy vết toàn trình:", rest: "Ma trận ánh xạ 13 FR & 9 NFR tới từng class Java, script Python và ca kiểm thử." },
        ],
      },
      {
        icon: icons.checkJade,
        bg: C.SKY_LIGHT,
        title: "Kiểm thử & Đối chiếu Parity",
        items: [
          { bold: "1.560 / 1.560 nhãn khớp:", rest: "Bundle native tái lập chính xác 100% dự đoán nghiên cứu; ONNX khớp parity 1.537 phiên và bộ fixture biên." },
          { bold: "Kiểm thử đa tầng:", rest: "JUnit 5 (Backend/DB role/Sổ cái), Python unittest (Causal feature, Purged boundary, EMA continuity)." },
          { bold: "Chống trạng thái bẩn:", rest: "Cơ chế phát hiện xung đột phiên (PREDICTION_CONFLICT), không cập nhật EMA 2 lần cho cùng 1 ngày." },
        ],
      },
      {
        icon: icons.shieldJade,
        bg: C.AMBER_LIGHT,
        title: "Bảo mật & Vận hành VM",
        items: [
          { bold: "Phân tách quyền DB:", rest: "Tài khoản migration tách biệt tài khoản runtime ứng dụng; kiểm tra chống SQL Injection toàn diện." },
          { bold: "Rate-Limit 2 lớp:", rest: "Giới hạn tần suất tại Cloudflare Edge + Nginx/Backend, ẩn IP máy chủ gốc Google VM." },
          { bold: "Sao lưu có kiểm chứng:", rest: "Công cụ equifolio_ops.py tự động backup, dựng container tạm thử restore và giám sát sức khỏe dịch vụ." },
        ],
      },
    ];

    cols.forEach((c, idx) => {
      const cx = 0.5 + idx * 3.08;
      addCard(s, cx, 1.18, 2.84, 3.92, C.CARD_BG, C.BORDER);
      addIconBadge(s, c.icon, cx + 0.16, 1.34, 0.42, c.bg);
      s.addText(c.title, {
        x: cx + 0.66, y: 1.36, w: 2.04, h: 0.38,
        fontFace: FONT_HEAD, fontSize: 12.2, bold: true, color: C.NAVY, valign: "middle", margin: 0,
      });
      addBulletList(s, c.items, cx + 0.16, 1.90, 2.52, 3.05, { fontSize: 10.2, paraSpaceAfter: 6 });
    });

    s.addNotes("Slide 9 khép lại Phần I (50% Kỹ thuật phần mềm) bằng bằng chứng Quản lý dự án, Kiểm thử và Vận hành an toàn theo đúng mẫu Kế hoạch phát triển & Kiểm thử của Bộ môn CNPM. Điểm nhấn là kiểm thử Parity khớp 1.560/1.560 phiên giữa nghiên cứu Python và hệ thống phục vụ.");
  }

  // =========================================================================
  // SLIDE 10: PHẦN II - THIẾT LẬP BÀI TOÁN DỰ BÁO CHUỖI THỜI GIAN NHÂN QUẢ
  // =========================================================================
  {
    const s = pres.addSlide();
    setupLightSlide(
      s,
      "Phần II • Nghiên cứu Học máy (1/7)",
      C.JADE_LIGHT,
      C.JADE_DARK,
      "Định Nghĩa Nhãn Biến Động Động & Giao Thức Purged Walk-Forward",
      10,
      "Cơ sở phương pháp luận: Marcos López de Prado (Advances in Financial Machine Learning, Ch. 3 & Ch. 7, Wiley 2018)"
    );

    // Left Card: Dynamic Volatility Labeling
    addCard(s, 0.5, 1.18, 4.38, 3.92, C.CARD_BG, C.BORDER);
    addIconBadge(s, icons.targetAmber, 0.68, 1.34, 0.42, C.AMBER_LIGHT);
    s.addText("1. Nhãn 3 Lớp Theo Biến Động Thực Tế (T+20)", {
      x: 1.18, y: 1.36, w: 3.55, h: 0.36,
      fontFace: FONT_HEAD, fontSize: 13, bold: true, color: C.NAVY, valign: "middle", margin: 0,
    });

    addCard(s, 0.68, 1.84, 4.02, 0.92, C.NAVY, C.NAVY_LINE, false);
    s.addText([
      { text: "R_t = ln(P_{t+20} / P_t)  ;   σ_t = std_{20}(r) × √20\n", options: { fontFace: FONT_MONO, bold: true, color: C.JADE_MINT } },
      { text: "Giảm (< −σ_t)   |   Đi ngang ([−σ_t, +σ_t])   |   Tăng (> +σ_t)", options: { fontFace: FONT_BODY, color: C.WHITE } },
    ], {
      x: 0.78, y: 1.88, w: 3.82, h: 0.84,
      fontSize: 10.2, align: "center", valign: "middle", lineSpacingMultiple: 1.35, margin: 0,
    });

    addBulletList(s, [
      { bold: "Khắc phục nhược điểm ngưỡng tĩnh ±5%:", rest: "Năm lặng sóng ±5% rất hiếm xảy ra, nhưng năm biến động mạnh (2022) chỉ 2–3 phiên đã vượt 5%. Chuẩn hóa theo σ_t giúp nhãn thích ứng đúng chế độ thị trường." },
      { bold: "Tính nhân quả tuyệt đối:", rest: "σ_t chỉ tính từ 20 phiên quá khứ đã đóng cửa tại ngày t; dữ liệu tương lai P_{t+20} chỉ dùng gắn nhãn huấn luyện." },
      { bold: "Thước đo chính — Macro-F1:", rest: "Cân bằng trọng số ngang nhau cho cả 3 lớp (Bear / Sideway / Bull), chống ảo giác Accuracy cao do lớp Đi ngang chiếm đa số." },
    ], 0.68, 2.90, 4.02, 2.08, { fontSize: 10.2, paraSpaceAfter: 5 });

    // Right Card: Purged Expanding Walk-Forward Diagram & Fold Stats
    addCard(s, 5.12, 1.18, 4.38, 3.92, C.CARD_BG, C.BORDER);
    addIconBadge(s, icons.layersJade, 5.30, 1.34, 0.42, C.JADE_LIGHT);
    s.addText("2. Kiểm Định Purged Walk-Forward (Zero Leakage)", {
      x: 5.80, y: 1.36, w: 3.55, h: 0.36,
      fontFace: FONT_HEAD, fontSize: 13, bold: true, color: C.NAVY, valign: "middle", margin: 0,
    });

    // Visual Timeline Bar (Train | Purge 20 sessions | Test)
    addCard(s, 5.30, 1.86, 2.05, 0.46, C.JADE, C.JADE_DARK, false);
    s.addText("Mature Train (2006 → t)", {
      x: 5.30, y: 1.86, w: 2.05, h: 0.46, fontFace: FONT_BODY, fontSize: 9.5, bold: true, color: C.WHITE, align: "center", valign: "middle", margin: 0,
    });
    addCard(s, 7.40, 1.86, 0.85, 0.46, C.ROSE, C.ROSE, false);
    s.addText("Purge 20p", {
      x: 7.40, y: 1.86, w: 0.85, h: 0.46, fontFace: FONT_BODY, fontSize: 9.0, bold: true, color: C.WHITE, align: "center", valign: "middle", margin: 0,
    });
    addCard(s, 8.30, 1.86, 1.02, 0.46, C.SKY, C.SKY, false);
    s.addText("Outer Test", {
      x: 8.30, y: 1.86, w: 1.02, h: 0.46, fontFace: FONT_BODY, fontSize: 9.5, bold: true, color: C.WHITE, align: "center", valign: "middle", margin: 0,
    });

    s.addText("Điều kiện bắt buộc:  label_end_date < t_test_start  (cắt bỏ mọi mẫu huấn luyện có cửa sổ 20 phiên tràn sang tập kiểm định).", {
      x: 5.30, y: 2.40, w: 4.02, h: 0.40,
      fontFace: FONT_BODY, fontSize: 9.8, italic: true, color: C.MUTED, margin: 0,
    });

    // 5-Fold Expanding Cohort Table
    const wfRows = [
      [
        { text: "Fold Kiểm định", options: { bold: true, color: C.WHITE, fill: { color: C.NAVY }, align: "center" } },
        { text: "Giai đoạn Train", options: { bold: true, color: C.WHITE, fill: { color: C.NAVY }, align: "center" } },
        { text: "Mẫu Train (Sau Purge)", options: { bold: true, color: C.WHITE, fill: { color: C.NAVY }, align: "right" } },
      ],
      [{ text: "Fold 2022", options: { align: "center", bold: true } }, { text: "04/2006 – 12/2021", options: { align: "center" } }, { text: "3.909 phiên", options: { align: "right" } }],
      [{ text: "Fold 2023", options: { align: "center", bold: true } }, { text: "04/2006 – 12/2022", options: { align: "center" } }, { text: "4.158 phiên", options: { align: "right" } }],
      [{ text: "Fold 2024", options: { align: "center", bold: true } }, { text: "04/2006 – 12/2023", options: { align: "center" } }, { text: "4.407 phiên", options: { align: "right" } }],
      [{ text: "Fold 2025", options: { align: "center", bold: true } }, { text: "04/2006 – 12/2024", options: { align: "center" } }, { text: "4.657 phiên", options: { align: "right" } }],
      [{ text: "Fold 2026 (đến T9)", options: { align: "center", bold: true } }, { text: "04/2006 – 12/2025", options: { align: "center" } }, { text: "4.906 phiên", options: { align: "right" } }],
    ];
    s.addTable(wfRows, {
      x: 5.30, y: 2.88, w: 4.02,
      colW: [1.32, 1.45, 1.25],
      rowH: 0.33,
      fontFace: FONT_BODY, fontSize: 9.6, color: C.TEXT,
      border: { pt: 0.5, color: C.BORDER },
      valign: "middle",
    });

    s.addNotes("Bước sang Phần II (50% Nghiên cứu khoa học Học máy), Slide 10 trình bày nền tảng phương pháp luận theo sách kinh điển Advances in Financial Machine Learning của Marcos López de Prado (2018): gắn nhãn theo độ biến động động ±1 sigma nhân căn 20 và cơ chế Purging cắt sạch mọi nhãn chồng lấn qua ranh giới kiểm định trên 5.187 phiên VN-Index từ 2006–2026.");
  }

  // =========================================================================
  // SLIDE 11: THỰC NGHIỆM D0->D6, ĐỐI CHỨNG BÀI BÁO IJSR & CURSE OF DIMENSIONALITY
  // =========================================================================
  {
    const s = pres.addSlide();
    setupLightSlide(
      s,
      "Phần II • Thực nghiệm Đơn lẻ (2/7)",
      C.JADE_LIGHT,
      C.JADE_DARK,
      "Khảo Sát D0 → D6 (257 Biến) & Kiểm Chứng Giới Hạn Mô Hình Đơn Lẻ",
      11,
      "Đối chứng thực nghiệm với: Rajkhowa & Rawat (IJSR, 2026 — DOI: 10.21275/SR26108235429)  •  Gao (PGMEE, 2025)  •  Tran et al. (Nature HSSC, 2024)"
    );

    // Left: Native PowerPoint Line Chart showing Curse of Dimensionality D0 -> D6
    addCard(s, 0.5, 1.16, 5.25, 3.96, C.CARD_BG, C.BORDER);
    s.addChart(
      pres.ChartType.line,
      [
        { name: "XGBoost (depth=3)", labels: ["D0 (32)", "D1 (52)", "D2 (72)", "D3 (152)", "D4 (243)", "D5 (233)", "D6 (257)"], values: [35.59, 39.08, 37.65, 40.82, 46.50, 46.04, 46.93] },
        { name: "LightGBM", labels: ["D0 (32)", "D1 (52)", "D2 (72)", "D3 (152)", "D4 (243)", "D5 (233)", "D6 (257)"], values: [35.17, 37.66, 41.53, 43.89, 41.25, 43.75, 43.15] },
        { name: "Random Forest", labels: ["D0 (32)", "D1 (52)", "D2 (72)", "D3 (152)", "D4 (243)", "D5 (233)", "D6 (257)"], values: [37.91, 38.85, 35.88, 39.36, 36.92, 36.20, 35.27] },
        { name: "Logistic Reg.", labels: ["D0 (32)", "D1 (52)", "D2 (72)", "D3 (152)", "D4 (243)", "D5 (233)", "D6 (257)"], values: [36.10, 33.99, 33.15, 29.28, 31.42, 31.20, 29.62] },
      ],
      {
        x: 0.62, y: 1.24, w: 5.00, h: 3.76,
        showTitle: true,
        title: "Mean 5Y Macro-F1 (%) của Mô hình Đơn lẻ từ D0 đến D6",
        titleFontFace: FONT_HEAD,
        titleFontSize: 11.5,
        titleColor: C.NAVY,
        chartColors: [C.JADE, C.SKY, C.AMBER, C.ROSE],
        lineSize: 2.5,
        lineDataSymbol: "circle",
        lineDataSymbolSize: 6,
        showLegend: true,
        legendPos: "b",
        legendFontFace: FONT_BODY,
        legendFontSize: 8.8,
        catAxisLabelFontFace: FONT_BODY,
        catAxisLabelFontSize: 8.5,
        catAxisLabelColor: C.MUTED,
        valAxisLabelFontFace: FONT_BODY,
        valAxisLabelFontSize: 8.5,
        valAxisLabelColor: C.MUTED,
        valAxisMinVal: 25,
        valAxisMaxVal: 50,
        catGridLine: { style: "none" },
        valGridLine: { color: C.BORDER, size: 0.5 },
        showValue: false,
      }
    );

    // Right Column: 3 Empirical Findings + International Paper Replication
    addCard(s, 5.95, 1.16, 3.55, 1.94, C.CARD_BG, C.BORDER);
    addIconBadge(s, icons.alertAmber, 6.12, 1.28, 0.36, C.AMBER_LIGHT);
    s.addText("3 Bằng Chứng Quá Khớp (Overfitting)", {
      x: 6.56, y: 1.28, w: 2.80, h: 0.34,
      fontFace: FONT_HEAD, fontSize: 11.4, bold: true, color: C.NAVY, valign: "middle", margin: 0,
    });
    addBulletList(s, [
      { bold: "Suy thoái theo chiều:", rest: "Ở D4–D6 (514 chiều), Logistic tụt 36,1% → 29,6%; Random Forest tụt 39,4% → 35,3%." },
      { bold: "MLP dừng ở Epoch 1:", rest: "Trên D6_ultra, mạng MLP học thuộc nhiễu ngay từ Epoch 2 suốt các fold 2022–2024." },
      { bold: "Trần đơn lẻ ~46,9%:", rest: "Tốt nhất là LightGBM D2 (46,13%) & XGBoost D6 (46,93%), nhưng năm 2024 tụt còn 33–37%." },
    ], 6.12, 1.70, 3.24, 1.34, { fontSize: 9.3, paraSpaceAfter: 3.5 });

    // Bottom Right Card: Critical Replication of IJSR 2026 LSTM/GRU Paper
    addCard(s, 5.95, 3.22, 3.55, 1.90, C.ROSE_LIGHT, "FECACA", false);
    addIconBadge(s, icons.bookAmber, 6.12, 3.34, 0.36, C.WHITE);
    s.addText("Đối Chứng Bài Báo LSTM/GRU (IJSR 2026)", {
      x: 6.56, y: 3.34, w: 2.80, h: 0.34,
      fontFace: FONT_HEAD, fontSize: 11.2, bold: true, color: C.ROSE, valign: "middle", margin: 0,
    });
    addBulletList(s, [
      { bold: "Thực nghiệm 58.015 mẫu HOSE:", rest: "Tensor [20×13] theo kiến trúc Rajkhowa & Rawat (2026) & Gao (2025).", boldColor: C.ROSE },
      { bold: "Sập về lớp Đi ngang:", rest: "MSE kéo dự báo về 0 → xếp 20.842/20.842 mẫu vào Đi ngang (Macro-F1 = 26,95%).", boldColor: C.ROSE },
      { bold: "Bootstrap CI95% âm:", rest: "Kém hơn cả đối chứng giữ giá → bác bỏ áp dụng LSTM thuần lên dữ liệu Việt Nam.", boldColor: C.ROSE },
    ], 6.12, 3.74, 3.24, 1.30, { fontSize: 9.1, paraSpaceAfter: 3 });

    s.addNotes("Slide 11 là điểm cực kỳ ăn điểm về tính khoa học với Thầy Thanh: (1) Nhóm không tin mù quáng vào con số 96% trong bài báo IJSR 2026 mà tự tải bài báo về, dựng đúng pipeline không rò rỉ trên 58.015 mẫu Việt Nam và chứng minh bằng Bootstrap CI95% rằng LSTM/GRU thuần bị sập về lớp trung tính; (2) Khảo sát 14 mô hình từ D0->D6 chứng minh giới hạn quá khớp ~46.9% của mô hình đơn lẻ.");
  }

  // =========================================================================
  // SLIDE 12: KIẾN TRÚC ULTRA-ENSEMBLE V3 (9 LUỒNG ĐA TẦNG & TRỌNG SỐ 26 PHẦN)
  // =========================================================================
  {
    const s = pres.addSlide();
    setupLightSlide(
      s,
      "Phần II • Mô hình Tổ hợp (3/7)",
      C.JADE_LIGHT,
      C.JADE_DARK,
      "Kiến Trúc Đa Góc Nhìn Ultra-Ensemble v3 & Thang Trọng Số 26 Phần",
      12,
      "Cơ sở bài báo quốc tế: Caruana et al. (ICML 2004)  •  Aiolfi & Timmermann (J. Econometrics, 2006)  •  Tin Kam Ho (IEEE TPAMI, 1998)"
    );

    // Left: Native Horizontal Bar Chart of 9 Streams (26 parts normalized to 100%)
    addCard(s, 0.5, 1.16, 5.35, 3.96, C.CARD_BG, C.BORDER);
    s.addChart(
      pres.ChartType.bar,
      [
        {
          name: "Trọng số (%)",
          labels: [
            "Analog KNN Macro (0.5p)",
            "LGBM Z-Reg D6 (0.5p)",
            "Team LGBM D1 (2p)",
            "LGBM Shock D3 (2p)",
            "XGBoost Depth-3 D4 (3p)",
            "LGBM Recency D2 (3p)",
            "LGBM Omnibus D4 (4p)",
            "LGBM Curated D5 (5p)",
            "Team LGBM D2 3-Seed (6p)",
          ],
          values: [1.96, 2.01, 7.72, 7.72, 11.16, 11.58, 15.45, 19.23, 23.17],
        },
      ],
      {
        x: 0.60, y: 1.24, w: 5.12, h: 3.76,
        barDir: "bar",
        showTitle: true,
        title: "Phân bổ 9 Luồng Đại diện từ 101 Ứng viên (Tổng = 26 Phần)",
        titleFontFace: FONT_HEAD,
        titleFontSize: 11.2,
        titleColor: C.NAVY,
        chartColors: [C.JADE],
        showLegend: false,
        showValue: true,
        dataLabelPosition: "outEnd",
        dataLabelFormatCode: '0.0"%"',
        dataLabelFontSize: 8.5,
        dataLabelColor: C.NAVY,
        catAxisLabelFontFace: FONT_BODY,
        catAxisLabelFontSize: 8.5,
        catAxisLabelColor: C.TEXT,
        valAxisLabelFontFace: FONT_BODY,
        valAxisLabelFontSize: 8.5,
        valAxisLabelColor: C.MUTED,
        valAxisMinVal: 0,
        valAxisMaxVal: 27,
        catGridLine: { style: "none" },
        valGridLine: { color: C.BORDER, size: 0.5 },
      }
    );

    // Right: Theoretical Justification Cards
    addCard(s, 6.05, 1.16, 3.45, 1.88, C.JADE_LIGHT, "A7F3D0", false);
    addIconBadge(s, icons.layersJade, 6.22, 1.30, 0.38, C.WHITE);
    s.addText("Đa không gian con (Multi-View D1→D6)", {
      x: 6.68, y: 1.32, w: 2.68, h: 0.32,
      fontFace: FONT_HEAD, fontSize: 11.5, bold: true, color: C.JADE_DARK, valign: "middle", margin: 0,
    });
    s.addText("Theo lý thuyết Random Subspace (Ho, TPAMI 1998) & Ensemble Diversity (Dietterich, 2000): tách riêng mô hình trên từng tầng kinh tế (D1 chỉ số, D2 độ rộng 119 CP, D3 cú sốc ngành, D4/D5 vĩ mô quốc tế, D6 động học) giúp triệt tiêu tương quan sai số giữa các năm.", {
      x: 6.22, y: 1.72, w: 3.12, h: 1.24,
      fontFace: FONT_BODY, fontSize: 9.7, color: C.TEXT, margin: 0,
    });

    addCard(s, 6.05, 3.18, 3.45, 1.94, C.CARD_BG, C.BORDER);
    addIconBadge(s, icons.bookJade, 6.22, 3.32, 0.38, C.SKY_LIGHT);
    s.addText("Giải mã Nghịch lý Tổ hợp (26 Phần)", {
      x: 6.68, y: 3.34, w: 2.68, h: 0.32,
      fontFace: FONT_HEAD, fontSize: 11.5, bold: true, color: C.NAVY, valign: "middle", margin: 0,
    });
    s.addText("Tối ưu trọng số liên tục w_i bằng hồi quy trên chuỗi tài chính nhiễu dễ mắc Forecast Combination Puzzle (quá khớp ngoài mẫu). Áp dụng Ensemble Selection có hoàn lại (Caruana 2004) & xếp tầng hiệu năng (Aiolfi & Timmermann 2006): gán phiếu rời rạc 6:5:4:3:3:2:2:0,5:0,5 (= 26 phần) kèm 2 nhánh điều chuẩn Hồi quy Z-score & KNN 110 phiên tương đồng.", {
      x: 6.22, y: 3.72, w: 3.12, h: 1.32,
      fontFace: FONT_BODY, fontSize: 9.4, color: C.TEXT, margin: 0,
    });

    s.addNotes("Nếu Thầy hỏi tại sao trọng số lại là 23,17%, 19,23%, 15,45%...: đó là kết quả chia đúng thang bậc thang 26 phần (6/26, 5/26, 4/26, 3/26, 2/26, 0.5/26) theo đúng thứ hạng từ 101 luồng ứng viên, dựa trên bài báo kinh điển của Caruana (ICML 2004) và Aiolfi & Timmermann (Journal of Econometrics 2006). Song song đó, nhánh triển khai shock_shrink 100 model (2 LGBM + 90 Quantile + 8 RF) đạt 51,37% trên 1.560 phiên (4 fold).");
  }

  // =========================================================================
  // SLIDE 13: ABLATION STUDY (46,13% -> 50,75% -> 56,15% -> 60,33% -> 60,85%)
  // =========================================================================
  {
    const s = pres.addSlide();
    setupLightSlide(
      s,
      "Phần II • Đóng góp Từng Tầng (4/7)",
      C.JADE_LIGHT,
      C.JADE_DARK,
      "Phân Tích Cắt Giảm Thành Phần (Ablation Study) Qua 4 Bước Tiến Hóa",
      13,
      "Cơ sở lý thuyết chu kỳ: James D. Hamilton (Regime Switching — Econometrica, 1989)  •  Báo cáo: vnindex_super_ensemble_20261107"
    );

    // Left: Native Grouped Column Chart of Ablation Progression
    addCard(s, 0.5, 1.16, 5.40, 3.96, C.CARD_BG, C.BORDER);
    s.addChart(
      pres.ChartType.bar,
      [
        {
          name: "Mean 5Y Macro-F1 (%)",
          labels: ["Mốc 0:\nĐơn lẻ D2", "Bước 1:\n9-Stream Raw", "Bước 2:\n+ Causal EMA-12", "Bước 3:\n+ Macro Gate (v3)", "Bước 4:\n+ mRMR K=75"],
          values: [46.13, 50.75, 56.15, 60.33, 60.85],
        },
        {
          name: "Pooled Macro-F1 (%)",
          labels: ["Mốc 0:\nĐơn lẻ D2", "Bước 1:\n9-Stream Raw", "Bước 2:\n+ Causal EMA-12", "Bước 3:\n+ Macro Gate (v3)", "Bước 4:\n+ mRMR K=75"],
          values: [50.77, 55.74, 62.72, 64.68, 64.74],
        },
      ],
      {
        x: 0.60, y: 1.24, w: 5.18, h: 3.76,
        barDir: "col",
        barGrouping: "clustered",
        showTitle: true,
        title: "Đóng góp Tuần tự Từng Cơ chế trên 1.179 Phiên (2022–2026)",
        titleFontFace: FONT_HEAD,
        titleFontSize: 11.2,
        titleColor: C.NAVY,
        chartColors: [C.JADE, C.NAVY],
        showLegend: true,
        legendPos: "b",
        legendFontFace: FONT_BODY,
        legendFontSize: 9,
        showValue: true,
        dataLabelPosition: "outEnd",
        dataLabelFormatCode: "0.0",
        dataLabelFontSize: 8.0,
        dataLabelColor: C.NAVY,
        catAxisLabelFontFace: FONT_BODY,
        catAxisLabelFontSize: 8.5,
        catAxisLabelColor: C.TEXT,
        valAxisLabelFontFace: FONT_BODY,
        valAxisLabelFontSize: 8.5,
        valAxisLabelColor: C.MUTED,
        valAxisMinVal: 35,
        valAxisMaxVal: 70,
        catGridLine: { style: "none" },
        valGridLine: { color: C.BORDER, size: 0.5 },
      }
    );

    // Right: Step-by-step causal explanation cards
    const abSteps = [
      {
        tag: "+4,62%  •  ĐA NGUYÊN LÝ HỌC",
        title: "Bước 1: Trộn 9 Luồng (→ 50,75%)",
        desc: "Hợp nhất GBDT + Hồi quy Z-score + KNN lịch sử phủ D1..D6 giúp giảm phương sai sai số giữa các năm.",
        bg: C.CARD_BG,
      },
      {
        tag: "+5,40%  •  QUÁN TÍNH TRẠNG THÁI (HAMILTON, 1989)",
        title: "Bước 2: Bộ lọc Causal EMA-12 (→ 56,15%)",
        desc: "Hai ngày liên tiếp chung 19/20 phiên tương lai. Lọc 92% EMA quá khứ + 8% Raw khử nhiễu nhảy nhãn.",
        bg: C.SKY_LIGHT,
      },
      {
        tag: "+4,18%  •  ĐIỂM ĐẢO CHIỀU VĨ MÔ",
        title: "Bước 3: Macro-Structural Gate (→ 60,33%)",
        desc: "3 quy luật tại ngày t: Rũ bỏ chạm MA200 sóng tăng; Chỉnh cạn cung RSI<40; Đỉnh căng P/E + US10Y + Tỷ giá.",
        bg: C.JADE_LIGHT,
      },
      {
        tag: "+0,52% & GIẢM 71% CHIỀU  •  CHƯƠNG 4",
        title: "Bước 4: Chắt lọc mRMR K=75 (→ 60,85%)",
        desc: "Khử biến nhiễu trên nhánh D4–D6 bằng mRMR nâng đỉnh Mean F1 lên 60,85% (Worst-Year đạt 55,09%).",
        bg: C.AMBER_LIGHT,
      },
    ];

    abSteps.forEach((st, idx) => {
      const sy = 1.16 + idx * 1.00;
      addCard(s, 6.08, sy, 3.42, 0.92, st.bg, C.BORDER, false);
      s.addText(st.tag, {
        x: 6.22, y: sy + 0.07, w: 3.16, h: 0.16,
        fontFace: FONT_BODY, fontSize: 7.8, bold: true, color: C.JADE_DARK, margin: 0,
      });
      s.addText(st.title, {
        x: 6.22, y: sy + 0.24, w: 3.16, h: 0.22,
        fontFace: FONT_HEAD, fontSize: 10.2, bold: true, color: C.NAVY, margin: 0,
      });
      s.addText(st.desc, {
        x: 6.22, y: sy + 0.47, w: 3.16, h: 0.41,
        fontFace: FONT_BODY, fontSize: 8.8, color: C.TEXT, margin: 0,
      });
    });

    s.addNotes("Slide 13 giải thích minh bạch vì sao Macro-F1 tăng từ 46,13% lên 60,85%: không phải nhờ phép màu của một mô hình hộp đen, mà nhờ 4 bước cải tiến tường minh được bóc tách qua Ablation Study. Cả Causal EMA-12 và Macro Gate đều chỉ dùng dữ liệu đã đóng cửa tới ngày t.");
  }

  // =========================================================================
  // SLIDE 14: LỰA CHỌN ĐẶC TRƯNG CHIỀU CAO (BORUTA + mRMR + NESTED WF)
  // =========================================================================
  {
    const s = pres.addSlide();
    setupLightSlide(
      s,
      "Phần II • Chọn lọc Đặc trưng (5/7)",
      C.JADE_LIGHT,
      C.JADE_DARK,
      "Chắt Lọc 257 Đặc Trưng: Boruta, mRMR & Nested Walk-Forward",
      14,
      "Cơ sở bài báo: Guyon & Elisseeff (JMLR 2003) • Peng et al. mRMR (IEEE TPAMI 2005) • Kursa & Rudnicki Boruta (JSS 2010) • Lundberg & Lee SHAP (NIPS 2017)"
    );

    // Top Wide Experimental Figure from Repo (fig3_macro_f1_vs_k.png: 3080x1071 -> ratio 2.876)
    addCard(s, 0.5, 1.12, 9.0, 2.32, C.WHITE, C.BORDER);
    // Exact ratio 2.876: h = 2.22 -> w = 6.38
    s.addImage({
      path: path.join(ROOT, "docs/bao_cao_nien_luan/assets/fig3_macro_f1_vs_k.png"),
      x: 1.81, y: 1.17, w: 6.38, h: 2.22,
    });

    // Bottom Left: Key Quantitative Improvements Table (compact single-line cells!)
    const fsRows = [
      [
        { text: "Mô hình / Kiến trúc", options: { bold: true, color: C.WHITE, fill: { color: C.NAVY } } },
        { text: "Full 257 biến", options: { bold: true, color: C.WHITE, fill: { color: C.NAVY }, align: "center" } },
        { text: "Sau Rút gọn (K)", options: { bold: true, color: C.WHITE, fill: { color: C.JADE_DARK }, align: "center" } },
        { text: "Tốc độ / Ổn định", options: { bold: true, color: C.WHITE, fill: { color: C.NAVY }, align: "center" } },
      ],
      [
        { text: "LightGBM đơn (MI)", options: { bold: true } },
        { text: "43,15%", options: { align: "center" } },
        { text: "47,81% (K=50, +4,66%)", options: { align: "center", bold: true, color: C.JADE_DARK } },
        { text: "6,1× • Jaccard 0,85", options: { align: "center" } },
      ],
      [
        { text: "XGBoost đơn (MI)", options: { bold: true, fill: { color: C.CARD_BG } } },
        { text: "46,93%", options: { align: "center", fill: { color: C.CARD_BG } } },
        { text: "49,13% (51,60% +EMA)", options: { align: "center", bold: true, color: C.JADE_DARK, fill: { color: C.CARD_BG } } },
        { text: "Pooled 56,54% (K=50)", options: { align: "center", fill: { color: C.CARD_BG } } },
      ],
      [
        { text: "Random Forest (L1)", options: { bold: true } },
        { text: "35,27%", options: { align: "center" } },
        { text: "42,30% (K=20, +7,03%)", options: { align: "center", bold: true, color: C.JADE_DARK } },
        { text: "Bear Recall 1,2→28,4%", options: { align: "center" } },
      ],
      [
        { text: "Ultra-Ensemble v3", options: { bold: true, fill: { color: C.JADE_LIGHT } } },
        { text: "60,33%", options: { align: "center", fill: { color: C.JADE_LIGHT } } },
        { text: "60,85% (K=75 • 64,74%)", options: { align: "center", bold: true, color: C.JADE_DARK, fill: { color: C.JADE_LIGHT } } },
        { text: "Worst-Year 55,09%", options: { align: "center", bold: true, fill: { color: C.JADE_LIGHT } } },
      ],
    ];
    s.addTable(fsRows, {
      x: 0.5, y: 3.56, w: 5.95,
      colW: [1.58, 0.98, 1.84, 1.55],
      rowH: 0.27,
      fontFace: FONT_BODY, fontSize: 8.6, color: C.TEXT,
      border: { pt: 0.5, color: C.BORDER },
      valign: "middle",
    });

    // Bottom Right: Academic Insight Callout
    addCard(s, 6.60, 3.56, 2.90, 1.56, C.JADE_LIGHT, "A7F3D0", false);
    s.addText("Phát hiện Khoa học (840 Fold)", {
      x: 6.74, y: 3.66, w: 2.64, h: 0.24,
      fontFace: FONT_HEAD, fontSize: 10.6, bold: true, color: C.JADE_DARK, margin: 0,
    });
    s.addText("Boruta (FDR α=0,01) lọc nhiễu All-Relevant kết hợp mRMR khử đa cộng tuyến giúp cắt giảm 71–80,5% số chiều. Nhóm Filter (MI/mRMR) ổn định xuyên năm vượt trội (Jaccard 0,85 vs 0,66 của Tree Gain), chống Selection Overfitting trong Nested Walk-Forward.", {
      x: 6.74, y: 3.94, w: 2.64, h: 1.12,
      fontFace: FONT_BODY, fontSize: 8.8, color: C.TEXT, margin: 0,
    });

    s.addNotes("Slide 14 tổng hợp Chương 4 của báo cáo niên luận: thực nghiệm 840 lượt fold đối sánh 7 phương pháp chọn đặc trưng + Boruta + Nested Walk-Forward. Khi cắt bỏ 80,5% đặc trưng nhiễu/đa cộng tuyến về K=50..75, cả 4 họ thuật toán đều tăng mạnh điểm F1 và tốc độ huấn luyện tăng gấp 6 lần.");
  }

  // =========================================================================
  // SLIDE 15: ĐỒ THỊ TÁC ĐỘNG NHÂN QUẢ 3 TẦNG (15.665 BÀI BÁO TÀI CHÍNH)
  // =========================================================================
  {
    const s = pres.addSlide();
    setupLightSlide(
      s,
      "Phần II • Nhân quả Tin tức & XAI (6/7)",
      C.PURPLE_LIGHT,
      C.PURPLE,
      "Đồ Thị Truyền Dẫn 3 Tầng: 15.665 Bài Báo → Đặc Trưng → VN-Index",
      15,
      "Cơ sở kinh tế lượng & XAI: Clive W. J. Granger (Econometrica, 1969)  •  Event Study Δ5Z  •  TreeSHAP Attribution (Lundberg & Lee, 2017)"
    );

    // Left: Actual 3-Layer Causal Graph Image (4047x2517 -> ratio 1.608)
    addCard(s, 0.5, 1.16, 5.65, 3.96, C.WHITE, C.BORDER);
    // Exact ratio 1.608: w = 5.45 -> h = 3.39
    s.addImage({
      path: path.join(ROOT, "docs/bao_cao_nien_luan/assets/fig5_news_feature_impact_graph.png"),
      x: 0.60, y: 1.26, w: 5.45, h: 3.39,
    });
    s.addText("Hình 4.6 (Báo cáo): 41 liên kết truyền dẫn Tin tức → Top đặc trưng cốt lõi có ý nghĩa thống kê (p < 0,05).", {
      x: 0.62, y: 4.74, w: 5.40, h: 0.28,
      fontFace: FONT_BODY, fontSize: 8.8, italic: true, color: C.MUTED, align: "center", margin: 0,
    });

    // Right: Quantitative Channels & Top Ranked Features
    addCard(s, 6.32, 1.16, 3.18, 1.86, C.CARD_BG, C.BORDER);
    addIconBadge(s, icons.networkPurple, 6.48, 1.30, 0.38, C.PURPLE_LIGHT);
    s.addText("Top Đặc Trưng Cốt Lõi (Boruta+SHAP)", {
      x: 6.92, y: 1.32, w: 2.46, h: 0.32,
      fontFace: FONT_HEAD, fontSize: 11.0, bold: true, color: C.NAVY, valign: "middle", margin: 0,
    });
    addBulletList(s, [
      { bold: "#1 Downside HV60 (SHAP 0,120):", rest: "Biến động giảm giá 60p kéo mạnh về Bear (-)." },
      { bold: "#2–#4 VN30 Vol20, HV20 & Log VIX:", rest: "Đo rủi ro nội tại và cú sốc sợ hãi quốc tế." },
      { bold: "#6 US10Y & #7 MA50/MA200:", rest: "Lợi suất trái phiếu Mỹ 10 năm & cấu trúc xu hướng dài." },
      { bold: "#9 Giao dịch thỏa thuận (Put-through):", rest: "Tín hiệu sang tay khối lớn vùng đỉnh/đáy." },
    ], 6.48, 1.72, 2.88, 1.22, { fontSize: 9.2, paraSpaceAfter: 3 });

    addCard(s, 6.32, 3.14, 3.18, 1.98, C.PURPLE_LIGHT, "DDD6FE", false);
    addIconBadge(s, icons.bookPurple, 6.48, 3.28, 0.38, C.WHITE);
    s.addText("3 Kênh Nhân Quả Granger Nổi Bật", {
      x: 6.92, y: 3.30, w: 2.46, h: 0.32,
      fontFace: FONT_HEAD, fontSize: 11.0, bold: true, color: C.PURPLE, valign: "middle", margin: 0,
    });
    addBulletList(s, [
      { bold: "Tin Khối ngoại / Giải chấp / FED:", rest: "Kích hoạt tỷ trọng thỏa thuận tăng +0,22σ → +0,26σ sau 5 phiên, đẩy thị trường sang Bear." },
      { bold: "Tin Tỷ giá NHNN (F=5,73) & FED (F=7,20):", rest: "Nhân quả Granger (p < 0,001) làm suy giảm sắc thái chung 20 phiên." },
      { bold: "Cú sốc VIX/Hàng hóa (F=14,91):", rest: "Tác động trực tiếp độ rộng thanh khoản & biến động ATR14." },
    ], 6.48, 3.68, 2.88, 1.36, { fontSize: 9.2, paraSpaceAfter: 3 });

    s.addNotes("Slide 15 giải quyết bài toán Explainable AI (XAI) trong tài chính: thay vì chỉ đưa bài báo vào như biến hộp đen, nhóm phân loại 15.665 bài báo VNDirect (dịch ngày cho tin sau 15:00 để chống look-ahead), chạy kiểm định nhân quả Granger đa độ trễ L={1,3,5} và Event Study Δ5Z, chỉ ra rõ cơ chế tin tức vĩ mô truyền dẫn qua đặc trưng nào để làm đổi pha VN-Index.");
  }

  // =========================================================================
  // SLIDE 16: TRUNG THỰC KHOA HỌC, PHÂN TÍCH LỖI & GIỚI HẠN NGHIÊN CỨU
  // =========================================================================
  {
    const s = pres.addSlide();
    setupLightSlide(
      s,
      "Phần II • Thẩm định & Giới hạn (7/7)",
      C.ROSE_LIGHT,
      C.ROSE,
      "Trung Thực Học Thuật: Phân Tích Ma Trận Nhầm Lẫn & Biên Giới Hạn",
      16,
      "Chuẩn mực báo cáo khoa học: Tách biệt nghiêm ngặt Out-of-Sample chuẩn vs. Thiết kế hồi cứu (Retrospective) & Kiểm định tương lai (Prospective)"
    );

    // Left: Actual Confusion Matrix Image from Repo (1365x1008 -> ratio 1.354)
    addCard(s, 0.5, 1.16, 4.10, 3.96, C.WHITE, C.BORDER);
    s.addText("Ma trận Nhầm lẫn Snapshot shock_shrink (1.560 phiên)", {
      x: 0.62, y: 1.25, w: 3.86, h: 0.26,
      fontFace: FONT_HEAD, fontSize: 10.8, bold: true, color: C.NAVY, align: "center", margin: 0,
    });
    // Exact ratio 1.354: w = 3.66 -> h = 2.70
    s.addImage({
      path: path.join(ROOT, "docs/bao_cao_nien_luan/assets/confusion_matrix.png"),
      x: 0.72, y: 1.56, w: 3.66, h: 2.70,
    });
    s.addText("4 Fold Walk-Forward (28 lần refit): Mean F1 = 51,37% | Pooled Acc = 63,72% | Recall lớp Giảm còn thấp (26,92%).", {
      x: 0.65, y: 4.34, w: 3.80, h: 0.66,
      fontFace: FONT_BODY, fontSize: 9.2, color: C.MUTED, align: "center", margin: 0,
    });

    // Right: 3 Scientific Honesty & Risk Mitigation Cards
    const lims = [
      {
        title: "1. Minh bạch Hai Mốc: Strict OOS vs. Hồi cứu",
        desc: "Phân định rõ: 46,13%–51,60% là mốc Out-of-Sample mô hình đơn lẻ, 51,37% là snapshot 100-model đóng băng, còn 60,33%–60,85% có bước chọn luồng/ngưỡng cổng vĩ mô thiết kế hồi cứu (2022–2026) — cần kiểm định mù tương lai (Prospective).",
        bg: C.CARD_BG,
        icon: icons.checkJade,
      },
      {
        title: "2. Hạn chế Nhận diện Pha Giảm Đột Ngột (Bear Recall)",
        desc: "Các cú sập thiên nga đen phi kinh tế xảy ra nhanh hơn chu kỳ mượt hóa, khiến một phần mẫu Giảm bị phân vào Đi ngang. Do đó score đầu ra được công bố đúng bản chất (uncalibrated score), không diễn giải thành xác suất thắng chắc chắn.",
        bg: C.AMBER_LIGHT,
        icon: icons.alertAmber,
      },
      {
        title: "3. Phòng vệ Tầng Phần mềm cho Giới hạn Mô hình",
        desc: "Chính vì không mô hình ML nào dự báo hoàn hảo thị trường phi dừng, hệ thống Robo-Advisor khóa biên dịch chuyển TAA tối đa ±15% quanh mỏ neo SAA và yêu cầu Human-in-the-Loop trước mọi quyết định tài sản.",
        bg: C.JADE_LIGHT,
        icon: icons.shieldJade,
      },
    ];

    lims.forEach((l, idx) => {
      const ly = 1.16 + idx * 1.34;
      addCard(s, 4.82, ly, 4.68, 1.22, l.bg, C.BORDER, false);
      addIconBadge(s, l.icon, 4.98, ly + 0.13, 0.36, C.WHITE);
      s.addText(l.title, {
        x: 5.44, y: ly + 0.12, w: 3.92, h: 0.24,
        fontFace: FONT_HEAD, fontSize: 10.4, bold: true, color: C.NAVY, margin: 0,
      });
      s.addText(l.desc, {
        x: 5.44, y: ly + 0.39, w: 3.92, h: 0.77,
        fontFace: FONT_BODY, fontSize: 9.1, color: C.TEXT, margin: 0,
      });
    });

    s.addNotes("Slide 16 là tấm khiên bảo vệ vững chắc nhất trước câu hỏi xoáy của hội đồng: Nhóm chủ động chỉ ra ma trận nhầm lẫn, phân biệt rõ đâu là điểm OOS khóa cứng, đâu là cải tiến hồi cứu cần kiểm định tương lai (prospective), và giải thích tại sao thiết kế phần mềm biên ±15% sinh ra để bù đắp đúng giới hạn này của học máy.");
  }

  // =========================================================================
  // SLIDE 17: TIỀM NĂNG KHOA HỌC — 3 HƯỚNG CÔNG BỐ BÀI BÁO TỪ ĐỒ ÁN
  // =========================================================================
  {
    const s = pres.addSlide();
    setupLightSlide(
      s,
      "Đóng góp Khoa học & Công bố",
      C.PURPLE_LIGHT,
      C.PURPLE,
      "Tiềm Năng Học Thuật: 3 Hướng Tách Bài Báo Khoa Học Độc Lập",
      17,
      "Định hướng tạp chí/hội nghị phù hợp: RIVF / ACIIDS / ICCCI (Springer LNCS, IEEE)  •  Financial Innovation  •  Expert Systems with Applications"
    );

    const papers = [
      {
        badge: "BÀI BÁO TIỀM NĂNG #1  •  QUANTITATIVE ML",
        icon: icons.awardJade,
        bg: C.JADE_LIGHT,
        accent: C.JADE_DARK,
        title: "Multi-View Tiered Ensemble & Causal State Smoothing cho Dự báo Chế độ VN-Index",
        rq: "Câu hỏi NC: Làm sao kết hợp đa tầng dữ liệu (chỉ số, độ rộng 119 CP, vĩ mô) mà không bị quá khớp như mô hình đơn hoặc LSTM chuỗi?",
        contrib: [
          "Định nghĩa nhãn biến động động ±1σ√20 & giao thức Purged Walk-Forward 2006–2026.",
          "Đối chứng thực nghiệm 14 mô hình đơn + bác bỏ hiệu quả LSTM/GRU thuần trên 58.015 mẫu HOSE.",
          "Kiến trúc 9 luồng bậc thang 26 phần + Causal EMA-12 + Macro Gate đạt 60,33% Mean 5Y Macro-F1.",
        ],
        venue: "Đích công bố: IEEE RIVF / Springer ACIIDS",
      },
      {
        badge: "BÀI BÁO TIỀM NĂNG #2  •  FEATURE SELECTION & XAI",
        icon: icons.awardSky,
        bg: C.SKY_LIGHT,
        accent: C.SKY,
        title: "Quy trình Lai Boruta – mRMR Trong Khung Purged Nested Walk-Forward Chiều Cao",
        rq: "Câu hỏi NC: Phương pháp chọn lọc đặc trưng nào duy trì độ ổn định xuyên chu kỳ tốt nhất trên 257 biến tài chính nhiễu cao?",
        contrib: [
          "Benchmark quy mô 840 lượt fold giữa Filter (MI, mRMR), Embedded (L1, Gain), Wrapper (RFE, Boruta) & TreeSHAP.",
          "Chứng minh tính ưu việt về độ ổn định Jaccard (0,846) của nhóm thông tin tương hỗ so với độ lợi chia cây.",
          "Cắt 71–80,5% chiều, tăng tốc 6×, nâng Ultra-Ensemble lên 60,85% F1.",
        ],
        venue: "Đích công bố: ICCCI (LNCS) / J. Computer Science & Cybernetics",
      },
      {
        badge: "BÀI BÁO TIỀM NĂNG #3  •  FINTECH NLP & SYSTEMS",
        icon: icons.awardAmber,
        bg: C.AMBER_LIGHT,
        accent: C.AMBER,
        title: "Đồ Thị Truyền Dẫn Nhân Quả Tin Tức Tích Hợp Hệ Thống Robo-Advisor Zero-Trust",
        rq: "Câu hỏi NC: Tin tức vĩ mô truyền dẫn qua kênh định lượng nào tới VN-Index và tích hợp an toàn vào cố vấn tự động ra sao?",
        contrib: [
          "Khai phá 15.665 bài báo tài chính, kiểm định Granger đa độ trễ & Event Study Δ5Z xác lập 41 liên kết nhân quả (p < 0,05).",
          "Kiến trúc Robo-Advisor kết hợp Sổ cái kép ACID, Markowitz TAA ±15% & suy luận ONNX JVM < 3 ms.",
          "Cơ chế Zero-Trust RAG bằng RRF SQL thuần trên PostgreSQL 16.",
        ],
        venue: "Đích công bố: FinTech Systems Conf. / Fair / Tạp chí Khoa học ĐHCT",
      },
    ];

    papers.forEach((p, idx) => {
      const px = 0.5 + idx * 3.08;
      addCard(s, px, 1.16, 2.84, 3.98, C.CARD_BG, C.BORDER);
      addCard(s, px + 0.12, 1.28, 2.60, 0.30, p.bg, p.bg, false);
      s.addText(p.badge, {
        x: px + 0.12, y: 1.28, w: 2.60, h: 0.30,
        fontFace: FONT_BODY, fontSize: 7.8, bold: true, color: p.accent, align: "center", valign: "middle", margin: 0,
      });

      addIconBadge(s, p.icon, px + 0.14, 1.68, 0.38, p.bg);
      s.addText(p.title, {
        x: px + 0.58, y: 1.65, w: 2.14, h: 0.62,
        fontFace: FONT_HEAD, fontSize: 10.2, bold: true, color: C.NAVY, valign: "top", margin: 0,
      });

      s.addText(p.rq, {
        x: px + 0.14, y: 2.34, w: 2.56, h: 0.58,
        fontFace: FONT_BODY, fontSize: 8.8, italic: true, color: C.MUTED, margin: 0,
      });

      addBulletList(s, p.contrib, px + 0.14, 2.98, 2.56, 1.72, { fontSize: 8.9, paraSpaceAfter: 4 });

      s.addText(p.venue, {
        x: px + 0.14, y: 4.82, w: 2.56, h: 0.22,
        fontFace: FONT_BODY, fontSize: 8.6, bold: true, color: p.accent, margin: 0,
      });
    });

    s.addNotes("Slide 17 trả lời trực tiếp định hướng nghiên cứu khoa học cùng Thầy: Toàn bộ dữ liệu, mã nguồn kiểm chứng, bảng biểu và file BibTeX trong đồ án đã đủ khối lượng thực nghiệm để tách thành 2 đến 3 bài báo khoa học độc lập (từ hội nghị quốc tế IEEE RIVF / Springer LNCS ACIIDS, ICCCI đến Tạp chí Khoa học ĐH Cần Thơ).");
  }

  // =========================================================================
  // SLIDE 18: DARK CONCLUSION, KEY REFERENCES & Q&A
  // =========================================================================
  {
    const s = pres.addSlide();
    s.background = { color: C.NAVY };

    s.addShape(pres.ShapeType.ellipse, {
      x: 8.0, y: 3.4, w: 2.8, h: 2.8,
      fill: { color: C.JADE, transparency: 88 },
      line: { color: C.JADE, transparency: 80, pt: 1 },
    });

    s.addShape(pres.ShapeType.roundRect, {
      x: 0.5, y: 0.34, w: 2.40, h: 0.28,
      fill: { color: C.NAVY_CARD },
      line: { color: C.NAVY_LINE, pt: 0.8 },
      rectRadius: 0.14,
    });
    s.addText("TỔNG KẾT & THẢO LUẬN", {
      x: 0.5, y: 0.34, w: 2.40, h: 0.28,
      fontFace: FONT_BODY, fontSize: 8.8, bold: true, color: C.JADE_MINT, align: "center", valign: "middle", charSpacing: 0.8, margin: 0,
    });

    s.addText("Kết Luận, Tài Liệu Tham Khảo Cốt Lõi & Hướng Phát Triển", {
      x: 0.5, y: 0.70, w: 9.0, h: 0.44,
      fontFace: FONT_HEAD, fontSize: 21, bold: true, color: C.WHITE, valign: "middle", margin: 0,
    });

    // Left Card: Summary of Achievements & Future Prospective Plan
    addCard(s, 0.5, 1.26, 4.42, 3.30, C.NAVY_CARD, C.NAVY_LINE, false);
    s.addText("Tổng Hợp Kết Quả Đạt Được & Bước Tiếp Theo", {
      x: 0.68, y: 1.38, w: 4.06, h: 0.28,
      fontFace: FONT_HEAD, fontSize: 12.5, bold: true, color: C.JADE_MINT, margin: 0,
    });
    addBulletList(s, [
      { bold: "Hệ thống Phần mềm Hoàn chỉnh:", rest: "Web SPA + Spring Boot 3 + PostgreSQL 16 chuẩn Sổ cái kép ACID, Markowitz lô chẵn 100 CP, Zero-Trust RRF Copilot và suy luận ONNX < 3 ms.", boldColor: C.WHITE },
      { bold: "Nghiên cứu ML Chuyên sâu:", rest: "Từ khảo sát 14 mô hình D0→D6 đến kiến trúc Ultra-Ensemble v3/v4 đạt 60,85% Mean 5Y Macro-F1 (Pooled 64,74%) nhờ Boruta + mRMR.", boldColor: C.WHITE },
      { bold: "Giải thích Nhân quả (XAI):", rest: "Xếp hạng Top 25 đặc trưng và 41 kênh truyền dẫn Granger từ 15.665 bài báo tài chính.", boldColor: C.WHITE },
      { bold: "Hướng phát triển:", rest: "Đóng băng trọng số kiểm định mù tương lai (Prospective Test), hiệu chỉnh xác suất (Brier/Platt) và kiểm định lợi nhuận ròng sau phí/trượt giá.", boldColor: "FBBF24" },
    ], 0.68, 1.76, 4.06, 2.70, { fontSize: 9.8, color: C.ICE, paraSpaceAfter: 6 });

    // Right Card: Selected Key Scientific References
    addCard(s, 5.10, 1.26, 4.40, 3.30, C.NAVY_CARD, C.NAVY_LINE, false);
    s.addText("Tài Liệu Khoa Học Trọng Tâm Đã Trích Dẫn", {
      x: 5.28, y: 1.38, w: 4.04, h: 0.28,
      fontFace: FONT_HEAD, fontSize: 12.5, bold: true, color: C.JADE_MINT, margin: 0,
    });
    const refs = [
      "[1] H. Markowitz (1952), Portfolio Selection, J. Finance, 7(1), 77–91.",
      "[2] C. W. J. Granger (1969), Investigating Causal Relations, Econometrica, 37(3).",
      "[3] J. D. Hamilton (1989), Nonstationary Time Series & Regimes, Econometrica.",
      "[4] R. Caruana et al. (2004), Ensemble Selection from Libraries, ICML 2004.",
      "[5] H. Peng, F. Long & C. Ding (2005), mRMR Feature Selection, IEEE TPAMI.",
      "[6] M. Aiolfi & A. Timmermann (2006), Conditional Combinations, J. Econometrics.",
      "[7] G. V. Cormack et al. (2009), Reciprocal Rank Fusion, ACM SIGIR 2009.",
      "[8] M. B. Kursa & W. R. Rudnicki (2010), Boruta Package, J. Stat. Softw., 36(11).",
      "[9] G. Ke et al. (2017), LightGBM; S. Lundberg & S. Lee (2017), SHAP, NeurIPS 30.",
      "[10] M. López de Prado (2018), Advances in Financial Machine Learning, Wiley.",
      "[11] H. H. Htun et al. (2023), Feature Selection for Stock Prediction, Fin. Innov.",
      "[12] K. Rajkhowa & Y. Rawat (2026), ML Models for Stock Trends, IJSR, 15(1).",
    ];
    s.addText(refs.join("\n"), {
      x: 5.28, y: 1.76, w: 4.06, h: 2.70,
      fontFace: FONT_BODY, fontSize: 8.5, color: C.ICE, valign: "top", lineSpacingMultiple: 1.24, margin: 0,
    });

    // Thank you / Q&A Banner
    addCard(s, 0.5, 4.72, 9.0, 0.62, C.JADE_DARK, C.JADE, false);
    s.addText("XIN CHÂN THÀNH CẢM ƠN THẦY VÀ HỘI ĐỒNG!  •  NHÓM XIN LẮNG NGHE Ý KIẾN ĐÓNG GÓP & CÂU HỎI", {
      x: 0.5, y: 4.72, w: 9.0, h: 0.62,
      fontFace: FONT_HEAD, fontSize: 12.2, bold: true, color: C.WHITE, align: "center", valign: "middle", charSpacing: 0.5, margin: 0,
    });

    s.addNotes("Slide cuối tổng kết trọn vẹn giá trị kép của niên luận CT250H và liệt kê 12 công trình khoa học quốc tế nền tảng xuyên suốt từ Tài chính định lượng, Kinh tế lượng, Học máy tổ hợp, Chọn lọc đặc trưng đến Truy hồi thông tin lai RRF. Nhóm sẵn sàng bước vào phần Demo trực tiếp và Hỏi – Đáp cùng Thầy.");
  }

  await pres.writeFile({ fileName: OUT_PPTX });
  console.log("WROTE_PPTX:", OUT_PPTX);
}

buildPresentation().catch((err) => {
  console.error(err);
  process.exit(1);
});
