"use strict";

const editor = document.querySelector("#editor");
let draft = null;

function newValues(actionId, object) {
  const action = actions[actionId];
  return {
    title: "", object: object ?? action.objects[0][0], intent: "enabled",
    trigger: defaultTrigger(action.triggers[0]),
    params: Object.fromEntries(action.fields.map((field) => [field.key, field.default])),
  };
}

function openEditor(options = {}) {
  if (readOnly()) return;
  const plan = options.plan;
  const action = plan?.action ?? options.action ?? "tasks.remind";
  draft = {
    action, mode: options.action ? "source" : "action", options, planId: plan?.id,
    baseRevision: plan?.revision, baseline: plan?.trigger, values: plan ? {
      title: plan.title, object: plan.object, intent: plan.intent,
      trigger: structuredClone(plan.trigger), params: { ...plan.params },
    } : newValues(action, options.object),
    dirty: false, confirmed: false, preview: null, busy: false, pending: null, error: "", conflict: false,
  };
  drawEditor();
  editor.showModal();
}

function drawEditor(focusName) {
  const action = actions[draft.action];
  const plan = planById(draft.planId);
  const title = plan ? (draft.options.quick ? "快捷改期" : "编辑计划") : (draft.options.label ?? "新建计划");
  const choose = !plan && !draft.options.action;
  const confirm = !plan && action.confirmObject === "drafts";
  const values = draft.values;
  const editorBody = node("div", { class: "dialog-body" });
  if (choose) editorBody.append(chooseAction());
  const target = action.objects.find(([id]) => id === values.object)?.[1];
  const mail = action.confirmObject === "drafts" ? fixtures.drafts[values.object] : null;
  editorBody.append(node("section", { "aria-labelledby": "editor-action-label" },
    node("h2", { id: "editor-action-label" }, "动作与目标"),
    plan || draft.options.object
      ? facts([["动作", action.name], ["目标", target]])
      : formField("object", "目标", selectControl("object", action.objects, values.object)),
    mail ? facts([
      ["账户", mail.account], ["主题", mail.name], ["收件人", mail.recipients],
      ["确认的草稿", `v${plan?.confirmedVersion ?? draftVersion(values.object)}`],
    ]) : null,
    confirm ? node("label", { class: "confirm-check" },
      node("input", { type: "checkbox", id: "confirm-draft", name: "confirm-draft", checked: draft.confirmed }),
      node("span", {}, "确认只发送以上草稿版本及收件人摘要")) : null,
    !plan && !draft.options.object
      ? formField("title", "计划名称", inputControl("title", "text", values.title, { maxlength: "100", placeholder: "留空使用动作或目标名称" }))
      : null,
  ));
  const schedule = node("section", { "aria-labelledby": "editor-schedule-label" },
    node("h2", { id: "editor-schedule-label" }, "排期"),
    plan?.kind !== "builtin" && !draft.options.quick
      ? formField("kind", "触发方式", selectControl("kind", action.triggers.map((key) => [key, triggerNames[key]]), values.trigger.kind))
      : null,
    triggerInputs(plan),
  );
  if (values.trigger.kind === "once" || values.trigger.kind === "calendar" || values.trigger.kind === "cron") {
    schedule.append(node("small", {}, `工作台时区 · ${zone}`));
  }
  editorBody.append(schedule);
  if (plan?.kind !== "builtin" && !draft.options.quick && action.fields.length) {
    editorBody.append(node("section", {}, node("h2", {}, "动作参数"),
      node("div", { class: "field-row" }, action.fields.map(parameterField))));
  }
  if (!plan) editorBody.append(formField("intent", "保存为",
    selectControl("intent", [["enabled", "启用"], ["paused", "先暂停"]], values.intent)));
  if (draft.conflict) editorBody.append(conflictPanel(plan));
  const error = node("div", { id: "editor-error", role: "alert", class: "banner", "data-tone": "danger", tabindex: "-1", hidden: !draft.error }, draft.error);
  editorBody.append(error);
  if (draft.pending) editorBody.append(banner(`响应丢失。当前意图为 ${draft.pending.id}，可查询原操作。`, "warning"));
  if (draft.preview) editorBody.append(previewPanel(action, target));

  const save = button(draft.busy ? "正在处理…" : draft.pending ? "核对原操作" : "保存计划", {
    id: "save-plan", type: "submit", variant: "primary", disabled: draft.busy || draft.conflict,
  });
  const controls = node("div", { class: "dialog-foot" },
    button("取消", { onClick: requestEditorClose, disabled: draft.busy }),
    draft.pending ? null : button("预览排期", { id: "preview-plan", onClick: showPreview, disabled: draft.busy || draft.conflict }),
    save);
  editor.toggleAttribute("data-busy", draft.busy);
  editor.replaceChildren(dialogTitle("editor-title", title, requestEditorClose, draft.busy),
    node("form", { id: "editor-form", novalidate: "", onSubmit: saveDraft, onInput: readEditorInput, onChange: changeEditorSelection }, editorBody, controls));
  if (draft.busy || draft.pending) {
    for (const control of editorBody.querySelectorAll("input, select, button")) control.disabled = true;
  }
  if (!editor.open) {
    const first = editor.querySelector("select:not(:disabled), input:not(:disabled)") ?? save;
    first.setAttribute("autofocus", "");
  } else if (focusName) {
    editor.querySelector(`#${focusName}`)?.focus({ preventScroll: true });
  }
}

