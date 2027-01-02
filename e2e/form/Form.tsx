import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { useState } from 'react'
import { LanguageSelect } from '@/components/LanguageSelect'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { Combobox } from '@/components/ui/combobox'
import { DayInput } from '@/components/ui/day-input'
import { Field } from '@/components/ui/field'
import { Label } from '@/components/ui/label'
import { NumberInput } from '@/components/ui/number-input'
import { Radio, RadioGroup } from '@/components/ui/radio'
import { Switch } from '@/components/ui/switch'
import { Table } from '@/components/ui/table'
import { useProblem } from '@/components/useProblem'
import { dayIn, daysBetween, readDay } from '@/domain/day'
import { inLanguages } from '@/domain/language'
import { costOf, moneyIn, readPrice, sumMoney } from '@/domain/money'
import { quantityIn, readQuantity, sumQuantities, units, type Unit } from '@/domain/quantity'
import { useLanguage, useTexts } from '@/integrations/language'
import { useToday } from '@/integrations/useToday'

const texts = inLanguages({
  pl: {
    unit: 'Jednostka', units: { piece: 'Sztuki', kilogram: 'Kilogramy', metre: 'Metry' }, quantity: 'Ilość', price: 'Cena jednostkowa', day: 'Dzień dostawy', dayHint: 'Najwcześniej dzisiaj.',
    parcels: 'Paczki', parcel: 'Paczka', weight: 'Waga', change: 'Zmień', allParcels: 'Razem bez paczek, których nikt jeszcze nie zważył', city: 'Miasto', cityHint: 'Zacznij pisać', noCity: 'Nie ma takiego miasta.', past: 'Ten dzień już minął.', gift: 'Zapakuj na prezent', giftHint: 'Bez ceny w środku.', express: 'Dostawa ekspresowa', locked: 'Zablokuj', cost: 'Koszt', twice: 'Dwa razy tyle',
  },
  en: {
    unit: 'Unit', units: { piece: 'Pieces', kilogram: 'Kilograms', metre: 'Metres' }, quantity: 'Quantity', price: 'Unit price', day: 'Delivery day', dayHint: 'Today at the earliest.',
    parcels: 'Parcels', parcel: 'Parcel', weight: 'Weight', change: 'Change', allParcels: 'Total without the parcels that nobody has weighed yet', city: 'City', cityHint: 'Start typing', noCity: 'There is no such city.', past: 'This day has passed.', gift: 'Wrap as a gift', giftHint: 'Without the price inside.', express: 'Express delivery', locked: 'Lock', cost: 'Cost', twice: 'Twice as much',
  },
})

const unitNames = Object.keys(units) as Unit[]

export function Form() {
  const t = useTexts(texts)
  const [isLocked, setIsLocked] = useState(false)
  return (
    <main className="mx-auto grid max-w-3xl gap-6 p-6">
      <LanguageSelect />
      <Label>
        <Switch checked={isLocked} onCheckedChange={setIsLocked} />
        {t.locked}
      </Label>
      <fieldset disabled={isLocked} className="grid gap-6 sm:grid-cols-2">
        <Line />
        <Delivery />
        <CityField />
      </fieldset>
      <Parcels isLocked={isLocked} />
    </main>
  )
}

function Line() {
  const t = useTexts(texts)
  const language = useLanguage()
  const { money, currencySymbol } = moneyIn(language)
  const { quantity: shown, unitSymbol } = quantityIn(language)
  const textOf = useProblem()
  const [unit, setUnit] = useState<Unit>('kilogram')
  const [quantityText, setQuantityText] = useState('')
  const [priceText, setPriceText] = useState('')
  const quantity = readQuantity(quantityText, unit)
  const price = readPrice(priceText, 'PLN')
  const cost = quantity.value && price.value && costOf(price.value, quantity.value)
  const quantities = quantity.value && sumQuantities([quantity.value, quantity.value])
  const costs = cost && sumMoney([cost, cost])
  return (
    <>
      <Field label={t.unit} className="sm:col-span-2">
        <RadioGroup value={unit} onValueChange={setUnit}>
          {unitNames.map((name) => (
            <Label key={name}>
              <Radio value={name} />
              {t.units[name]}
            </Label>
          ))}
        </RadioGroup>
      </Field>
      <Field label={t.quantity} unit={unitSymbol(unit)} error={textOf(quantity.problem)}>
        <NumberInput value={quantityText} onChange={(event) => setQuantityText(event.target.value)} />
      </Field>
      <Field label={t.price} unit={`${currencySymbol('PLN')} / ${unitSymbol(unit)}`} error={textOf(price.problem)}>
        <NumberInput value={priceText} onChange={(event) => setPriceText(event.target.value)} />
      </Field>
      <output aria-label={t.cost}>{cost ? money(cost) : '—'}</output>
      <output aria-label={t.twice}>
        {quantities && costs ? [...quantities.map(shown), ...costs.map(money)].join(', ') : '—'}
      </output>
    </>
  )
}

