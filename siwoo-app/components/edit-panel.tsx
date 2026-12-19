"use client";

import { useEffect, useId, useRef, useState } from "react";

export default function EditPanel({label,title,children}: {
  label: string;
  title?: string;
  children: React.ReactNode;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const heading = useId();
  const [open,setOpen] = useState(false);

  useEffect(() => {
    const panel = dialog.current;
    if (!open || !panel) return;
    panel.showModal();
    panel.scrollTop = 0;
    function beforeUnload(event: BeforeUnloadEvent) {
      if (panel?.querySelector('[data-dirty="true"],[aria-busy="true"]')) {
        event.preventDefault();
        event.returnValue = "";
      }
    }
    window.addEventListener("beforeunload",beforeUnload);
    return () => window.removeEventListener("beforeunload",beforeUnload);
  },[open]);

  function close() {
    const panel = dialog.current;
    if (!panel || panel.querySelector('[aria-busy="true"]')) return;
    if (panel.querySelector('[data-dirty="true"]') && !window.confirm("저장하지 않은 변경사항을 버릴까요?")) return;
    panel.close();
    setOpen(false);
    trigger.current?.focus({preventScroll:true});
  }

  return <div className="edit-panel">
    <button type="button" ref={trigger} className="edit-trigger" aria-haspopup="dialog"
      aria-label={title ? title+" "+label : label} onClick={() => setOpen(true)}>{label}</button>
    <dialog ref={dialog} className="edit-dialog" aria-labelledby={heading}
      onCancel={event => { event.preventDefault(); close(); }}>
      <div className="edit-toolbar">
        <strong id={heading}>{title ? title+" 편집" : label}</strong>
        <button type="button" onClick={close}>닫기</button>
      </div>
      {open && children}
    </dialog>
  </div>;
}
