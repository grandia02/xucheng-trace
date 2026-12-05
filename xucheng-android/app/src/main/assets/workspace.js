(function (root) {
  'use strict';

  const domainKeys = ['body', 'money', 'legacy', 'homeflow', 'skill', 'mind', 'relation'];
  const priority = { urgent: 0, high: 1, normal: 2 };
  const dateOf = item => String(item.dueAt || item.date || '').slice(0, 10);
  const escape = value => String(value ?? '').replace(/[&<>"']/g, character => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  })[character]);

  function agenda(items, date) {
    const unfinished = items.filter(item =>
      (item.type === 'task' || item.type === 'reminder') && !item.done);
    const attention = unfinished.filter(item => dateOf(item) && dateOf(item) <= date);
    attention.sort((left, right) => dateOf(left).localeCompare(dateOf(right)) ||
      (priority[left.priority] ?? 2) - (priority[right.priority] ?? 2));
    return {
      attention,
      remaining: unfinished.length - attention.length,
      events: items.filter(item => item.type === 'event' && dateOf(item) === date)
        .sort((left, right) => String(left.time || left.dueAt || '')
          .localeCompare(String(right.time || right.dueAt || '')))
    };
  }

  function recordLink(item) {
    return `<button class="workspace-link" data-x2-action="record-open" data-id="${escape(item.id)}">
      <span>${escape(item.text || item.title || '未命名记录')}</span><span aria-hidden="true">›</span>
    </button>`;
  }

  function link(view, title, detail = '') {
    return `<button class="workspace-link" data-view="${view}"><span><strong>${escape(title)}</strong>
      ${detail ? `<small>${escape(detail)}</small>` : ''}</span><span aria-hidden="true">›</span></button>`;
  }

  function spaceControl() {
    const name = vault.spaces?.find(space => space.id === activeSpaceId)?.name || '个人空间';
    return `<button class="workspace-space" data-action="cycle-space">${escape(name)} <span aria-hidden="true">⌄</span></button>`;
  }

  function frame(title, body, date = '') {
    return `<div class="workspace-page"><header class="workspace-heading"><div>
      ${date ? `<p>${escape(date)}</p>` : ''}<h1>${title}</h1>
      </div>${spaceControl()}</header>${body}</div>`;
  }

  function today() {
    const now = new Date();
    const date = root.XuchengV31Core.day(now);
    const { attention, remaining, events } = agenda(currentItems(), date);
    const rows = attention.slice(0, 4).map(item => `<div class="workspace-task">
      <button class="workspace-check" data-action="complete" data-id="${escape(item.id)}"
        aria-label="办结 ${escape(item.text || item.title || '待办')}"></button>
      ${recordLink(item)}<small class="${dateOf(item) < date ? 'workspace-overdue' : ''}">
      ${dateOf(item) < date ? '逾期 ' + escape(dateOf(item).slice(5)) : '今日'}</small></div>`).join('');
    return frame('今日', `<div class="workspace-day">
      <section class="workspace-focus"><div class="workspace-section-heading"><h2>待办</h2>
      <button data-view="inbox">全部待办 ›</button></div>
      ${rows || '<p class="workspace-empty">今天没有到期的待办。</p>'}
      ${attention.length > 4 ? `<p class="workspace-empty">还有 ${attention.length - 4} 项到期事项</p>` : ''}
      ${remaining ? `<p class="workspace-empty">${remaining} 项未来或未排期待办</p>` : ''}
      </section><section class="workspace-schedule"><div class="workspace-section-heading">
      <h2>日程</h2><button data-view="calendar">查看日历 ›</button></div>
      ${events.slice(0, 4).map(item => `<div class="workspace-event"><time>${escape(item.time || '全天')}</time>${recordLink(item)}</div>`).join('')
        || '<p class="workspace-empty">今天没有日程。</p>'}
      ${events.length > 4 ? `<p class="workspace-empty">还有 ${events.length - 4} 项日程</p>` : ''}
      </section></div>`, now.toLocaleDateString('zh-CN', { month: 'long', day: 'numeric', weekday: 'long' }));
  }

  function life() {
    const registered = domainKeys.filter(key => root.XuchengV31?.enabled(key) !== false);
    return frame('生活', `<div class="workspace-day"><section class="workspace-list"><h2>生活领域</h2>
      ${registered.map(key => link(key, domains[key].name, domains[key].desc)).join('')}
      </section><section class="workspace-list"><h2>工作台</h2>
      ${link('projects', '项目')}${link('assets', '个人与家庭资产')}
      ${link('analytics', '统计与复盘')}${link('modules', '领域与扩展')}
      </section></div>`);
  }

  function privateLibrary() {
    return frame('私库', `<section class="workspace-list">
      ${link('passwords', '密码库', '独立解锁与管理凭据')}
      ${link('documents', '文档与凭证', '管理本机文件、档案和证据')}
      ${link('settings', '数据与安全', '加密备份、恢复与设备设置')}
      <button class="workspace-link" data-workspace-lock>锁定序程 <span aria-hidden="true">›</span></button>
      </section>`);
  }

  let switching = false;
  document.addEventListener('click', async event => {
    if (event.target.closest('[data-workspace-lock]')) {
      document.querySelector('#lockBtn').click();
      return;
    }
    const button = event.target.closest('[data-action="cycle-space"]');
    if (!button) return;
    event.preventDefault();
    event.stopImmediatePropagation();
    if (switching || !vault || vault.spaces?.length < 2 || !vault.spaces?.length) return;
    const state = vault;
    const previous = activeSpaceId;
    const position = state.spaces.findIndex(space => space.id === previous);
    const next = state.spaces[(position + 1) % state.spaces.length];
    switching = true;
    activeSpaceId = next.id;
    state.preferences.activeSpaceId = next.id;
    try {
      await root.persist();
    } catch (error) {
      state.preferences.activeSpaceId = previous;
      if (vault === state) {
        activeSpaceId = previous;
        root.toast('空间切换失败，请重试');
      }
    } finally {
      switching = false;
      if (vault === state) root.render();
    }
  }, true);

  root.XuchengWorkspace = Object.freeze({ agenda, today, life, privateLibrary, spaceControl });
})(window);
