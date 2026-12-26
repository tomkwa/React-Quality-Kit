import { useState, type ReactElement } from 'react'
import { useRouter } from '@tanstack/react-router'
import { Button } from '@/components/ui/button'
import { Dialog } from '@/components/ui/dialog'
import { useUnfinished } from '@/queries/useSave'
import { Action, colors, Sign } from './SaveMessage'

type Places = Record<string, (id: string) => string | ReactElement>

export function Unfinished({ places }: { places: Places }) {
  const { history } = useRouter()
  const unfinished = useUnfinished()
  const [opened, setOpened] = useState<typeof unfinished>([])
  const close = () => setOpened([])
  const placeOf = ({ name, isSent, text }: (typeof opened)[number]) => {
    const [id = '', action = ''] = name.split('/').slice(-2)
    const place = places[`${name.split('/').slice(0, -2).join('/')}/${action}`]?.(id)
    if (typeof place === 'object') return place
    const go = () => {
      close()
      if (place) history.push(place)
    }
    return (
      <div className="flex items-center justify-between gap-4">
        <p className="min-w-0 truncate">
          {isSent ? 'Nie wiemy, czy zapisano' : 'Nie zapisano'}: „{text}”
        </p>
        {place && <Action onClick={go}>Przejdź</Action>}
      </div>
    )
  }
  return (
    <>
      {unfinished.length > 0 && (
        <Button type="button" variant="outline" onClick={() => setOpened(unfinished)} className={`fixed bottom-20 left-4 z-5 h-11 gap-2 px-4 shadow-lg ${colors.warn}`}>
          <Sign tone="warn" />
          {unfinished.some(({ isSent }) => isSent) ? 'Niepewny zapis' : 'Niezapisany tekst'} · {unfinished.length}
        </Button>
      )}
      <Dialog open={opened.length > 0} onClose={close} title="Niedokończone zapisy" footer={<Action onClick={close}>Zamknij</Action>}>
        <ul className="grid gap-4">
          {opened.map((one) => (
            <li key={one.name}>{placeOf(one)}</li>
          ))}
        </ul>
      </Dialog>
    </>
  )
}
