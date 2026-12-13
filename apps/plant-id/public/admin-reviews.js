export function startReviews({ $, el, api, jsonOptions, materialLink, maxManualLinks, pageSize }) {
  const subReviewStatus = $('#submission-review-status'),
    subReviewQueue = $('#submission-review-queue');
  const subReviewPrev = $('#submission-review-prev'),
    subReviewNext = $('#submission-review-next');
  let subReviewOffset = 0;
  function submissionReviewLinkRow(value = '', container) {
    const row = el('div', undefined, 'material-link-row');
    const input = el('input');
    input.name = 'link';
    input.type = 'url';
    input.maxLength = 2048;
    input.placeholder = 'https://';
    input.value = value;
    input.setAttribute('aria-label', '来源链接');
    const remove = el('button', '×', 'subtle material-link-remove');
    remove.type = 'button';
    remove.title = '删除此链接';
    remove.setAttribute('aria-label', '删除来源链接');
    remove.onclick = () => {
      if (container.children.length > 1) row.remove();
      else {
        input.value = '';
        input.focus();
      }
    };
    row.append(input, remove);
    return row;
  }
  function fieldBlock(labelText, control) {
    const label = el('label', labelText, 'field');
    label.append(control);
    return label;
  }
  function submissionReviewCard(item) {
    const card = el('form', undefined, 'material-entry review-submission-card');
    const head = el('div', undefined, 'submission-card-head');
    head.append(
      el('h3', item.title),
      el('span', item.hasPublished ? '修改重审（资料库保留旧版）' : '首次上传', 'submission-badge pending'),
    );
    card.append(head);
    card.append(
      el(
        'p',
        '提交者：' + item.username + ' · 更新时间：' + new Date(item.updated).toLocaleString('zh-CN'),
        'muted',
      ),
    );
    const chinese = el('input');
    chinese.name = 'chineseName';
    chinese.maxLength = 150;
    chinese.value = item.chineseName || '';
    const aliases = el('input');
    aliases.name = 'aliases';
    aliases.maxLength = 600;
    aliases.value = (item.aliases || []).join('、');
    const latin = el('input');
    latin.name = 'latinName';
    latin.maxLength = 150;
    latin.value = item.latinName || '';
    const titleInput = el('input');
    titleInput.name = 'title';
    titleInput.maxLength = 150;
    titleInput.required = true;
    titleInput.value = item.title || '';
    const detailInput = el('input');
    detailInput.name = 'sourceDetail';
    detailInput.maxLength = 300;
    detailInput.value = item.sourceDetail || '';
    const noteInput = el('textarea');
    noteInput.name = 'note';
    noteInput.rows = 4;
    noteInput.maxLength = 6000;
    noteInput.value = item.note || '';
    const linksBox = el('div', undefined, 'field material-links-field');
    const linksHead = el('div', undefined, 'material-links-head');
    const addBtn = el('button', '+ 新增链接', 'subtle material-link-add');
    addBtn.type = 'button';
    const linkRows = el('div', undefined, 'material-link-list');
    addBtn.onclick = () => {
      if (linkRows.children.length >= maxManualLinks) return;
      const row = submissionReviewLinkRow('', linkRows);
      linkRows.append(row);
      const linkInput = row.querySelector('input');
      if (linkInput) linkInput.focus();
    };
    const initialLinks = item.links && item.links.length ? item.links : item.link ? [item.link] : [''];
    for (const url of initialLinks) linkRows.append(submissionReviewLinkRow(url || '', linkRows));
    linksHead.append(el('span', '来源链接'), addBtn);
    linksBox.append(linksHead, linkRows);
    card.append(
      fieldBlock('中文正式名', chinese),
      fieldBlock('别名', aliases),
      fieldBlock('拉丁／英文名', latin),
      fieldBlock('资料标题', titleInput),
      fieldBlock('出处说明', detailInput),
      linksBox,
      fieldBlock('资料正文或摘录', noteInput),
    );
    if (item.attachments && item.attachments.length) {
      const filesWrap = el('div', undefined, 'field');
      filesWrap.append(el('span', '已有附件（勾选可移除）'));
      for (const file of item.attachments) {
        const row = el('div', undefined, 'material-edit-attachment');
        const chkLabel = el('label'),
          chk = el('input');
        chk.type = 'checkbox';
        chk.name = 'removeAttachment';
        chk.value = file.id;
        chkLabel.append(chk, ' 移除');
        row.append(materialLink(file.filename, file.file), chkLabel);
        filesWrap.append(row);
      }
      card.append(filesWrap);
    }
    const extraFile = el('input');
    extraFile.name = 'attachment';
    extraFile.type = 'file';
    extraFile.multiple = true;
    card.append(fieldBlock('补充或替换附件（可选）', extraFile));
    const reasonInput = el('textarea');
    reasonInput.name = 'rejectReason';
    reasonInput.rows = 2;
    reasonInput.maxLength = 1000;
    reasonInput.placeholder = '填写审核失败原因（点击「审核失败」时必填，将展示给上传用户）';
    card.append(fieldBlock('审核失败原因（驳回时必填）', reasonInput));
    const actions = el('div', undefined, 'variety-links');
    const approve = el('button', '审核通过', 'button');
    approve.type = 'button';
    const reject = el('button', '审核失败', 'subtle');
    reject.type = 'button';
    const setButtons = (disabled) => {
      approve.disabled = disabled;
      reject.disabled = disabled;
    };
    approve.onclick = async () => {
      const data = new FormData(card);
      if (![chinese, aliases, latin].some((input) => input.value.trim())) {
        subReviewStatus.textContent = '请至少保留一种植物名称。';
        chinese.focus();
        return;
      }
      if (!titleInput.value.trim()) {
        subReviewStatus.textContent = '请填写资料标题。';
        titleInput.focus();
        return;
      }
      const urls = [],
        seen = new Set();
      for (const input of linkRows.querySelectorAll('input[name="link"]')) {
        const raw = input.value.trim();
        if (!raw) continue;
        let url;
        try {
          url = new URL(raw);
        } catch {}
        if (
          !url ||
          !['http:', 'https:'].includes(url.protocol) ||
          url.username ||
          url.password ||
          raw.length > 2048
        ) {
          subReviewStatus.textContent = '请检查来源链接格式。';
          input.focus();
          return;
        }
        if (!seen.has(url.href)) {
          seen.add(url.href);
          urls.push(url.href);
        }
      }
      data.delete('link');
      for (const url of urls) data.append('link', url);
      data.set('id', item.id);
      data.set('decision', 'approve');
      setButtons(true);
      try {
        const result = await api('', { method: 'POST', body: data }, 'submissions');
        await loadSubmissionReviews(
          subReviewOffset,
          result.adminModified
            ? '已修改部分内容并审核通过，已向用户标出修改部分。'
            : '审核通过，资料已写入公开资料库。',
        );
      } catch (error) {
        subReviewStatus.textContent = error.message;
      } finally {
        setButtons(false);
      }
    };
    reject.onclick = async () => {
      const reason = reasonInput.value.trim();
      if (!reason) {
        subReviewStatus.textContent = '请先填写审核失败原因再驳回。';
        reasonInput.focus();
        return;
      }
      setButtons(true);
      try {
        await api(
          '',
          jsonOptions('POST', { id: item.id, decision: 'reject', rejectReason: reason }),
          'submissions',
        );
        await loadSubmissionReviews(subReviewOffset, '已驳回，失败原因已反馈给上传用户。');
      } catch (error) {
        subReviewStatus.textContent = error.message;
      } finally {
        setButtons(false);
      }
    };
    actions.append(approve, reject);
    card.append(actions);
    return card;
  }
  async function loadSubmissionReviews(offset = subReviewOffset, message = '') {
    subReviewPrev.disabled = true;
    subReviewNext.disabled = true;
    try {
      const { items, more } = await api('?offset=' + offset, undefined, 'submissions');
      if (!items.length && offset) return await loadSubmissionReviews(Math.max(0, offset - pageSize), message);
      subReviewOffset = offset;
      subReviewPrev.hidden = !offset;
      subReviewNext.hidden = !more;
      subReviewQueue.replaceChildren(...items.map(submissionReviewCard));
      subReviewStatus.textContent = message || (!items.length ? '暂无待审核的用户上传资料。' : '');
    } catch (error) {
      subReviewStatus.textContent = error.message;
    } finally {
      subReviewPrev.disabled = false;
      subReviewNext.disabled = false;
    }
  }
  subReviewPrev.onclick = () => loadSubmissionReviews(subReviewOffset - pageSize);
  subReviewNext.onclick = () => loadSubmissionReviews(subReviewOffset + pageSize);

  const reviewStatus = $('#review-status'),
    queue = $('#review-queue');
  const reviewPrev = $('#review-prev'),
    reviewNext = $('#review-next');
  let reviewOffset = 0;
  async function loadReviews(offset = reviewOffset, message = '') {
    reviewPrev.disabled = true;
    reviewNext.disabled = true;
    try {
      const { items, more } = await api('?offset=' + offset, undefined, 'material-edits');
      if (!items.length && offset) return await loadReviews(Math.max(0, offset - pageSize), message);
      reviewOffset = offset;
      reviewPrev.hidden = !offset;
      reviewNext.hidden = !more;
      queue.replaceChildren();
      reviewStatus.textContent = message || (!items.length ? '暂无待审核的修改。' : '');
      for (const item of items) {
        const row = el('article', undefined, 'material-entry');
        row.append(el('h2', item.title), el('p', '提交者 ' + item.username, 'muted'), el('p', item.reason));
        for (const [key, title] of [
          ['title', '建议标题'],
          ['note', '建议正文'],
          ['link', '建议来源链接'],
        ]) {
          if (!Object.hasOwn(item.changes, key)) continue;
          const details = el('details');
          details.open = true;
          details.append(el('summary', title), el('p', item.changes[key] || '清空此项'));
          if (item[key]) details.append(el('p', '当前内容：' + item[key], 'muted'));
          row.append(details);
        }
        const actions = el('div', undefined, 'variety-links');
        for (const [decision, label] of [
          ['approve', '批准修改'],
          ['reject', '驳回'],
        ]) {
          const button = el('button', label);
          button.type = 'button';
          button.onclick = async () => {
            for (const action of actions.children) action.disabled = true;
            try {
              await api('', jsonOptions('POST', { id: item.id, decision }), 'material-edits');
              await loadReviews(reviewOffset, decision === 'approve' ? '修改已批准并生效。' : '修改已驳回。');
            } catch (error) {
              reviewStatus.textContent = error.message;
            } finally {
              for (const action of actions.children) action.disabled = false;
            }
          };
          actions.append(button);
        }
        row.append(actions);
        queue.append(row);
      }
    } catch (error) {
      reviewStatus.textContent = error.message;
    } finally {
      reviewPrev.disabled = false;
      reviewNext.disabled = false;
    }
  }
  reviewPrev.onclick = () => loadReviews(reviewOffset - pageSize);
  reviewNext.onclick = () => loadReviews(reviewOffset + pageSize);
  loadSubmissionReviews();
  loadReviews();
}
