import { test, expect, type Page } from '@playwright/test'
import { readFile } from 'node:fs/promises'

const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true })
async function create(page: Page, name: string) {
  await button(page, 'Новая привычка').click()
  await page.getByLabel('Название', { exact: true }).fill(name)
  await button(page, 'Сохранить').click()
}

test('migrates a local profile, edits yesterday, protects a streak and opens a day from the map', async ({
  page,
}) => {
  await page.clock.setFixedTime(new Date('2026-03-26T14:00:00Z'))
  await page.goto('/')
  await page.evaluate(() => {
    localStorage.setItem('theme', 'dark')
    localStorage.setItem('mood-2026-03-25', '😊')
    localStorage.setItem(
      'better-data',
      JSON.stringify({
        version: 2,
        settings: { notifications: false, smartReminders: false, reminderTime: '20:00' },
        goals: [],
        habits: [],
      }),
    )
  })
  await page.reload()
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark')
  await button(page, 'Новая привычка').click()
  await page.getByLabel('Название', { exact: true }).fill('Прогулка')
  await page.getByLabel('Начало расписания').fill('2026-03-20')
  await button(page, 'Сохранить').click()
  await page.getByRole('link', { name: 'Календарь' }).click()
  await button(page, '2026-03-25').click()
  await expect(page.locator('.day-detail')).toContainText('😊')
  await button(page, 'Отметить Прогулка').click()
  await button(page, '2026-03-24').click()
  await button(page, 'Заморозить Прогулка').click()
  await button(page, '2026-03-23').click()
  await button(page, 'Отметить Прогулка').click()
  await button(page, '2026-03-27').click()
  await expect(button(page, 'Отметить Прогулка')).toHaveCount(0)
  await page.getByRole('link', { name: 'Аналитика' }).click()
  await expect(page.locator('.year-map a')).toHaveCount(365)
  await button(page, '7 дн.').click()
  await expect(page.locator('.trend > div')).toHaveCount(7)
  await expect(page.locator('.habit-breakdown')).toContainText('Прогулка')
  await button(page, '90 дн.').click()
  await expect(page.locator('.trend > div')).toHaveCount(90)
  await expect(page.locator('.metric-grid')).toContainText('2 дн.')
  await page.locator('.year-map a').last().click()
  await expect(button(page, '2026-03-26')).toHaveAttribute('aria-pressed', 'true')
  await expect(page.locator('.profile')).toContainText('20 XP')
  await page.getByRole('link', { name: 'Цели' }).click()
  await button(page, 'Добавить цель').click()
  await page.getByLabel('Название цели').fill('Марафон')
  await page.getByLabel('Количество выполнений').fill('4')
  await button(page, 'Сохранить').click()
  await page.locator('.goal-map summary').click()
  await expect(page.locator('.goal-map')).toContainText('До следующего этапа: 1')
  await expect(page.locator('.goal-contribution')).toContainText('Прогулка')
  await page.getByRole('link', { name: 'Сегодня' }).click()
  await expect(page.locator('.goal-count')).toContainText('50%')
})

test('loads the full production build offline and keeps quick widget entries', async ({ page, context }) => {
  await page.goto('/')
  await create(page, 'Чтение')
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready
  })
  await context.setOffline(true)
  await page.reload()
  await expect(page.locator('.habit-card')).toContainText('Чтение')
  await page.goto('/#widget')
  await button(page, 'Отметить Чтение').click()
  await page.reload()
  await expect(button(page, 'Отметить Чтение')).toHaveAttribute('aria-pressed', 'true')
  await expect(page.locator('.widget')).toBeVisible()
  await expect(page.locator('.sidebar')).toHaveCount(0)
})

test('edits a mobile profile, validates imports and restores a JSON export', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 740 })
  await page.goto('/')
  await create(page, 'Зарядка')
  await button(page, 'Ещё').click()
  await page.getByRole('link', { name: 'Настройки' }).click()
  await page.getByLabel('Ваше имя').fill('Лена')
  await button(page, 'Сохранить').click()
  const download = page.waitForEvent('download')
  await button(page, 'JSON').click()
  const file = await download
  const backup = await readFile(await file.path())
  expect(JSON.parse(backup.toString()).settings.name).toBe('Лена')
  await page.getByLabel('Ваше имя').fill('Вера')
  await button(page, 'Сохранить').click()
  const input = page.locator('input[type=file]')
  await input.setInputFiles({ name: 'invalid.json', mimeType: 'application/json', buffer: Buffer.from('{}') })
  await expect(page.getByRole('status')).toContainText('Неверный формат')
  await expect(page.getByLabel('Ваше имя')).toHaveValue('Вера')
  await input.setInputFiles({ name: 'valid.json', mimeType: 'application/json', buffer: backup })
  await button(page, 'Заменить данные').click()
  await expect(page.getByLabel('Ваше имя')).toHaveValue('Лена')
  for (const route of ['today', 'settings', 'calendar', 'habits', 'analytics', 'goals', 'achievements']) {
    await page.goto('/#' + route)
    await expect(page.locator('.mobile-nav')).toBeVisible()
    await expect
      .poll(() => page.evaluate(() => document.documentElement.scrollWidth))
      .toBeLessThanOrEqual(360)
  }
})

