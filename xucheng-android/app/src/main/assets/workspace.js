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

  const task = item => item.type === 'task' || item.type === 'reminder';
  const dateTime = item => {
    const time = String(item.time || String(item.dueAt || '').slice(11, 16));
    return /^(?:[01]\d|2[0-3]):[0-5]\d$/.test(time) ? time : '';
  };
  const metric = (item, key, max) => {
    const value = item.metadata?.[key];
    return typeof value === 'number' && Number.isFinite(value) && value >= 0 && value <= max;
  };
  const recordedAt = item => String(item.createdAt || item.date || '');

  function dayOverview(items, date, completedOn) {
    const ordered = agenda(items, date);
    const open = items.filter(item => task(item) && !item.done);
    const waiting = open.filter(item => item.metadata?.todayWaiting &&
      (!dateOf(item) || dateOf(item) <= date || item.metadata.todayPinned));
    const sortable = [...new Set([
      ...open.filter(item => item.metadata?.todayPinned), ...ordered.attention
    ])].filter(item => !item.metadata?.todayWaiting);
    sortable.sort((left, right) =>
      Number(Boolean(right.metadata?.todayPinned)) - Number(Boolean(left.metadata?.todayPinned)) ||
      Number(Boolean(dateOf(right) && dateOf(right) < date)) - Number(Boolean(dateOf(left) && dateOf(left) < date)) ||
      (priority[left.priority] ?? 2) - (priority[right.priority] ?? 2) ||
      dateOf(left).localeCompare(dateOf(right)));
    const observations = items.filter(item => dateOf(item) === date)
      .sort((left, right) => recordedAt(right).localeCompare(recordedAt(left)));
    const summary = items.flatMap(item => {
      const completed = Boolean(task(item) && item.done && completedOn(item) === date);
      if (!completed && dateOf(item) !== date) return [];
      return [{ item, completed, time: completed ? completionTime(item) : dateTime(item), group: task(item) || item.type === 'event' ? 'plan' : 'record' }];
    }).sort((left, right) => (left.time || '99:99').localeCompare(right.time || '99:99'));
    return {
      focus: sortable, waiting, summary,
      sleep: observations.find(item => metric(item, 'sleepHours', 24)),
      energy: observations.find(item => metric(item, 'energy', 10))
    };
  }

  function completionTime(item) {
    const instant = new Date(item.doneAt || NaN);
    return Number.isFinite(instant.getTime()) ? instant.toTimeString().slice(0, 5) : '';
  }

  function completionDate(item) {
    const instant = new Date(item.doneAt || NaN);
    return Number.isFinite(instant.getTime()) ? root.XuchengV31Core.day(instant) : '';
  }

  function taskRow(item, date, featured = false) {
    const id = escape(item.id);
    const due = dateOf(item);
    const detail = item.metadata?.todayWaiting ? '等待回复或条件'
      : due && due < date ? '逾期 ' + due.slice(5) : dateTime(item) || (due === date ? '今日' : due || '未排期');
    return `<article class="day-task ${featured ? 'day-featured' : ''}">
      <button class="day-task-open" data-today-task="${id}">
        <span>${escape(item.text || '待办')}</span><small>${escape(detail)}</small>
      </button>
      ${featured ? `<button class="day-next" data-action="complete" data-id="${id}">办结</button>` : ''}
    </article>`;
  }

  function showTask(item) {
    const id = escape(item.id);
    const meta = item.metadata || {};
    const dialog = document.querySelector('#todayTaskDialog');
    dialog.querySelector('h2').textContent = item.text || '待办';
    dialog.querySelector('.day-actions').innerHTML = `
      <button data-x2-action="record-open" data-id="${id}">原始记录</button>
      <button data-today-state="pin" data-id="${id}" aria-pressed="${Boolean(meta.todayPinned)}">${meta.todayPinned ? '取消置顶' : '置顶'}</button>
      <button data-x2-action="record-edit" data-id="${id}">改期</button>
      <button data-today-state="wait" data-id="${id}" aria-pressed="${Boolean(meta.todayWaiting)}">${meta.todayWaiting ? '继续办理' : '标为等待'}</button>
      <button data-action="complete" data-id="${id}">办结</button>`;
    dialog.showModal();
  }

  function statusMetric(label, item, value, placeholder) {
    return `<div class="day-metric"><span>${label}</span>${item
      ? `<button data-x2-action="record-open" data-id="${escape(item.id)}"><strong>${escape(value)}</strong><small>查看记录 ›</small></button>`
      : `<button data-today-capture="${escape(placeholder)}"><strong>未记录</strong><small>补记 ›</small></button>`}</div>`;
  }

  let summaryFilter = 'all';
  let summaryDate = '';
  let summarySpace = '';

  function shiftDay(value, offset) {
    const day = new Date(value + 'T12:00:00');
    day.setDate(day.getDate() + offset);
    return root.XuchengV31Core.day(day);
  }

  function today() {
    const now = new Date();
    const date = root.XuchengV31Core.day(now);
    const items = currentItems();
    const { focus, waiting, sleep, energy, summary: todaySummary } = dayOverview(items, date, completionDate);
    if (summarySpace !== activeSpaceId) {
      summarySpace = activeSpaceId;
      summaryDate = '';
      summaryFilter = 'all';
    }
    const selected = summaryDate || date;
    const summary = selected === date ? todaySummary : dayOverview(items, selected, completionDate).summary;
    const visible = summary.filter(entry => summaryFilter === 'all' ||
      (summaryFilter === 'done' ? entry.completed : entry.group === summaryFilter && !entry.completed));
    const counts = summary.reduce((result, entry) => {
      if (entry.completed) result.done++;
      else if (entry.group === 'plan') result.planned++;
      else result.recorded++;
      return result;
    }, { done: 0, planned: 0, recorded: 0 });
    const dateText = now.toLocaleDateString('zh-CN', { month: 'long', day: 'numeric', weekday: 'long' });
    return frame('今日', `<div class="day-layout">
      <section class="day-section day-priority"><div class="workspace-section-heading"><h2>今日待办</h2><button data-view="inbox">全部待办 ›</button></div>
        ${focus.slice(0, 3).map((item, index) => taskRow(item, date, index === 0)).join('') || '<p class="workspace-empty">今天没有重点待办。</p>'}
        ${focus.length > 3 ? `<p class="workspace-empty">其余 ${focus.length - 3} 项可在全部待办查看</p>` : ''}
      </section>
      <section class="day-section day-review"><div class="workspace-section-heading"><h2>状态检视</h2><button data-view="body">健康 ›</button></div>
        <div class="day-metrics">
          ${statusMetric('睡眠', sleep, sleep ? sleep.metadata.sleepHours + ' 小时' : '', '睡了 ')}
          ${statusMetric('精力', energy, energy ? energy.metadata.energy + ' / 10' : '', '精力 ')}
        </div>
        ${waiting.length ? `<details class="day-waiting"><summary>${waiting.length} 项等待回复或条件</summary>
          ${waiting.map(item => taskRow(item, date)).join('')}</details>` : ''}
      </section>
      <section class="day-section day-ledger"><div class="workspace-section-heading"><h2>一日汇总表</h2>
        <button data-view="calendar">日历 ›</button></div>
        <div class="day-date-tools" aria-label="汇总日期">
          <button data-summary-day="previous" aria-label="前一天">‹</button>
          <input id="summaryDate" type="date" value="${escape(selected)}" max="${date}" aria-label="选择汇总日期">
          <button data-summary-day="next" aria-label="后一天" ${selected >= date ? 'disabled' : ''}>›</button>
          ${selected !== date ? '<button data-summary-day="today">回到今天</button>' : ''}
        </div>
        <p class="day-counts">${counts.planned} 项安排 · ${counts.done} 项办结 · ${counts.recorded} 条记录</p>
        <div class="day-filters" aria-label="汇总筛选">${[['all','全部'],['plan','安排'],['done','办结'],['record','记录']].map(([key,label]) =>
          `<button data-today-filter="${key}" aria-pressed="${summaryFilter === key}">${label}</button>`).join('')}</div>
        ${[['有时间', visible.filter(entry => entry.time)], ['未指定时间', visible.filter(entry => !entry.time)]]
          .filter(([, rows]) => rows.length)
          .map(([label, rows]) => `<section class="day-ledger-group" aria-label="${label}"><h3>${label}</h3>
            ${rows.map(({ item, completed, time, group }) => `<div class="day-ledger-row"><span>${escape(time || '—')}</span>
              ${recordLink(item)}<small>${completed ? '已办结' : item.done ? '安排' : item.metadata?.todayWaiting ? '等待' : item.type === 'event' ? '日程' : group === 'plan' ? '待办' : '记录'}</small></div>`).join('')}</section>`).join('')
          || '<p class="workspace-empty">这一天暂时没有这类事项。</p>'}
      </section></div>`, dateText);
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

  let updating = false;
  document.addEventListener('click', async event => {
    const taskDetail = event.target.closest('[data-today-task]');
    if (taskDetail && vault) {
      const item = currentItems().find(record => record.id === taskDetail.dataset.todayTask);
      if (item) showTask(item);
      return;
    }
    const taskDialog = document.querySelector('#todayTaskDialog');
    if (event.target.closest('#todayTaskDialog .day-actions button')) taskDialog.close();
    const dateButton = event.target.closest('[data-summary-day]');
    if (dateButton && vault) {
      const current = root.XuchengV31Core.day(new Date());
      const direction = dateButton.dataset.summaryDay;
      summaryDate = direction === 'today' ? '' : shiftDay(summaryDate || current, direction === 'previous' ? -1 : 1);
      if (summaryDate >= current) summaryDate = '';
      root.render();
      document.querySelector('#summaryDate')?.focus({ preventScroll: true });
      return;
    }
    const filter = event.target.closest('[data-today-filter]');
    if (filter) {
      summaryFilter = filter.dataset.todayFilter;
      root.render();
      document.querySelector('[data-today-filter="' + summaryFilter + '"]')?.focus({ preventScroll: true });
      return;
    }
    const capture = event.target.closest('[data-today-capture]');
    if (capture) {
      root.openQuick('body', 'note', capture.dataset.todayCapture);
      return;
    }
    const button = event.target.closest('[data-today-state]');
    if (!button || updating || !vault) return;
    const owner = vault;
    const item = currentItems().find(record => record.id === button.dataset.id);
    if (!item || item.done || !task(item)) return;
    const previous = item.metadata;
    const key = button.dataset.todayState === 'pin' ? 'todayPinned' : 'todayWaiting';
    item.metadata = { ...previous, [key]: !previous?.[key] };
    updating = true;
    button.disabled = true;
    try {
      await root.persist();
    } catch (error) {
      item.metadata = previous;
      root.toast('未能保存待办状态，请重试');
    } finally {
      updating = false;
      if (vault === owner) root.render();
    }
  });

  document.addEventListener('change', event => {
    if (event.target.id !== 'summaryDate' || !vault) return;
    const current = root.XuchengV31Core.day(new Date());
    const selected = event.target.value;
    summaryDate = selected && selected < current ? selected : '';
    root.render();
    document.querySelector('#summaryDate')?.focus({ preventScroll: true });
  });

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

  root.XuchengWorkspace = Object.freeze({ agenda, dayOverview, today, life, privateLibrary, spaceControl });
})(window);
