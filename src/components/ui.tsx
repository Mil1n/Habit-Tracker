import { useEffect, useRef, type ReactNode } from 'react'
import { Activity, X } from 'lucide-react'
import type { AppData, Habit, Update } from '../types'

export interface PageProps {
  data: AppData
  today: string
  update: Update
  notify: (text: string) => void
}
export type Edit = (h: Habit) => void

export function Empty({ children }: { children: ReactNode }) {
  return (
    <div className="empty compact-empty">
      <Activity />
      <h3>{children}</h3>
    </div>
  )
}

export function Modal({ title, close, children }: { title: string; close: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const dialog = ref.current!
    dialog.showModal()
    return () => dialog.close()
  }, [])
  return (
    <dialog
      ref={ref}
      className="modal modal-scroll"
      onCancel={close}
      aria-label={title}
      onClick={(e) => {
        if (e.target === ref.current) close()
      }}
    >
      <div className="dialog-body">
        <div className="modal-head">
          <h2>{title}</h2>
          <button className="icon-btn" onClick={close} aria-label="Закрыть">
            <X size={18} />
          </button>
        </div>
        {children}
      </div>
    </dialog>
  )
}

export function Segments<T extends string>({
  items,
  value,
  change,
}: {
  items: readonly (readonly [T, string])[]
  value: T
  change: (v: T) => void
}) {
  return (
    <div className="segments">
      {items.map(([v, label]) => (
        <button
          type="button"
          aria-pressed={value === v}
          className={value === v ? 'selected' : ''}
          key={v}
          onClick={() => change(v)}
        >
          {label}
        </button>
      ))}
    </div>
  )
}

export function Bar({ percent }: { percent: number }) {
  return (
    <div className="bar" role="progressbar" aria-valuenow={percent} aria-label="Прогресс">
      <i style={{ width: percent + '%' }} />
    </div>
  )
}
