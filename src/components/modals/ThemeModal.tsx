"use client";

import { Trash2 } from "lucide-react";
import { useState } from "react";
import { useStore } from "@/lib/store/store";
import * as M from "@/lib/store/mutations";
import { Modal } from "../ui/Modal";

export function ThemeModal({ open, onClose, themeId }: { open: boolean; onClose: () => void; themeId?: string }) {
  if (!open) return null;
  return <Inner onClose={onClose} themeId={themeId} />;
}

function Inner({ onClose, themeId }: { onClose: () => void; themeId?: string }) {
  const { data, update, run, setSelectedThemeId, toast } = useStore();
  const theme = data.themes.find((t) => t.id === themeId);
  const [name, setName] = useState(theme?.name ?? "");
  const dup = data.themes.some((t) => t.id !== themeId && t.name === name.trim());

  const submit = () => {
    if (!name.trim() || dup) return;
    if (theme) {
      update((d) => M.renameTheme(d, theme.id, name));
      toast("テーマを更新しました");
    } else {
      const id = run((d) => M.createTheme(d, name));
      setSelectedThemeId(id);
      toast("テーマを作成しました");
    }
    onClose();
  };

  return (
    <Modal
      open
      onClose={onClose}
      title={theme ? "テーマを編集" : "テーマを作成"}
      footer={
        <>
          {theme && (
            <button
              className="btn btn-danger mr-auto"
              onClick={() => {
                if (!confirm(`テーマ「${theme.name}」を削除しますか？\nノーツ自体は削除されず、このテーマとの紐づけだけが外れます。`)) return;
                update((d) => M.deleteTheme(d, theme.id));
                setSelectedThemeId(null);
                onClose();
              }}
            >
              <Trash2 size={14} /> 削除
            </button>
          )}
          <button className="btn" onClick={onClose}>
            キャンセル
          </button>
          <button className="btn btn-primary" disabled={!name.trim() || dup} onClick={submit}>
            {theme ? "保存" : "作成"}
          </button>
        </>
      }
    >
      <form
        onSubmit={(e) => {
          e.preventDefault();
          submit();
        }}
      >
        <label className="label">テーマ名</label>
        <input className="field" autoFocus placeholder="例：英語学習" value={name} onChange={(e) => setName(e.target.value)} maxLength={40} />
        {dup && <p className="mt-1 text-[12px] text-conflict">同じ名前のテーマがあります。</p>}
        <p className="mt-3 text-[12px] text-sub">テーマは衛星軌道グラフの中心になります。一つの教訓を複数のテーマに関連づけることもできます。</p>
      </form>
    </Modal>
  );
}
