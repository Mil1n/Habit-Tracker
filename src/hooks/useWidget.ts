import { useEffect, useState } from 'react'

type PiPWindow = Window & {
  documentPictureInPicture?: {
    requestWindow: (options: { width: number; height: number }) => Promise<Window>
  }
}

export function useWidget(theme: string) {
  const [panel, setPanel] = useState<Window>()
  async function open() {
    if (panel && !panel.closed) return panel.focus()
    const pip = (window as PiPWindow).documentPictureInPicture
    if (!pip) {
      window.open('/#widget', 'better-widget', 'popup,width=410,height=555')
      return
    }
    try {
      const target = await pip.requestWindow({ width: 410, height: 555 })
      document
        .querySelectorAll('link[rel=stylesheet],style')
        .forEach((el) => target.document.head.append(el.cloneNode(true)))
      target.addEventListener('pagehide', () => setPanel(undefined), { once: true })
      target.document.title = 'better.'
      setPanel(target)
    } catch {
      window.location.hash = 'widget'
    }
  }
  useEffect(() => {
    if (panel) panel.document.documentElement.dataset.theme = theme
  }, [theme, panel])
  return { panel, open }
}