const parcels = Array.from({ length: 40 }, (_, index) => ({ name: `P-${index + 1}`, quantity: { thousandths: (index + 1) * 250, unit: 'kilogram' as const } }))

function Parcels({ isLocked }: { isLocked: boolean }) {
  const t = useTexts(texts)
  const { quantity } = quantityIn(useLanguage())
  const [chosen, setChosen] = useState<string | null>(null)
  return (
    <Table
      label={t.parcels}
      rows={parcels}
      keyOf={(parcel) => parcel.name}
      columns={[
        { kind: 'name', header: t.parcel, width: 'rest', cell: (parcel) => parcel.name, total: t.allParcels },
        { kind: 'number', header: t.weight, width: 7, cell: (parcel) => quantity(parcel.quantity), total: sumQuantities(parcels.map((parcel) => parcel.quantity))?.map(quantity) },
        {
          kind: 'text', header: t.change, width: 7,
          cell: (parcel) => <Button type="button" variant="outline" disabled={isLocked} aria-pressed={chosen === parcel.name} onClick={() => setChosen(parcel.name)}>{t.change}</Button>,
        },
      ]}
    />
  )
}

type City = { id: string; name: string; detail: string }

const readCities = async (q: string, signal: AbortSignal): Promise<City[]> => (await fetch(`/form-example/cities?${new URLSearchParams({ q })}`, { signal })).json()

function CityField() {
  const t = useTexts(texts)
  const [typed, setTyped] = useState('')
  const [chosen, setChosen] = useState<City | null>(null)
  const isAsked = typed !== '' && chosen === null
  const cities = useQuery({ queryKey: ['cities', typed], queryFn: ({ signal }) => readCities(typed, signal), enabled: isAsked, placeholderData: keepPreviousData })
  const options = (isAsked && cities.data) || []
  return (
    <Field label={t.city}>
      <Combobox
        text={typed}
        placeholder={t.cityHint}
        options={options}
        isStale={cities.isPlaceholderData}
        message={isAsked && cities.data?.length === 0 ? t.noCity : null}
        onTextChange={(next) => {
          setTyped(next)
          setChosen(null)
        }}
        onChoose={(id) => {
          const city = options.find((option) => option.id === id)
          if (!city) return
          setChosen(city)
          setTyped(city.name)
        }}
      />
    </Field>
  )
}

function Delivery() {
  const t = useTexts(texts)
  const { dayAndYear, distance } = dayIn(useLanguage())
  const today = useToday()
  const textOf = useProblem({ past: t.past })
  const [dayText, setDayText] = useState('')
  const [isGift, setIsGift] = useState(false)
  const [isExpress, setIsExpress] = useState(false)
  const { value: day, problem } = readDay(dayText)
  const isPast = day !== null && daysBetween(today, day) < 0
  return (
    <>
      <Field label={t.day} hint={day ? `${dayAndYear(day)}, ${distance(today, day)}` : t.dayHint} error={textOf(isPast ? 'past' : problem)}>
        <DayInput value={dayText} onValueChange={setDayText} />
      </Field>
      <Field label={null} hint={t.giftHint}>
        <Label>
          <Checkbox checked={isGift} onCheckedChange={setIsGift} />
          {t.gift}
        </Label>
      </Field>
      <Label>
        <Switch checked={isExpress} onCheckedChange={setIsExpress} />
        {t.express}
      </Label>
    </>
  )
}
