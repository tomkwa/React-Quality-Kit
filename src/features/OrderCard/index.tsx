import { Link, linkOptions } from '@tanstack/react-router'
import { BackToList } from '@/components/BackToList'
import { EmptyState } from '@/components/EmptyState'
import { InvoiceText } from '@/components/InvoiceText'
import { LoadProblem } from '@/components/LoadProblem'
import { Notice } from '@/components/Notice'
import { Tab, TabList, TabPanel, Tabs } from '@/components/ui/tabs'
import type { OrderTab } from '@/domain/orderCard'
import { useTexts } from '@/integrations/language'
import { useListedOrder, useOrder } from '@/queries/orders'
import { CancelOrder } from './CancelOrder'
import { HistoryTab } from './HistoryTab'
import { NoteTab } from './NoteTab'
import { texts } from './index.texts'

const linkTo = (orderId: string, tab?: OrderTab) => linkOptions({ to: '/orders/$orderId', params: { orderId }, search: { tab } })

export function OrderCard({ orderId, tab = 'note' }: { orderId: string; tab: OrderTab | undefined }) {
  const t = useTexts(texts)
  const order = useOrder(orderId)
  const isMissing = order.data === null
  return (
    <main className="mx-auto grid max-w-3xl gap-6 p-6">
      <BackToList to="/orders">{t.back}</BackToList>
      <h1 className="text-xl font-semibold wrap-anywhere">{t.title(orderId)}</h1>
      {isMissing ? <NoSuchOrder /> : <Facts orderId={orderId} order={order} />}
      {order.data !== undefined && <CancelOrder orderId={orderId} order={order.data} />}
      <Tabs shown={isMissing ? 'note' : tab}>
        {!isMissing && (
          <TabList label={t.parts}>
            <Tab value="note" link={linkTo(orderId)}>{t.note}</Tab>
            <Tab value="history" link={linkTo(orderId, 'history')}>{t.history}</Tab>
          </TabList>
        )}
        <TabPanel value="note">
          <NoteTab orderId={orderId} order={order.data} />
        </TabPanel>
        <TabPanel value="history">
          <HistoryTab orderId={orderId} />
        </TabPanel>
      </Tabs>
    </main>
  )
}

function Facts({ orderId, order }: { orderId: string; order: ReturnType<typeof useOrder> }) {
  const listed = useListedOrder(orderId)
  const known = order.data ?? listed
  return (
    <>
      {known?.cancelled === null && (
        <p>
          <InvoiceText {...known} />
        </p>
      )}
      <Reading order={order} isListed={listed !== undefined} />
    </>
  )
}

function Reading({ order, isListed }: { order: ReturnType<typeof useOrder>; isListed: boolean }) {
  const t = useTexts(texts)
  if (order.isPending) return <Notice tone="wait">{t.loading}</Notice>
  if (!order.isError) return null
  if (order.data) return <LoadProblem text={t.notRefreshed} query={order} />
  return <LoadProblem text={isListed ? `${t.notLoaded} ${t.fromList}` : t.notLoaded} query={order} />
}

function NoSuchOrder() {
  const t = useTexts(texts)
  return (
    <EmptyState
      kind="noSuchRecord"
      title={t.missing}
      action={
        <Link to="/orders" className="flex min-h-11 items-center underline underline-offset-4">
          {t.toList}
        </Link>
      }
    >
      {t.whyMissing}
    </EmptyState>
  )
}