test('uses browser notifications once for unfinished plans', async ({ page, context }) => {
  await context.grantPermissions(['notifications'])
  await page.goto('/')
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready
  })
  await create(page, 'Языки')
  await page.goto('/#settings')
  await page.getByLabel('Время напоминания').fill('00:00')
  await page.getByRole('switch', { name: 'Напоминания' }).click()
  await expect.poll(() => page.evaluate(() => localStorage.getItem('better-last-sent'))).toBeTruthy()
  const notifications = await page.evaluate(async () =>
    (await (await navigator.serviceWorker.ready).getNotifications()).map((n) => n.body),
  )
  expect(notifications).toEqual(['Осталось привычек на сегодня — 1'])
})

test('syncs two devices, combines independent marks and preserves conflicting versions and racing edits', async ({
  browser,
  page,
  context,
}) => {
  const other = await browser.newPage()
  const fixed=new Date('2026-03-26T14:00:00Z')
  await page.clock.setFixedTime(fixed)
  await other.clock.setFixedTime(fixed)
  async function connect(device: Page) {
    await device.goto('/#settings')
    await device.getByLabel('Ключ устройства').fill('1'.repeat(64))
    await button(device, 'Подключить').click()
  }
  async function changeValue(device:Page,value:string){
    await button(device,'Изменить значение Бег').click()
    await device.locator('input[name=value]').fill(value)
    await button(device,'Сохранить').click()
  }
  const stored=(device:Page)=>device.evaluate(()=>JSON.parse(localStorage.getItem('better-state-v3')!))
  await page.goto('/')
  await button(page,'Новая привычка').click()
  await page.getByLabel('Название',{exact:true}).fill('Бег')
  await button(page,'Время').click()
  await page.getByLabel('Цель в минутах').fill('20')
  await page.getByLabel('Начало расписания').fill('2026-03-20')
  await button(page,'Сохранить').click()
  await connect(page)
  await expect(page.getByText('Синхронизировано · Версия 1')).toBeVisible()
  await connect(other)
  await button(other, 'Загрузить с сервера').click() // different legacy/initial copies require an explicit choice
  await other.goto('/#today')
  await expect(button(other,'Отметить Бег')).toBeVisible()

  await context.setOffline(true)
  await page.goto('/#today')
  await create(page, 'Плавание')
  await page.goto('/#calendar/2026-03-25')
  await button(page,'Отметить Бег').click()
  await button(other,'+5').click()
  await other.goto('/#settings')
  await expect(other.getByText('Синхронизировано · Версия 2')).toBeVisible()
  await context.setOffline(false)
  await page.goto('/#settings')
  await expect(page.getByText('Синхронизировано · Версия 3')).toBeVisible()
  expect(await page.locator('.conflict').count()).toBe(0)
  const merged=await stored(page)
  expect(merged.data.version).toBe(4)
  expect(merged.data.habits.find((h:any)=>h.title==='Бег').entries.map((e:any)=>[e.date,e.value])).toEqual([['2026-03-25',20],['2026-03-26',5]])
  expect(merged.data.habits.some((h:any)=>h.title==='Плавание')).toBe(true)
  await button(other,'Проверить сейчас').click()
  await expect(other.getByText('Синхронизировано · Версия 3')).toBeVisible()
  await other.goto('/#today')
  await expect(button(other,'Отметить Плавание')).toBeVisible()

  // Different values for the same record must be explicitly resolved.
  await context.setOffline(true)
  await page.goto('/#today')
  await changeValue(page,'10')
  await changeValue(other,'15')
  await other.goto('/#settings')
  await expect(other.getByText('Синхронизировано · Версия 4')).toBeVisible()
  await context.setOffline(false)
  await page.goto('/#settings')
  await expect(page.locator('.conflict')).toContainText('На устройстве привычек — 2')
  const copy = page.waitForEvent('download')
  await button(page, 'Оставить местную копию').click()
  const backup = JSON.parse(await readFile(await (await copy).path(), 'utf8'))
  expect(backup.habits.find((h:any)=>h.title==='Бег').entries.find((e:any)=>e.date==='2026-03-26').value).toBe(15)
  expect(backup.connection).toBeUndefined()
  await expect(page.getByText('Синхронизировано · Версия 5')).toBeVisible()

  // A local edit while a real encrypted PUT is delayed must remain dirty
  // and be sent in the next revision, not be overwritten by its old response.
  let releasePut!:()=>void,seenPut!:()=>void
  const waiting=new Promise<void>(r=>releasePut=r),seen=new Promise<void>(r=>seenPut=r)
  let held=false
  await page.route('**/api/sync',async route=>{
    if(route.request().method()==='PUT'&&!held){held=true;seenPut();await waiting}
    await route.continue()
  })
  await page.goto('/#today')
  await changeValue(page,'12')
  await seen
  await changeValue(page,'20')
  releasePut()
  await page.goto('/#settings')
  await expect(page.getByText('Синхронизировано · Версия 7')).toBeVisible()
  const final=await stored(page)
  expect(final.data.habits.find((h:any)=>h.title==='Бег').entries.find((e:any)=>e.date==='2026-03-26').value).toBe(20)
  await button(other,'Проверить сейчас').click()
  await expect(other.getByText('Синхронизировано · Версия 7')).toBeVisible()

  // Simulate a quota limit that allows one snapshot but not the optional
  // ancestor. New data still saves and syncs, without an ancestor retry loop.
  await page.evaluate(()=>{
    const original=Storage.prototype.setItem
    Storage.prototype.setItem=function(key,value){
      if(key==='better-state-v3'&&JSON.parse(value).connection?.ancestor)throw new DOMException('fixture quota','QuotaExceededError')
      return original.call(this,key,value)
    }
  })
  await page.getByLabel('Ваше имя').fill('Локальный профиль')
  await button(page,'Сохранить').click()
  await expect(page.getByText('Синхронизировано · Версия 8')).toBeVisible()
  const quota=await stored(page)
  expect(quota.data.settings.name).toBe('Локальный профиль')
  expect(quota.connection.ancestor).toBeUndefined()
  expect(quota.connection.ancestorOmitted).toBe(true)
  await other.close()
})