function chooseAction() {
  const choices = Object.entries(actions)
    .filter(([, action]) => action.creatable && (action.plugin !== "mail" || mailAvailable()))
    .map(([id, action]) => [id, `${action.name} · ${sourceNames[action.plugin]}`]);
  return node("section", { "aria-label": "选择创建方式" },
    node("div", { class: "filter-choice editor-kind", role: "group", "aria-label": "创建方式" },
      button("选择动作", { plain: true, "aria-pressed": draft.mode === "action", onClick: () => switchMode("action") }),
      button("从模板创建", { plain: true, "aria-pressed": draft.mode === "template", onClick: () => switchMode("template") })),
    draft.mode === "action"
      ? formField("action", "动作", selectControl("action", choices, draft.action))
      : formField("template", "模板", selectControl("template",
        [["", "请选择模板"], ...Object.entries(templates).map(([id, template]) => [id, template.label])], draft.template ?? "")));
}

function switchMode(mode) {
  draft.mode = mode;
  draft.template = "";
  draft.preview = null;
  drawEditor(mode);
}

function triggerInputs(plan) {
  const trigger = draft.values.trigger;
  if (trigger.kind === "once") return formField("at", "执行时间", inputControl("at", "datetime-local", trigger.at));
  if (trigger.kind === "cron") return formField("expression", "Cron 表达式", inputControl("expression", "text", trigger.expression, { spellcheck: "false", maxlength: "120" }), "例如 0 9 * * 1-5。");
  if (trigger.kind === "interval") {
    const limit = plan?.intervalPolicy;
    const label = limit ? `运行频率（${units[limit.unit]}）` : "间隔数值";
    const number = limit?.values
      ? selectControl("every", limit.values.map((value) => [value, `每 ${value} ${units[limit.unit]}`]), trigger.every)
      : inputControl("every", "number", trigger.every, { min: limit?.min ?? 1, max: limit?.max ?? 10080, step: 1 });
    return node("div", { class: limit ? "" : "field-row" },
      formField("every", label, number, limit ? `当前默认：${scheduleLabel(plan.defaultTrigger)}` : null),
      !limit ? formField("unit", "单位", selectControl("unit", Object.entries(units), trigger.unit)) : null);
  }
  return node("div", { class: "field-row" },
    formField("repeat", "周期", selectControl("repeat", [["daily", "每天"], ["weekly", "每周"], ["monthly", "每月"]], trigger.repeat)),
    formField("time", "时间", inputControl("time", "time", trigger.time)),
    formField("start", "起始日", inputControl("start", "date", trigger.start)),
    trigger.repeat === "weekly" ? formField("day", "星期", selectControl("day", weekdays.map((day, index) => [index, `星期${day}`]), trigger.day))
      : trigger.repeat === "monthly" ? formField("day", "日期", inputControl("day", "number", trigger.day, { min: 1, max: 31 }), "不足该日时取当月最后一天。") : null);
}

