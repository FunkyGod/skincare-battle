// 自制矢量图标、印章与 D01—D06 确定性原理示意（内联 SVG/HTML，无外部图像）
export function esc(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

const stroke = 'currentColor';

export function iconSvg(name, size = 20) {
  const common = `width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="${stroke}" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"`;
  switch (name) {
    case 'pause':
      return `<svg ${common}><rect x="6" y="5" width="4" height="14" rx="1"/><rect x="14" y="5" width="4" height="14" rx="1"/></svg>`;
    case 'book':
      return `<svg ${common}><path d="M3 5.5c2.7-.8 5.2-.3 7 1.2v12c-1.8-1.5-4.3-2-7-1.2z"/><path d="M21 5.5c-2.7-.8-5.2-.3-7 1.2v12c1.8-1.5 4.3-2 7-1.2z"/></svg>`;
    case 'sound':
      return `<svg ${common}><path d="M4 9.5h3l4-3.5v12l-4-3.5H4z"/><path d="M15 9c1.2 1.5 1.2 4.5 0 6"/><path d="M18 6.5c2.4 2.8 2.4 8.2 0 11"/></svg>`;
    case 'mute':
      return `<svg ${common}><path d="M4 9.5h3l4-3.5v12l-4-3.5H4z"/><path d="M15.5 9.5l5 5"/><path d="M20.5 9.5l-5 5"/></svg>`;
    case 'home':
      return `<svg ${common}><path d="M4 11l8-6.5 8 6.5"/><path d="M6.5 9.5V19h11V9.5"/><path d="M10 19v-5h4v5"/></svg>`;
    case 'settings':
      return `<svg ${common}><circle cx="12" cy="12" r="3.2"/><path d="M12 3.5v2.2M12 18.3v2.2M4.9 7.7l1.9 1.1M17.2 15.2l1.9 1.1M4.9 16.3l1.9-1.1M17.2 8.8l1.9-1.1"/></svg>`;
    case 'check':
      return `<svg ${common}><path d="M5 12.5l4.2 4.2L19 6.8"/></svg>`;
    case 'close':
      return `<svg ${common}><path d="M6 6l12 12M18 6L6 18"/></svg>`;
    case 'back':
      return `<svg ${common}><path d="M14.5 5.5L8 12l6.5 6.5"/></svg>`;
    case 'reload':
      return `<svg ${common}><path d="M19.5 9.5A8 8 0 1 0 20 14"/><path d="M19.5 4.5v5h-5"/></svg>`;
    case 'lock':
      return `<svg ${common}><rect x="5.5" y="10.5" width="13" height="9.5" rx="2"/><path d="M8.5 10.5V8a3.5 3.5 0 0 1 7 0v2.5"/></svg>`;
    case 'source':
      return `<svg ${common}><path d="M6 4.5h9l3 3V19H6z"/><path d="M9 11h6M9 14.5h6"/></svg>`;
    case 'arrowRight':
      return `<svg ${common}><path d="M4 12h15"/><path d="M14 7l5 5-5 5"/></svg>`;
    case 'arrowDown':
      return `<svg ${common}><path d="M12 4v15"/><path d="M7 14l5 5 5-5"/></svg>`;
    case 'arrowLeft':
      return `<svg ${common}><path d="M20 12H5"/><path d="M10 7l-5 5 5 5"/></svg>`;
    case 'arrowUp':
      return `<svg ${common}><path d="M12 20V5"/><path d="M7 10l5-5 5 5"/></svg>`;
    case 'info':
      return `<svg ${common}><circle cx="12" cy="12" r="8.5"/><path d="M12 10.5v5.5"/><circle cx="12" cy="7.7" r=".8" fill="currentColor" stroke="none"/></svg>`;
    case 'star':
      return `<svg ${common}><path d="M12 3.8l2.5 5.2 5.7.8-4.1 4 1 5.7-5.1-2.7-5.1 2.7 1-5.7-4.1-4 5.7-.8z"/></svg>`;
    default:
      return `<svg ${common}><circle cx="12" cy="12" r="8"/></svg>`;
  }
}

// 12 类原创小图标（卡片主识别仍是文字）
export function cardIconSvg(kind) {
  const p = `width="26" height="26" viewBox="0 0 32 32" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"`;
  switch (kind) {
    case 'cleanser':
      return `<svg ${p}><path d="M11 13h10l-1 11h-8z"/><path d="M13 13V9h6v4"/><path d="M12.5 6.5h7"/><path d="M10.5 21c2 2.5 4 3.5 5.5 3.5s3.5-1 5.5-3.5"/></svg>`;
    case 'water':
      return `<svg ${p}><path d="M16 5c4 5.2 6.5 8.2 6.5 11.2A6.5 6.5 0 0 1 9.5 16.2C9.5 13.2 12 10.2 16 5z"/><path d="M13.5 17.5c.4 1.6 1.5 2.6 3 2.8"/></svg>`;
    case 'towel':
      return `<svg ${p}><rect x="5" y="10" width="22" height="14" rx="2"/><path d="M10 10v14M22 10v14"/><path d="M9 7h14"/></svg>`;
    case 'moist':
      return `<svg ${p}><rect x="12" y="13" width="8" height="14" rx="2"/><path d="M14.5 13V9h3v4"/><path d="M13.5 9V5h5v4"/><path d="M16 17.5v5M13.5 20h5"/></svg>`;
    case 'scrub':
      return `<svg ${p}><rect x="8" y="11" width="16" height="16" rx="3"/><path d="M10 11V7h12v4"/><circle cx="13" cy="17" r="1" fill="currentColor" stroke="none"/><circle cx="19" cy="17" r="1" fill="currentColor" stroke="none"/><circle cx="16" cy="21" r="1" fill="currentColor" stroke="none"/><circle cx="20" cy="22" r="1" fill="currentColor" stroke="none"/></svg>`;
    case 'shaveCream':
      return `<svg ${p}><path d="M11 12h10l-1 10H12z"/><path d="M13 12V8h6v4"/><path d="M14 3.5h5v4.5h-5z"/><path d="M16 17v2.5"/></svg>`;
    case 'razor':
      return `<svg ${p}><path d="M8 24l11-11"/><path d="M17 7l6 6-3 3-6-6z"/><path d="M14 20l3 3"/></svg>`;
    case 'faucet':
      return `<svg ${p}><path d="M6 12h12c4 0 7 2.5 7 6v2"/><path d="M8 12V8h7"/><path d="M9 5h5"/><path d="M25 23v3"/></svg>`;
    case 'tag':
      return `<svg ${p}><path d="M4 16l10-10h9l1 9-10 10z"/><circle cx="20" cy="10" r="1.6"/><path d="M9.5 16.5l6-6"/></svg>`;
    case 'ad':
      return `<svg ${p}><path d="M5 12h4l8-4v16l-8-4H5z"/><path d="M20 11c1.6 1.5 1.6 6.5 0 8"/><path d="M9 20l1.5 5h3L12 21"/></svg>`;
    case 'force':
      return `<svg ${p}><path d="M8 21c2-2 3-4 3-7V8a2 2 0 0 1 4 0v5"/><path d="M15 11V6.5a2 2 0 0 1 4 0V13"/><path d="M19 11.5a2 2 0 0 1 4 0V17c0 5-3.5 8-8 8h-2c-3 0-5-1.5-6.5-4l-2-3c-.8-1.4.8-3 2.5-2"/></svg>`;
    case 'sunscreen':
      return `<svg ${p}><rect x="10" y="13" width="10" height="14" rx="2"/><path d="M12.5 13V8h5v5"/><circle cx="15" cy="20" r="2"/><path d="M15 4.5V3M9.5 6l-1-1M20.5 6l1-1"/></svg>`;
    case 'hat':
      return `<svg ${p}><path d="M6 19c1.5-5.5 5-8.5 10-8.5S24.5 13.5 26 19z"/><path d="M4 19h24"/><path d="M12 13.5c1-3 2.4-5 4-7 1.6 2 3 4 4 7"/></svg>`;
    case 'shade':
      return `<svg ${p}><path d="M4 14c1-6 5.5-10 12-10s11 4 12 10z"/><path d="M16 4v22"/><path d="M16 26c0 2-1.5 3-4 3"/></svg>`;
    case 'shirt':
      return `<svg ${p}><path d="M11 5l5 3 5-3 5 4-2.5 4-2.5-1.5V27H11V11.5L8.5 13 6 9z"/></svg>`;
    case 'note':
      return `<svg ${p}><path d="M6 7h20v16l-5 4H6z"/><path d="M21 23v4"/><path d="M10 12h12M10 16.5h8"/></svg>`;
    case 'moon':
      return `<svg ${p}><path d="M21 20.5A9 9 0 1 1 14 5.5a7.5 7.5 0 0 0 7 15z"/><path d="M23 7l1 2.5 2.5 1-2.5 1L23 14l-1-2.5-2.5-1 2.5-1z"/></svg>`;
    case 'feather':
      return `<svg ${p}><path d="M25 6c-7 0-13 4-15 11l-3 8 8-3c7-2 10-8 10-16z"/><path d="M7 25L20 12"/></svg>`;
    case 'ban':
      return `<svg ${p}><circle cx="16" cy="16" r="11"/><path d="M9 9l14 14"/></svg>`;
    case 'flask':
      return `<svg ${p}><path d="M12 5h8M14 5v8l-6 10a2 2 0 0 0 2 3h12a2 2 0 0 0 2-3l-6-10V5"/><path d="M11 20h10"/></svg>`;
    case 'clock':
      return `<svg ${p}><circle cx="16" cy="16" r="11"/><path d="M16 9v7l5 3"/></svg>`;
    case 'sign':
      return `<svg ${p}><path d="M8 8h16v9H14l-4 4v-4H8z"/><path d="M12 12h8M12 15h5"/></svg>`;
    default:
      return `<svg ${p}><rect x="7" y="7" width="18" height="18" rx="4"/><path d="M12 16l3 3 5-6"/></svg>`;
  }
}

export function cardIconKey(sceneId, cardId) {
  if (cardId === 'gentle') return 'cleanser';
  if (cardId === 'dry') return 'towel';
  if (cardId === 'moist') return 'moist';
  if (cardId === 'scrub') return 'scrub';
  if (cardId === 'acid') return 'flask';
  if (cardId === 'pause') return 'note';
  if (cardId === 'prepareWet') return 'water';
  if (cardId === 'prepareCream') return 'shaveCream';
  if (cardId === 'rinse') return 'faucet';
  if (cardId === 'label') return 'tag';
  if (cardId === 'forever') return 'ad';
  if (cardId === 'force') return 'force';
  if (cardId === 'rest') return 'moon';
  if (cardId === 'erase') return 'feather';
  if (cardId === 'cure') return 'ban';
  return 'note';
}

export function stampIconSvg(stampId, size = 26) {
  const p = `width="${size}" height="${size}" viewBox="0 0 32 32" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"`;
  switch (stampId) {
    case 'S1':
      return `<svg ${p}><path d="M16 5c4 5.2 6.5 8.2 6.5 11.2A6.5 6.5 0 0 1 9.5 16.2C9.5 13.2 12 10.2 16 5z"/><path d="M13 17.5c.5 1.8 1.6 2.8 3.2 3"/></svg>`;
    case 'S2':
      return `<svg ${p}><path d="M7 8h13"/><path d="M17 4l4 4-4 4"/><path d="M25 15H12"/><path d="M15 11l-4 4 4 4"/></svg>`;
    case 'S3':
      return `<svg ${p}><path d="M5 16L15 6h11l1 11-10 10z"/><circle cx="21" cy="11" r="1.5"/><path d="M11 16l6-6"/></svg>`;
    case 'S4':
      return `<svg ${p}><path d="M5 15c1-6 5.5-10 11-10s10 4 11 10z"/><path d="M16 5v22"/><path d="M16 27c0 1.5-1.5 2.5-4 2.5"/></svg>`;
    case 'S5':
      return `<svg ${p}><rect x="5" y="8" width="10" height="7"/><rect x="17" y="8" width="10" height="7"/><rect x="11" y="17" width="10" height="7"/><path d="M5 26h22"/></svg>`;
    case 'S6':
      return `<svg ${p}><path d="M20 21A8 8 0 1 1 14 7a6.5 6.5 0 0 0 6 14z"/><path d="M23 6l.8 2 2 .8-2 .8-.8 2-.8-2-2-.8 2-.8z"/></svg>`;
    default:
      return `<svg ${p}><circle cx="16" cy="16" r="10"/></svg>`;
  }
}

// D01—D06：HTML/CSS 卡片 + 内联 SVG 确定性几何；文字始终由 HTML 以可读字号渲染
export function renderDiagram(diagram, { forceError = false } = {}) {
  if (!diagram) return '';
  try {
    if (forceError) throw new Error('forced diagram failure');
    const label = esc(diagram.label || '原理示意，非检测结果');
    const title = esc(diagram.title);
    const nodes = (diagram.nodes || []).map((n) => `<span class="diagram-node">${esc(n)}</span>`).join('');
    const rules = (diagram.rules || []).map((r) => `<li>${esc(r)}</li>`).join('');
    let body = '';
    if (diagram.kind === 'steps') {
      const steps = (diagram.nodes || []).map((n, i) => `
        <div class="flow-step">
          <span class="step-num">${i + 1}</span>
          <span class="step-text">${esc(n)}</span>
        </div>${i < diagram.nodes.length - 1 ? `<span class="flow-arrow" aria-hidden="true">${iconSvg('arrowRight', 22)}</span>` : ''}`).join('');
      body = `<div class="diagram-flow">${steps}</div><p class="diagram-footnote">步骤示意，不表示具体水温、时长或剂量。</p>`;
    } else if (diagram.kind === 'directionRegions') {
      const regions = (diagram.regions || []).map((r) => {
        const dir = r.hairDirection;
        const arrowSvg = dir === 'down' ? `<svg viewBox="0 0 120 84" class="dir-svg" role="img" aria-label="局部示意图，毛流方向向下"><path d="M60 10v60" stroke="currentColor" stroke-width="5" stroke-linecap="round"/><path d="M42 55l18 20 18-20" fill="none" stroke="currentColor" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/><path d="M34 22c8 5 18 5 26 0M60 18c8 5 18 5 26 0" stroke="currentColor" stroke-width="2" opacity=".45" fill="none"/></svg>`
          : `<svg viewBox="0 0 120 84" class="dir-svg" role="img" aria-label="局部示意图，毛流方向向右"><path d="M10 42h62" stroke="currentColor" stroke-width="5" stroke-linecap="round"/><path d="M55 24l20 18-20 18" fill="none" stroke="currentColor" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/><path d="M24 22c4 9 4 18 0 26M42 22c4 9 4 18 0 26" stroke="currentColor" stroke-width="2" opacity=".45" fill="none"/></svg>`;
        return `<div class="dir-region"><span class="dir-name">${r.id === 'regionA' ? '局部 A' : '局部 B'}</span>${arrowSvg}<span class="dir-arrow-text">毛流示意 ${esc(r.arrow)}</span></div>`;
      }).join('');
      body = `<div class="diagram-directions">${regions}</div><p class="diagram-footnote">箭头仅代表本示意区域的毛流方向，不是所有人的固定方向。</p>`;
    } else if (diagram.kind === 'labeledCards') {
      const list = (diagram.nodes || []).map((n, i) => `<div class="note-card"><span class="note-icon" aria-hidden="true">${[cardIconSvg('cleanser'), cardIconSvg('tag'), cardIconSvg('info')][i % 3]}</span><span>${esc(n)}</span></div>`).join('');
      body = `<div class="diagram-cards">${list}</div>`;
    } else if (diagram.kind === 'timelineAndPlan') {
      const times = diagram.times || [];
      const markers = times.map((t) => {
        const isDeparture = t === '14:15';
        return `<div class="tl-item ${isDeparture ? 'tl-departure' : 'tl-event'}"><span class="tl-dot" aria-hidden="true"></span><span class="tl-time">${esc(t)}</span>${isDeparture ? '<span class="tl-note">出发说明</span>' : ''}</div>`;
      }).join('');
      const plans = [
        { icon: 'shade', text: diagram.nodes?.[0] || '遮阴' },
        { icon: 'shirt', text: diagram.nodes?.[1] || '防护衣物' },
        { icon: 'sunscreen', text: diagram.nodes?.[2] || '按标签使用防晒用品' },
      ].map((p) => `<div class="plan-chip"><span aria-hidden="true">${cardIconSvg(p.icon)}</span><span>${esc(p.text)}</span></div>`).join('');
      body = `<div class="diagram-timeline">${markers}</div><div class="diagram-plans">${plans}</div><p class="diagram-footnote">只有 3 个题目事件；14:15 是第 1 个事件后的出发说明，不是第 4 题。</p>`;
    } else if (diagram.kind === 'staticBrickModel') {
      // 固定的静态砖墙示意，砖块数量不变
      const bricks = [];
      for (let row = 0; row < 3; row += 1) {
        const offset = row % 2 === 0 ? 0 : 40;
        for (let i = 0; i < 4; i += 1) {
          const x = 12 + offset + i * 88;
          if (x + 78 <= 356) bricks.push(`<rect x="${x}" y="${18 + row * 44}" width="78" height="34" rx="6" fill="#E7D8C4" stroke="#8B6F52" stroke-width="2"/>`);
        }
      }
      body = `<div class="brick-wrap"><svg class="brick-svg" viewBox="0 0 380 160" role="img" aria-label="角质层与屏障的简化砖墙类比示意"><rect x="2" y="6" width="376" height="148" rx="14" fill="#FBF5EA" stroke="currentColor" stroke-width="1.5" opacity=".8"/><g>${bricks.join('')}</g><path d="M12 150h356" stroke="#8B6F52" stroke-width="2" stroke-dasharray="3 5"/></svg><div class="brick-labels">${(diagram.nodes || []).map((n) => `<span class="diagram-node">${esc(n)}</span>`).join('')}</div><p class="diagram-footnote">静态类比：砖块数量不变化，不显示修复倒计时或屏障数值。</p></div>`;
    } else if (diagram.kind === 'parallelNotes') {
      const items = (diagram.nodes || []).map((n, i) => `<div class="note-card parallel-note"><span class="note-icon" aria-hidden="true">${[cardIconSvg('feather'), cardIconSvg('water'), cardIconSvg('moon')][i % 3]}</span><span>${esc(n)}</span></div>`).join('');
      body = `<div class="diagram-parallel">${items}</div><p class="diagram-footnote">眼周动作轻柔；不凭颜色或图片给黑眼圈分型，不画全纹消失或瞬间变白。</p>`;
    } else {
      body = `<div class="diagram-cards">${nodes}</div>`;
    }
    return `<section class="diagram" data-diagram-id="${esc(diagram.id)}" aria-label="${title}，${label}">
      <div class="diagram-head"><span class="diagram-badge">${iconSvg('info', 15)} ${label}</span><h3>${title}</h3></div>
      <div class="diagram-body">${body}</div>
      ${rules ? `<details class="diagram-rules"><summary>示意边界</summary><ul>${rules}</ul></details>` : ''}
    </section>`;
  } catch {
    const label = esc(diagram.label || '原理示意，非检测结果');
    const nodes = (diagram.nodes || []).map((n) => `<li>${esc(n)}</li>`).join('');
    const rules = (diagram.rules || []).map((r) => `<li>${esc(r)}</li>`).join('');
    return `<section class="diagram diagram-fallback" data-diagram-id="${esc(diagram.id)}" data-fallback="true">
      <div class="diagram-head"><span class="diagram-badge">${iconSvg('info', 15)} ${label}</span><h3>${esc(diagram.title)}</h3></div>
      <p>${esc('图解暂时无法绘制，以下为等价文字说明。')}</p>
      <ul>${nodes}${rules}</ul>
    </section>`;
  }
}