test('supports partial numeric entries, flexible schedules and archive restore', async ({ page }) => {
  await page.clock.setFixedTime(new Date('2026-03-26T14:00:00Z'))
  await page.goto('/')
  await button(page, 'Новая привычка').click()
  await page.getByLabel('Название', { exact: true }).fill('Пробежка')
  await button(page, 'Время').click()
  await page.getByLabel('Цель в минутах').fill('20')
  await button(page, 'За неделю').click()
  await page.getByLabel('Сколько дней в неделю', { exact: false }).fill('2')
  await page.getByLabel('Начало расписания').fill('2026-03-23')
  await button(page, 'Сохранить').click()
  await button(page, '+5').click()
  await expect(page.locator('.habit-card')).toContainText('5 / 20 мин')
  await button(page, 'Изменить значение Пробежка').click()
  await page.locator('input[name=value]').fill('15')
  await button(page, 'Сохранить').click()
  await button(page, '+5').click()
  await expect(page.locator('.habit-card')).toContainText('1 / 2 за неделю')
  await page.goto('/#calendar/2026-03-25')
  await button(page, 'Отметить Пробежка').click()
  await page.goto('/#today')
  await expect(page.locator('.habit-card')).toContainText('2 / 2 за неделю')
  await expect(page.locator('.streak')).toContainText('1 нед.')
  await page.goto('/#habits')
  await button(page, 'Архивировать').click()
  await button(page, 'Архив (1)').click()
  await button(page, 'Восстановить').click()
  await page.goto('/#today')
  await expect(button(page, 'Отметить Пробежка')).toHaveAttribute('aria-pressed', 'true')
})

test('keeps damaged browser data intact', async ({ page }) => {
  await page.goto('/')
  await page.evaluate(() => localStorage.setItem('better-state-v3', '{broken'))
  await page.reload()
  await expect(page.getByRole('alert')).toContainText('Существующая копия не перезаписана')
  expect(await page.evaluate(() => localStorage.getItem('better-state-v3'))).toBe('{broken')
})

test('checks off a habit in the floating window when available', async ({ page }) => {
  await page.goto('/')
  await create(page, 'Растяжка')
  const pip = await page.evaluate(() => 'documentPictureInPicture' in window)
  if (!pip) {
    const popup = page.waitForEvent('popup')
    await button(page, 'Виджет').click()
    await button(await popup, 'Отметить Растяжка').click()
  } else {
    await button(page, 'Виджет').click()
    await expect
      .poll(() =>
        page.evaluate(() => {
          const panel = (window as Window & { documentPictureInPicture: { window: Window | null } })
            .documentPictureInPicture.window
          const check = panel?.document.querySelector<HTMLButtonElement>(
            'button[aria-label="Отметить Растяжка"]',
          )
          if (!check) return false
          check.click()
          return true
        }),
      )
      .toBe(true)
  }
  await expect(button(page, 'Отметить Растяжка')).toHaveAttribute('aria-pressed', 'true')
})