function parameterField(field) {
  const name = `param-${field.key}`;
  const value = draft.values.params[field.key] ?? field.default;
  const attrs = field.type === "number" ? { min: field.min, max: field.max, step: 1 } : { maxlength: "180" };
  const control = field.type === "enum"
    ? selectControl(name, field.options, value)
    : inputControl(name, field.type, value, attrs);
  return formField(name, field.label, control);
}

function formField(name, label, control, help) {
  if (help) control.setAttribute("aria-describedby", `${name}-help`);
  return node("div", { class: "form-field" }, node("label", { for: name }, label), control,
    help ? node("small", { id: `${name}-help` }, help) : null,
    node("small", { id: `${name}-error`, class: "error-copy", hidden: true }));
}

function readEditorInput(event) {
  const field = event.target;
  if (!field.name || draft.busy || draft.pending) return;
  const name = field.name;
  if (["action", "template", "kind", "repeat", "object"].includes(name)) return;
  const raw = field.value;
  if (name === "confirm-draft") draft.confirmed = field.checked;
  else if (name.startsWith("param-")) {
    draft.values.params[name.slice(6)] = field.type === "number" ? field.valueAsNumber : raw;
  } else if (["at", "unit", "every", "day", "start", "time", "expression"].includes(name)) {
    draft.values.trigger[name] = ["every", "day"].includes(name) ? (raw ? Number(raw) : NaN) : raw;
  } else draft.values[name] = raw;
  draft.dirty = true;
  const error = document.getElementById(`${name}-error`);
  if (error) error.hidden = true;
  field.removeAttribute("aria-invalid");
  const descriptions = field.getAttribute("aria-describedby")?.split(" ").filter((id) => id !== `${name}-error`) ?? [];
  if (descriptions.length) field.setAttribute("aria-describedby", descriptions.join(" "));
  else field.removeAttribute("aria-describedby");
  clearPreview();
}

function changeEditorSelection(event) {
  const { name, value } = event.target;
  if (!["action", "template", "kind", "repeat", "object"].includes(name) || draft.busy || draft.pending) return;
  if (name === "action") {
    draft.action = value;
    draft.values = newValues(value);
    draft.confirmed = false;
  } else if (name === "template") {
    draft.template = value;
    const template = templates[value];
    if (template) {
      draft.action = template.action;
      draft.values = newValues(template.action);
      draft.values.title = template.label;
      Object.assign(draft.values.params, template.params);
      draft.confirmed = false;
    }
  } else if (name === "kind") draft.values.trigger = defaultTrigger(value);
  else if (name === "repeat") Object.assign(draft.values.trigger, { repeat: value, day: 1 });
  else {
    draft.values.object = value;
    draft.confirmed = false;
  }
  draft.dirty = true;
  draft.preview = null;
  draft.error = "";
  drawEditor(name);
}

function clearPreview() {
  draft.preview = null;
  editor.querySelector("#schedule-preview")?.remove();
  draft.error = "";
  document.getElementById("editor-error").hidden = true;
}

function markInvalid(name, message) {
  const control = document.getElementById(name);
  const error = document.getElementById(`${name}-error`);
  if (!control || !error) {
    showEditorError(message);
    control?.focus();
    return false;
  }
  error.textContent = message;
  error.hidden = false;
  control.setAttribute("aria-invalid", "true");
  const described = new Set((control.getAttribute("aria-describedby") ?? "").split(" ").filter(Boolean));
  described.add(error.id);
  control.setAttribute("aria-describedby", [...described].join(" "));
  control.focus();
  return false;
}

