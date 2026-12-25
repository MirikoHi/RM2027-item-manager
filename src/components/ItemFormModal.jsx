'use client';

import { useId } from 'react';
import { Boxes, Check, Loader2, Plus, Sparkles } from 'lucide-react';
import Modal from './Modal';
import QuantityStepper from './QuantityStepper';

function Field({ label, htmlFor, hint, children }) {
  return (
    <div>
      <label htmlFor={htmlFor} className="mb-1.5 block text-sm font-medium text-secondary">
        {label}
      </label>
      {children}
      {hint ? <p className="mt-1 text-[11px] text-muted">{hint}</p> : null}
    </div>
  );
}

export default function ItemFormModal({
  open,
  mode,
  form,
  onChange,
  onClose,
  onSubmit,
  onFetchRemote,
  isFetchingRemote,
  isSubmitting,
}) {
  const uid = useId();
  const formId = `${uid}-form`;
  const isEdit = mode === 'edit';

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={isEdit ? '编辑物料' : '单条物料入库'}
      description={isEdit ? '保存后会覆盖该物料的字段与库存数量' : '录入一条物料，或通过立创编号自动填充'}
      icon={<Boxes size={18} />}
      footer={
        <>
          <button type="button" className="btn btn-default" onClick={onClose} disabled={isSubmitting}>
            取消
          </button>
          <button type="submit" form={formId} className="btn btn-primary" disabled={isSubmitting}>
            {isSubmitting ? (
              <Loader2 size={16} className="animate-spin" />
            ) : isEdit ? (
              <Check size={16} />
            ) : (
              <Plus size={16} />
            )}
            {isSubmitting ? '提交中' : isEdit ? '保存修改' : '确认入库'}
          </button>
        </>
      }
    >
      <form
        id={formId}
        onSubmit={(event) => {
          event.preventDefault();
          if (!isSubmitting) onSubmit();
        }}
        className="space-y-4"
      >
        <div className="rounded-xl border border-[var(--border)] bg-[var(--bg-subtle)] p-3">
          <div className="flex items-center gap-1.5 text-xs font-semibold text-accent">
            <Sparkles size={14} />
            从立创商城自动填充
          </div>
          <div className="mt-2 flex gap-2">
            <input
              type="text"
              data-autofocus
              className="input-dark min-w-0 flex-1 font-mono uppercase placeholder:normal-case placeholder:font-sans"
              placeholder="输入编号，如 C1592"
              value={form.编号}
              onChange={(event) => onChange({ 编号: event.target.value.toUpperCase() })}
              spellCheck={false}
              autoComplete="off"
              aria-label="物料编号"
            />
            <button
              type="button"
              onClick={onFetchRemote}
              disabled={isFetchingRemote || isSubmitting}
              className="btn btn-primary shrink-0"
            >
              {isFetchingRemote ? (
                <Loader2 size={16} className="animate-spin" />
              ) : (
                <Sparkles size={16} />
              )}
              {isFetchingRemote ? '获取中' : '联网获取'}
            </button>
          </div>
          <p className="mt-2 text-[11px] leading-4 text-muted">
            自动填充名称、封装与一级分类，已填写的内容不会被空值覆盖。
          </p>
        </div>

        <Field label="名称" htmlFor={`${uid}-name`}>
          <input
            id={`${uid}-name`}
            type="text"
            className="input-dark"
            placeholder="例如：10kΩ 贴片电阻"
            value={form.名称}
            onChange={(event) => onChange({ 名称: event.target.value })}
            autoComplete="off"
          />
        </Field>

        <div className="grid grid-cols-2 gap-3">
          <Field label="封装" htmlFor={`${uid}-package`}>
            <input
              id={`${uid}-package`}
              type="text"
              className="input-dark font-mono"
              placeholder="例如：0603"
              value={form.封装}
              onChange={(event) => onChange({ 封装: event.target.value })}
              autoComplete="off"
            />
          </Field>
          <Field label="数量" htmlFor={`${uid}-quantity`}>
            <QuantityStepper
              id={`${uid}-quantity`}
              value={form.数量}
              onChange={(value) => onChange({ 数量: value === '' ? '' : Number(value) })}
              min={0}
              label={isEdit ? '库存数量' : '入库数量'}
            />
          </Field>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <Field label="一级分类" htmlFor={`${uid}-category`}>
            <input
              id={`${uid}-category`}
              type="text"
              className="input-dark"
              placeholder="例如：电阻"
              value={form.一级分类}
              onChange={(event) => onChange({ 一级分类: event.target.value })}
              autoComplete="off"
            />
          </Field>
          <Field label="货架" htmlFor={`${uid}-shelf`}>
            <input
              id={`${uid}-shelf`}
              type="text"
              className="input-dark font-mono"
              placeholder="例如：A-3"
              value={form.货架}
              onChange={(event) => onChange({ 货架: event.target.value })}
              autoComplete="off"
            />
          </Field>
        </div>
      </form>
    </Modal>
  );
}
