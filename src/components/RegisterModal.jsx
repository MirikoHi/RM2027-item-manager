'use client';

import { useId, useState } from 'react';
import { Loader2, UserPlus } from 'lucide-react';
import Modal from './Modal';

export default function RegisterModal({ open, onClose, onRegistered }) {
  const uid = useId();
  const formId = `${uid}-form`;
  const [operator, setOperator] = useState('');
  const [secret, setSecret] = useState('');
  const [inviteCode, setInviteCode] = useState('');
  const [error, setError] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  // 关闭时清空表单，下次打开为空白状态
  const closeModal = () => {
    setOperator('');
    setSecret('');
    setInviteCode('');
    setError('');
    setIsSubmitting(false);
    onClose();
  };

  const handleSubmit = async () => {
    const name = operator.trim();
    if (!name) {
      setError('请填写用户名');
      return;
    }
    if (!secret.trim()) {
      setError('请填写密钥');
      return;
    }
    if (!inviteCode.trim()) {
      setError('请填写邀请码');
      return;
    }

    setIsSubmitting(true);
    setError('');
    try {
      const res = await fetch('/api/auth/register', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ operator: name, secret, inviteCode: inviteCode.trim() }),
      });
      const json = await res.json().catch(() => ({}));
      if (json.success) {
        onRegistered?.(name, secret);
        closeModal();
        return;
      }
      setError(json.message || '注册失败，请重试');
    } catch {
      setError('网络请求失败，请稍后重试');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={closeModal}
      title="注册用户"
      description="注册后即可使用该用户名与密钥执行出入库操作"
      icon={<UserPlus size={18} />}
      size="sm"
      footer={
        <>
          <button type="button" className="btn btn-default" onClick={closeModal} disabled={isSubmitting}>
            取消
          </button>
          <button type="submit" form={formId} className="btn btn-primary" disabled={isSubmitting}>
            {isSubmitting ? <Loader2 size={16} className="animate-spin" /> : <UserPlus size={16} />}
            {isSubmitting ? '注册中' : '确认注册'}
          </button>
        </>
      }
    >
      <form
        id={formId}
        onSubmit={(event) => {
          event.preventDefault();
          if (!isSubmitting) handleSubmit();
        }}
        className="space-y-4"
      >
        <div>
          <label htmlFor={`${uid}-operator`} className="mb-1.5 block text-sm font-medium text-secondary">
            用户名
          </label>
          <input
            id={`${uid}-operator`}
            type="text"
            data-autofocus
            className="input-dark"
            placeholder="例如：张三"
            value={operator}
            onChange={(event) => setOperator(event.target.value)}
            autoComplete="off"
            maxLength={32}
          />
        </div>

        <div>
          <label htmlFor={`${uid}-secret`} className="mb-1.5 block text-sm font-medium text-secondary">
            密钥
          </label>
          <input
            id={`${uid}-secret`}
            type="text"
            className="input-dark"
            placeholder="设置密钥"
            value={secret}
            onChange={(event) => setSecret(event.target.value)}
            autoComplete="off"
          />
        </div>

        <div>
          <label htmlFor={`${uid}-invite`} className="mb-1.5 block text-sm font-medium text-secondary">
            邀请码
          </label>
          <input
            id={`${uid}-invite`}
            type="text"
            className="input-dark font-mono placeholder:font-sans"
            placeholder="请输入邀请码"
            value={inviteCode}
            onChange={(event) => setInviteCode(event.target.value)}
            autoComplete="off"
            spellCheck={false}
          />
        </div>

        {error ? <p className="text-xs text-danger">{error}</p> : null}

        <p className="text-[11px] leading-4 text-muted">
          密钥只以哈希形式保存，忘记密钥无法找回，请妥善保管。
        </p>
      </form>
    </Modal>
  );
}