function validateDraft({ requireConfirmation = false } = {}) {
  const { values, action: actionId } = draft;
  const action = actions[actionId];
  const plan = planById(draft.planId);
  const trigger = values.trigger;
  if (draft.mode === "template" && !draft.template) return markInvalid("template", "请选择模板。");
  if (readOnly()) return showEditorError("当前 Vault 为只读，无法提交计划。");
  if (action.plugin === "mail" && !mailAvailable()) return showEditorError("Mail 来源不可用，计划未写入。");
  if (plan?.confirmedVersion && plan.confirmedVersion !== draftVersion(plan.object)) {
    return showEditorError("草稿版本已变更。请回到 Mail 确认当前版本。");
  }
  if (!action.triggers.includes(trigger.kind)) return showEditorError("该动作不支持当前触发方式。");
  if (!plan && action.confirmObject && requireConfirmation && !draft.confirmed) {
    return markInvalid("confirm-draft", "请确认草稿版本、账户和收件人摘要。");
  }
  for (const field of action.fields) {
    if (draft.options.quick || plan?.kind === "builtin") continue;
    const value = values.params[field.key];
    if (field.type === "number" && (!Number.isInteger(value) || value < field.min || value > field.max)) {
      return markInvalid(`param-${field.key}`, `请输入 ${field.min}–${field.max} 的整数。`);
    }
    if (field.type === "text" && !value.trim()) return markInvalid(`param-${field.key}`, `请输入${field.label}。`);
  }
  if (trigger.kind === "once" && !(timeValue(trigger.at) > demoNow)) return markInvalid("at", "请选择原型时钟之后的执行时间（2026/12/05 16:00）。");
  if (trigger.kind === "interval") {
    const limit = plan?.intervalPolicy;
    if (!Number.isInteger(trigger.every) || trigger.every < (limit?.min ?? 1) || trigger.every > (limit?.max ?? 10080) ||
        (limit?.values && !limit.values.includes(trigger.every))) return markInvalid("every", "请输入允许范围内的整数频率。");
  }
  if (trigger.kind === "calendar") {
    if (!trigger.time) return markInvalid("time", "请输入时间。");
    if (!trigger.start) return markInvalid("start", "请选择起始日。");
    if (trigger.repeat !== "daily" && (!Number.isInteger(trigger.day) || (trigger.repeat === "monthly" && (trigger.day < 1 || trigger.day > 31)))) {
      return markInvalid("day", "请选择有效的星期或日期。");
    }
  }
  try {
    const times = nextTimes(trigger);
    if (!times.length) return markInvalid("expression", "这个表达式未产生未来时刻。");
    return times;
  } catch {
    return markInvalid("expression", "请输入有效的 Cron 表达式。");
  }
}

function showPreview() {
  const times = validateDraft();
  if (!times) return;
  draft.preview = times;
  drawEditor("preview-plan");
  announce(`已预览 ${times.length} 个未来时刻。`);
}

function previewPanel(action, target) {
  return node("section", { id: "schedule-preview", class: "preview-box", "aria-labelledby": "preview-title" },
    node("h2", { id: "preview-title" }, "未来触发时间"),
    facts([["时区", zone], ["目标", target], ["执行前提", action.preflight], ["错过处理", action.miss]]),
    node("ol", { class: "preview-times" }, draft.preview.map((date) => node("li", {}, node("time", { datetime: new Date(date).toISOString() }, timeLabel(date))))));
}

function showEditorError(message) {
  draft.error = message;
  const element = document.getElementById("editor-error");
  element.textContent = message;
  element.hidden = false;
  element.focus();
  return false;
}

function conflictPanel(plan) {
  return node("section", { class: "conflict-box", "aria-labelledby": "conflict-title" },
    node("h2", { id: "conflict-title", tabindex: "-1" }, "计划已更新"),
    node("p", {}, "当前输入已保留。核对差异后，再决定是否以最新修订提交。"),
    facts([["打开时", `r${draft.baseRevision} · ${scheduleLabel(draft.baseline)}`],
      ["当前版本", `r${plan.revision} · ${scheduleLabel(plan.trigger)}`], ["你的输入", scheduleLabel(draft.values.trigger)]]),
    node("div", { class: "inline" },
      button("继续使用我的输入", { onClick: () => resolveConflict(plan, false) }),
      button("采用当前版本", { onClick: () => resolveConflict(plan, true) })));
}

function resolveConflict(plan, useCurrent) {
  draft.baseRevision = plan.revision;
  draft.baseline = structuredClone(plan.trigger);
  if (useCurrent) draft.values.trigger = structuredClone(plan.trigger);
  draft.conflict = false;
  draft.error = "";
  draft.preview = null;
  drawEditor("preview-plan");
}

