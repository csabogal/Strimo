import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Calendar, CheckCircle2 } from 'lucide-react'
import { Modal } from './ui/Modal'
import { Button } from './ui/Button'
import { previewMonthlyCharges } from '../lib/billing'
import { formatCOPPlain } from '../lib/money'

const MONTHS_ES = [
  'Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio',
  'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre',
]

interface GenerateChargesModalProps {
  isOpen: boolean
  onClose: () => void
  isGenerating: boolean
  onConfirm: (month: number, year: number) => Promise<void>
}

export const GenerateChargesModal = ({
  isOpen,
  onClose,
  isGenerating,
  onConfirm,
}: GenerateChargesModalProps) => {
  const now = new Date()
  const [month, setMonth] = useState(now.getMonth() + 1)
  const [year, setYear] = useState(now.getFullYear())

  const { data: preview, isLoading } = useQuery({
    queryKey: ['charges-preview', month, year],
    enabled: isOpen,
    queryFn: () => previewMonthlyCharges(month, year),
  })

  return (
    <Modal isOpen={isOpen} onClose={onClose} title="Generar Cobros Mensuales">
      <div className="space-y-5">
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="mb-1.5 block text-xs font-medium text-slate-600 dark:text-slate-400">
              Mes
            </label>
            <select
              value={month}
              onChange={(e) => setMonth(Number(e.target.value))}
              className="flex h-11 min-h-[44px] w-full rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#181b27] px-3 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500/40"
            >
              {MONTHS_ES.map((label, idx) => (
                <option key={label} value={idx + 1}>
                  {label}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-medium text-slate-600 dark:text-slate-400">
              Año
            </label>
            <select
              value={year}
              onChange={(e) => setYear(Number(e.target.value))}
              className="flex h-11 min-h-[44px] w-full rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#181b27] px-3 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500/40 font-mono"
            >
              {[now.getFullYear() - 1, now.getFullYear(), now.getFullYear() + 1].map((y) => (
                <option key={y} value={y}>
                  {y}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-white/[0.02] p-4">
          {isLoading ? (
            <p className="text-sm text-slate-500 dark:text-slate-400">Calculando vista previa...</p>
          ) : preview ? (
            <div className="space-y-3">
              <div className="flex items-center justify-between text-sm">
                <span className="flex items-center gap-2 text-slate-600 dark:text-slate-300 font-medium">
                  <Calendar size={15} className="text-indigo-600 dark:text-indigo-400" />
                  Cobros nuevos a crear
                </span>
                <span className="font-mono tabular-nums font-semibold text-slate-900 dark:text-white">
                  {preview.toCreate.length} ({formatCOPPlain(preview.totalAmount)})
                </span>
              </div>

              {preview.skippedExistingCount > 0 && (
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {preview.skippedExistingCount} cobro(s) ya existen para este periodo y se omitirán automáticamente.
                </p>
              )}

              {preview.toCreate.length > 0 ? (
                <div className="max-h-52 overflow-y-auto divide-y divide-slate-200 dark:divide-white/8 border-t border-slate-200 dark:border-white/8 pt-2">
                  {preview.toCreate.map((item) => (
                    <div
                      key={`${item.platformId}-${item.memberId}`}
                      className="py-2 flex items-center justify-between gap-3 text-xs sm:text-sm"
                    >
                      <div className="min-w-0">
                        <p className="font-medium text-slate-900 dark:text-white truncate">
                          {item.memberName}
                        </p>
                        <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                          {item.platformName} · {item.strategy === 'rotation' ? 'Rotación' : 'Equitativo'}
                        </p>
                      </div>
                      <span className="font-mono tabular-nums font-semibold text-slate-900 dark:text-white whitespace-nowrap">
                        {formatCOPPlain(item.amount)}
                      </span>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="flex items-center gap-2 text-xs text-emerald-700 dark:text-emerald-400 pt-1">
                  <CheckCircle2 size={15} />
                  <span>Todos los cobros de {MONTHS_ES[month - 1]} {year} ya fueron generados.</span>
                </div>
              )}
            </div>
          ) : null}
        </div>

        <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-3">
          <Button type="button" variant="ghost" onClick={onClose} disabled={isGenerating}>
            Cancelar
          </Button>
          <Button
            type="button"
            onClick={() => void onConfirm(month, year)}
            isLoading={isGenerating}
            disabled={!preview || preview.toCreate.length === 0}
          >
            Generar {preview?.toCreate.length ? `(${preview.toCreate.length})` : ''}
          </Button>
        </div>
      </div>
    </Modal>
  )
}
