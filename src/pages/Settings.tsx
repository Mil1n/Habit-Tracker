import { useRef, useState, type ReactNode } from 'react'
import { Bell, Cloud, Download, Moon, ShieldCheck, Sparkles, Upload, UserRound } from 'lucide-react'
import type { AppData, SettingsState } from '../types'
import { csv, download, maxBackupBytes, parseBackup } from '../lib/backup'
import { suggestedTime, experience } from '../lib/analytics'
import type { SyncControls } from '../hooks/useTracker'
import { Modal, Segments, type PageProps } from '../components/ui'

function Row({
  icon,
  title,
  text,
  children,
}: {
  icon: ReactNode
  title: string
  text: string
  children: ReactNode
}) {
  return (
    <div className="setting-row">
      <span>{icon}</span>
      <div>
        <b>{title}</b>
        <small>{text}</small>
      </div>
      {children}
    </div>
  )
}
function Toggle({ title, on, toggle }: { title: string; on: boolean; toggle: () => void }) {
  return (
    <button
      role="switch"
      aria-checked={on}
      aria-label={title}
      className={'toggle ' + (on ? 'on' : '')}
      onClick={toggle}
    >
      <i />
    </button>
  )
}

type SettingsProps = PageProps & { sync: SyncControls; reminders: { enabled: boolean; toggle: () => void } }
export function Settings(props: SettingsProps) {
  const { data, update, today, reminders, notify } = props
  const settings = data.settings
  const patch = (p: Partial<SettingsState>) => update((d) => ({ ...d, settings: { ...d.settings, ...p } }))
  const suggestion = suggestedTime(data.habits, today)
  return (
    <div className="settings-grid">
      <section className="page-card">
        <h2>Профиль</h2>
        <Row icon={<UserRound />} title="Как к вам обращаться?" text="Имя появится в приветствии">
          <form
            key={settings.name}
            className="inline-fields"
            onSubmit={(e) => {
              e.preventDefault()
              if (patch({ name: String(new FormData(e.currentTarget).get('name')).trim() }))
                notify('Профиль сохранён')
            }}
          >
            <input
              name="name"
              aria-label="Ваше имя"
              maxLength={40}
              placeholder="Ваше имя"
              defaultValue={settings.name}
            />
            <button className="soft">Сохранить</button>
          </form>
        </Row>
        <Row icon={<Moon />} title="Тема" text="Для любого времени суток">
          <Segments
            items={[
              ['light', 'Светлая'],
              ['dark', 'Тёмная'],
            ]}
            value={settings.theme}
            change={(theme) => patch({ theme })}
          />
        </Row>
      </section>
      <section className="page-card">
        <h2>Напоминания</h2>
        <Row
          icon={<Bell />}
          title="Уведомления на этом устройстве"
          text="Один раз в день, если остались планы. Держите приложение открытым."
        >
          <Toggle title="Напоминания" on={reminders.enabled} toggle={reminders.toggle} />
        </Row>
        <Row icon={<Bell />} title="Время напоминания" text="По местному времени">
          <input
            type="time"
            aria-label="Время напоминания"
            value={settings.reminderTime}
            onChange={(e) => {
              if (e.target.value) patch({ reminderTime: e.target.value })
            }}
          />
        </Row>
        <Row
          icon={<Sparkles />}
          title="Подобрать время"
          text="Предложение по последним отметкам. Время меняется только с вашего согласия."
        >
          <Toggle
            title="Подобрать время"
            on={settings.smartReminders}
            toggle={() => patch({ smartReminders: !settings.smartReminders })}
          />
        </Row>
        {settings.smartReminders &&
          (suggestion ? (
            <button className="soft" onClick={() => patch({ reminderTime: suggestion })}>
              Напоминать в {suggestion}
            </button>
          ) : (
            <p className="muted">
              Нужно хотя бы три выполнения за последние 28 дней, отмеченных в тот же день.
            </p>
          ))}
      </section>
      <Backups {...props} />
      <CloudSettings {...props} />
    </div>
  )
}

