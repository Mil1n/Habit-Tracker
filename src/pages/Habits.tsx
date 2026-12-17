import { useState } from 'react'
import { ArrowUpRight, Archive, RotateCcw, Pencil } from 'lucide-react'
import { Empty, Segments, type Edit, type PageProps } from '../components/ui'
import { scheduleLabel } from '../lib/habits'

export function Habits({ data, update, today, edit }: PageProps & { edit: Edit }) {
  const [tab, setTab] = useState('active')
  const archived = tab === 'archive'
  const list = data.habits.filter((h) => !!h.archived === archived)
  return (
    <section className="page-card">
      <div className="toolbar">
        <Segments
          items={[
            ['active', 'Активные'],
            ['archive', 'Архив (' + data.habits.filter((h) => h.archived).length + ')'],
          ]}
          value={tab}
          change={setTab}
        />
      </div>
      {list.length ? (
        list.map((h) => (
          <article className="manage-row" key={h.id}>
            <span className="habit-icon" style={{ background: h.color + '18', color: h.color }}>
              {h.icon === '↗' ? <ArrowUpRight /> : h.icon}
            </span>
            <div>
              <b>{h.title}</b>
              <small>
                {scheduleLabel(h)} · {h.period}
              </small>
            </div>
            <button className="soft" aria-label={'Редактировать ' + h.title} onClick={() => edit(h)}>
              <Pencil size={15} />
              <span>Редактировать</span>
            </button>
            <button
              className="icon-btn"
              onClick={() =>
                update((d) => ({
                  ...d,
                  habits: d.habits.map((item) =>
                    item.id === h.id
                      ? { ...item, archived: !archived, archivedOn: archived ? undefined : today }
                      : item,
                  ),
                }))
              }
              aria-label={archived ? 'Восстановить' : 'Архивировать'}
            >
              {archived ? <RotateCcw size={17} /> : <Archive size={17} />}
            </button>
          </article>
        ))
      ) : (
        <Empty>{archived ? 'Архив пока пуст' : 'Нет активных привычек'}</Empty>
      )}
    </section>
  )
}