function demoConflict(plan) {
  const trigger = plan.trigger;
  if (trigger.kind === "once") plan.trigger = once(timePart(timeValue(trigger.at) + 30 * duration.minutes));
  else if (trigger.kind === "interval") {
    const allowed = plan.intervalPolicy?.values;
    const every = allowed?.find((value) => value !== trigger.every) ?? (trigger.every < (plan.intervalPolicy?.max ?? 10080) ? trigger.every + 1 : trigger.every - 1);
    plan.trigger = interval(every, trigger.unit);
  }
  plan.revision += 1;
}

function writePlan(plan) {
  const { values, action: actionId } = draft;
  const action = actions[actionId];
  if (plan) {
    plan.trigger = structuredClone(values.trigger);
    if (plan.kind === "user" && !draft.options.quick) plan.params = { ...values.params };
    plan.revision += 1;
    return plan;
  }
  const object = action.objects.find(([id]) => id === values.object)?.[1];
  const title = values.title.trim() || `${object} · ${action.name}`;
  const created = initialPlan(`plan-user-${state.nextPlan++}`, title, actionId, values.object, structuredClone(values.trigger), {
    params: { ...values.params }, intent: values.intent, added: true, createdFrom: draft.options.action ? sourceNames[action.plugin] : "自动化中心",
    ...(action.confirmObject ? { confirmedVersion: draftVersion(values.object) } : {}),
  });
  state.plans.unshift(created);
  return created;
}

async function saveDraft(event) {
  event.preventDefault();
  if (draft.busy || draft.conflict) return;
  if (draft.pending) {
    finishEditor(draft.pending.plan, "已核实原操作，同一计划只保存一次。");
    return;
  }
  if (!validateDraft({ requireConfirmation: true })) return;
  const editing = draft;
  draft.busy = true;
  draft.error = "";
  const mode = state.nextWrite;
  state.nextWrite = "normal";
  const intentId = `intent-${state.nextIntent++}`;
  drawEditor("editor-title");
  await new Promise((resolve) => setTimeout(resolve, 230));
  if (editing !== draft) return;
  draft.busy = false;
  const plan = planById(draft.planId);
  if (mode === "conflict" && plan) demoConflict(plan);
  if (plan && plan.revision !== draft.baseRevision) {
    draft.conflict = true;
    drawEditor("conflict-title");
    return;
  }
  if (mode === "failure" || mode === "fixed") {
    drawEditor();
    showEditorError(mode === "fixed"
      ? "整次提交已拒绝。触发单位由模块固定，本次没有变更频率或修订。"
      : "保存失败。已保留输入，请重试。");
    return;
  }
  const written = writePlan(plan);
  if (mode === "uncertain") {
    draft.pending = { id: intentId, plan: written };
    drawEditor("save-plan");
    return;
  }
  finishEditor(written, plan ? "已保存计划" : "已创建用户计划");
}

function finishEditor(plan, message) {
  const { options, planId } = draft;
  editor.close();
  draft = null;
  if (options.quick) refreshView(`quick-${plan.id}`);
  else if (options.action) refreshView(route.view === "tasks" ? "task-add-reminder" : "mail-add-plan");
  else {
    if (!planId) {
      state.filters = { kind: "all", query: "", plugin: "", action: "", status: "" };
      state.page = 1;
    }
    go(`#plans/${plan.id}`, "plan-title");
  }
  announce(message);
}

function requestEditorClose() {
  if (!draft || draft.busy) return;
  if (draft.pending) {
    showEditorError("请先核对原操作，再离开编辑。");
    document.getElementById("save-plan").focus();
    return;
  }
  if (draft.dirty) {
    confirmAction({
      title: "放弃未保存的修改？", content: "返回可继续编辑。放弃后会关闭草稿。",
      confirm: "放弃修改", danger: true, cancel: "继续编辑",
      action: () => {
        const current = planById(draft.planId);
        const stale = current && current.revision !== draft.baseRevision;
        editor.close();
        draft = null;
        if (stale) refreshView(route.view === "center" ? "edit-plan" : `quick-${current.id}`);
      },
    });
    return;
  }
  editor.close();
  draft = null;
}

editor.addEventListener("cancel", (event) => {
  event.preventDefault();
  requestEditorClose();
});