function Backups({ data, update, notify, sync }: SettingsProps) {
  const input = useRef<HTMLInputElement>(null)
  const [replacement, setReplacement] = useState<AppData>()
  async function read(file: File) {
    if (file.size > maxBackupBytes) return notify('Файл больше 3 МБ')
    try {
      setReplacement(parseBackup(await file.text()))
    } catch {
      notify('Неверный формат резервной копии. Данные не изменены')
    }
  }
  return (
    <section className="page-card">
      <h2>Ваши данные</h2>
      <Row
        icon={<ShieldCheck />}
        title="Резервная копия"
        text="JSON содержит профиль, цели, настройки и историю без ключа синхронизации. CSV подходит для таблиц."
      >
        <span className="status-pill">Привычки · {data.habits.length}</span>
      </Row>
      <div className="export-row">
        <button className="soft" onClick={() => download(JSON.stringify(data), 'json')}>
          <Download size={16} />
          JSON
        </button>
        <button className="soft" onClick={() => download(csv(data), 'csv')}>
          <Download size={16} />
          CSV
        </button>
        <button className="soft" onClick={() => input.current?.click()}>
          <Upload size={16} />
          Импорт JSON
        </button>
        <input
          type="file"
          ref={input}
          hidden
          accept=".json,application/json"
          onChange={(e) => {
            const file = e.target.files?.[0]
            if (file) void read(file)
            e.target.value = ''
          }}
        />
      </div>
      {replacement && (
        <Modal title="Восстановить данные?" close={() => setReplacement(undefined)}>
          <p>
            Привычек в копии — {replacement.habits.length}, выполнений —{' '}
            {experience(replacement.habits).total}. Приложение скачает текущую копию перед заменой.
          </p>
          {sync.connection && <p>Изменения попадут и на другие подключённые устройства.</p>}
          <div className="modal-actions">
            <button className="cancel" onClick={() => setReplacement(undefined)}>
              Отмена
            </button>
            <button
              className="new"
              onClick={() => {
                download(JSON.stringify(data), 'json', 'better-before-import')
                if (update(() => replacement)) notify('Данные восстановлены')
                setReplacement(undefined)
              }}
            >
              Заменить данные
            </button>
          </div>
        </Modal>
      )}
    </section>
  )
}

function CloudSettings({ data, sync }: SettingsProps) {
  const { connection, conflict } = sync
  return (
    <section className="page-card">
      <h2>Синхронизация</h2>
      <Row
        icon={<Cloud />}
        title={connection ? 'Хранилище на сервере' : 'Только на этом устройстве'}
        text={connection ? sync.status : 'Нужен собственный сервер better. Инструкция есть в README проекта.'}
      >
        {connection && (
          <button className="soft" disabled={!!conflict} onClick={sync.run}>
            Проверить сейчас
          </button>
        )}
      </Row>
      {!connection ? (
        <form
          onSubmit={(e) => {
            e.preventDefault()
            sync.connect(String(new FormData(e.currentTarget).get('key')).trim())
          }}
        >
          <p className="hint">
            Данные шифруются перед отправкой. Ключ и последняя подтверждённая копия сохраняются в этом браузере. Обновите приложение на всех устройствах до подключения: новые снимки версии 4 не читаются старым клиентом. Вводите ключ только на своём устройстве.
          </p>
          <div className="inline-fields">
            <input
              name="key"
              type="password"
              autoComplete="off"
              placeholder="Ключ устройства"
              aria-label="Ключ устройства"
              pattern="[0-9a-f]{64}"
              required
            />
            <button className="soft">Подключить</button>
          </div>
        </form>
      ) : (
        <>
          {conflict ? (
            <div className="conflict">
              <h3>Какую копию оставить на всех устройствах?</h3>
              <p>Общий исходный снимок отсутствует или обнаружены несовместимые изменения. Вторая копия скачается в JSON перед заменой. Автоматическая отправка приостановлена.</p>
              <p>
                На устройстве привычек — {data.habits.length}, выполнений — {experience(data.habits).total}.
                На сервере привычек — {conflict.data.habits.length}, выполнений —{' '}
                {experience(conflict.data.habits).total}.
              </p>
              <div className="export-row">
                <button className="soft" onClick={() => sync.resolve('remote')}>
                  Загрузить с сервера
                </button>
                <button className="soft" onClick={() => sync.resolve('local')}>
                  Оставить местную копию
                </button>
              </div>
            </div>
          ) : (
            <p className="hint">
              {connection.dirty ? 'Изменения ожидают отправки' : 'Синхронизировано'} · Версия{' '}
              {connection.revision}
            </p>
          )}
          <p className="hint">Независимые отметки и записи объединяются по общей подтверждённой копии. При конфликте потребуется выбор. Если копия не помещается в хранилище браузера, используется ручной выбор; локальные изменения сохраняются.</p>
          <button className="soft" onClick={() => sync.connect()}>
            Отключить и забыть ключ
          </button>
        </>
      )}
    </section>
  )
}
