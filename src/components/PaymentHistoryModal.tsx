import { useMemo, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { format } from 'date-fns'
import { es } from 'date-fns/locale'
import { Search, History } from 'lucide-react'
import { supabase } from '../lib/supabase'
import { formatCOPPlain, normalizeCOP } from '../lib/money'
import { formatMonthYearShort } from '../lib/rotation'
import { Modal } from './ui/Modal'
import { Skeleton } from './ui/Skeleton'
import { Button } from './ui/Button'

interface FullPaymentHistoryRow {
  id: string
  amount_paid: number
  payment_date: string | null
  method: string | null
  charges: {
    month: number | null
    year: number | null
    platforms: { name: string } | null
    members: { name: string } | null
  } | null
}

interface PaymentHistoryModalProps {
  isOpen: boolean
  onClose: () => void
}

const PAGE_SIZE = 20

/**
 * Modal de historial completo de pagos registrados con filtros por búsqueda y período.
 */
export const PaymentHistoryModal = ({ isOpen, onClose }: PaymentHistoryModalProps) => {
  const [searchTerm, setSearchTerm] = useState('')
  const [selectedPeriod, setSelectedPeriod] = useState<string>('all')
  const [visibleLimit, setVisibleLimit] = useState(PAGE_SIZE)

  const { data: rows = [], isLoading } = useQuery({
    queryKey: ['payment_history', 'full'],
    enabled: isOpen,
    queryFn: async () => {
      const { data, error } = await supabase
        .from('payment_history')
        .select('id, amount_paid, payment_date, method, charges(month, year, platforms(name), members(name))')
        .order('payment_date', { ascending: false })
        .limit(500)
      if (error) throw error
      return (data ?? []) as unknown as FullPaymentHistoryRow[]
    },
  })

  const availablePeriods = useMemo(() => {
    const map = new Map<string, { month: number; year: number; label: string }>()
    for (const row of rows) {
      const m = row.charges?.month
      const y = row.charges?.year
      if (!m || !y) continue
      const key = `${y}-${String(m).padStart(2, '0')}`
      if (!map.has(key)) {
        map.set(key, { month: m, year: y, label: formatMonthYearShort(m, y) })
      }
    }
    return Array.from(map.entries())
      .sort(([a], [b]) => b.localeCompare(a))
      .map(([key, info]) => ({ key, label: info.label }))
  }, [rows])

  const filteredRows = useMemo(() => {
    const q = searchTerm.trim().toLowerCase()
    return rows.filter((row) => {
      if (selectedPeriod !== 'all') {
        const m = row.charges?.month
        const y = row.charges?.year
        const key = m && y ? `${y}-${String(m).padStart(2, '0')}` : ''
        if (key !== selectedPeriod) return false
      }
      if (!q) return true
      const member = row.charges?.members?.name?.toLowerCase() ?? ''
      const platform = row.charges?.platforms?.name?.toLowerCase() ?? ''
      return member.includes(q) || platform.includes(q)
    })
  }, [rows, searchTerm, selectedPeriod])

  const totalFiltered = useMemo(
    () => filteredRows.reduce((sum, r) => sum + normalizeCOP(Number(r.amount_paid)), 0),
    [filteredRows],
  )

  const visibleRows = filteredRows.slice(0, visibleLimit)

  return (
    <Modal isOpen={isOpen} onClose={onClose} title="Historial completo de pagos" size="lg">
      <div className="space-y-4">
        {/* Filtros */}
        <div className="flex flex-col sm:flex-row gap-2.5">
          <div className="relative flex-1">
            <Search size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => {
                setSearchTerm(e.target.value)
                setVisibleLimit(PAGE_SIZE)
              }}
              placeholder="Buscar miembro o plataforma..."
              className="w-full h-11 pl-10 pr-3.5 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#181b27] text-sm text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-500/40"
            />
          </div>

          <select
            value={selectedPeriod}
            onChange={(e) => {
              setSelectedPeriod(e.target.value)
              setVisibleLimit(PAGE_SIZE)
            }}
            aria-label="Filtrar por mes"
            className="h-11 px-3.5 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#181b27] text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500/40"
          >
            <option value="all">Todos los períodos</option>
            {availablePeriods.map((p) => (
              <option key={p.key} value={p.key}>
                {p.label}
              </option>
            ))}
          </select>
        </div>

        {/* Resumen filtrado */}
        <div className="flex items-center justify-between px-4 py-2.5 rounded-xl bg-slate-50 dark:bg-white/[0.03] border border-slate-200/80 dark:border-white/8 text-xs">
          <span className="text-slate-600 dark:text-slate-400">
            {filteredRows.length} pago(s) encontrado(s)
          </span>
          <span className="font-mono tabular-nums font-semibold text-emerald-700 dark:text-emerald-400">
            Total: {formatCOPPlain(totalFiltered)}
          </span>
        </div>

        {/* Lista */}
        {isLoading ? (
          <div className="space-y-2.5">
            {Array.from({ length: 5 }).map((_, i) => (
              <Skeleton key={i} className="h-14 w-full" />
            ))}
          </div>
        ) : visibleRows.length === 0 ? (
          <div className="py-12 text-center space-y-2">
            <History size={28} className="mx-auto text-slate-400" />
            <p className="text-sm text-slate-500 dark:text-slate-400">
              No hay pagos que coincidan con tu búsqueda.
            </p>
          </div>
        ) : (
          <div className="divide-y divide-slate-200 dark:divide-white/8 border border-slate-200 dark:border-white/8 rounded-xl overflow-hidden max-h-[50vh] overflow-y-auto">
            {visibleRows.map((item) => (
              <div
                key={item.id}
                className="px-4 py-3 flex items-center justify-between gap-3 hover:bg-slate-50 dark:hover:bg-white/[0.02] transition-colors"
              >
                <div className="min-w-0">
                  <p className="text-sm font-medium text-slate-900 dark:text-white truncate">
                    {item.charges?.members?.name ?? 'Miembro'}
                  </p>
                  <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                    {item.charges?.platforms?.name ?? 'Suscripción'}
                    {item.charges?.month && item.charges?.year
                      ? ` · ${formatMonthYearShort(item.charges.month, item.charges.year)}`
                      : ''}
                    {item.payment_date
                      ? ` · Pagado ${format(new Date(item.payment_date), 'dd MMM yyyy', { locale: es })}`
                      : ''}
                  </p>
                </div>
                <span className="font-mono tabular-nums text-sm font-semibold text-emerald-700 dark:text-emerald-400 whitespace-nowrap">
                  {formatCOPPlain(normalizeCOP(Number(item.amount_paid)))}
                </span>
              </div>
            ))}
          </div>
        )}

        {filteredRows.length > visibleLimit && (
          <div className="pt-1 text-center">
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={() => setVisibleLimit((prev) => prev + PAGE_SIZE)}
            >
              Ver más ({filteredRows.length - visibleLimit} restantes)
            </Button>
          </div>
        )}
      </div>
    </Modal>
  )
}
