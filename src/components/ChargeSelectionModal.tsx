import { CheckCircle2, Send } from 'lucide-react'
import { useState } from 'react'
import { format } from 'date-fns'
import { es } from 'date-fns/locale'
import { Modal } from './ui/Modal'
import { Button } from './ui/Button'
import { formatCOPPlain } from '../lib/money'

export interface SelectableCharge {
  id: string
  platform: string
  amount: number
  dueDate: string
}

interface ChargeSelectionModalProps {
  isOpen: boolean
  onClose: () => void
  mode: 'whatsapp' | 'payment'
  memberName: string
  charges: SelectableCharge[]
  isSubmitting?: boolean
  onConfirm: (selectedChargeIds: string[]) => void
}

export const ChargeSelectionModal = ({
  isOpen,
  onClose,
  mode,
  memberName,
  charges,
  isSubmitting = false,
  onConfirm,
}: ChargeSelectionModalProps) => {
  const [selectedIds, setSelectedIds] = useState<Set<string>>(() => new Set(charges.map((c) => c.id)))

  const toggleCharge = (id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  }

  const toggleAll = () => {
    if (selectedIds.size === charges.length) {
      setSelectedIds(new Set())
    } else {
      setSelectedIds(new Set(charges.map((c) => c.id)))
    }
  }

  const selectedCharges = charges.filter((c) => selectedIds.has(c.id))
  const totalAmount = selectedCharges.reduce((sum, c) => sum + c.amount, 0)
  const allSelected = charges.length > 0 && selectedIds.size === charges.length

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={mode === 'whatsapp' ? `Enviar WhatsApp · ${memberName}` : `Registrar pago · ${memberName}`}
    >
      <div className="space-y-4">
        <div className="rounded-xl border border-slate-200 dark:border-white/10 divide-y divide-slate-200 dark:divide-white/8 overflow-hidden">
          <label className="flex items-center gap-3 p-3.5 bg-slate-50 dark:bg-white/[0.03] cursor-pointer hover:bg-slate-100 dark:hover:bg-white/[0.06] transition-colors min-h-[44px]">
            <input
              type="checkbox"
              checked={allSelected}
              onChange={toggleAll}
              className="w-4 h-4 rounded border-slate-300 dark:border-white/20 text-indigo-600 focus:ring-indigo-500 cursor-pointer"
            />
            <span className="text-sm font-semibold text-slate-900 dark:text-white flex-1">
              {allSelected ? 'Desmarcar todos' : 'Seleccionar todos'}
            </span>
          </label>

          <div className="max-h-60 overflow-y-auto divide-y divide-slate-200 dark:divide-white/8">
            {charges.map((charge) => (
              <label
                key={charge.id}
                className="flex items-center gap-3 p-3.5 cursor-pointer hover:bg-slate-50 dark:hover:bg-white/[0.04] transition-colors min-h-[48px]"
              >
                <input
                  type="checkbox"
                  checked={selectedIds.has(charge.id)}
                  onChange={() => toggleCharge(charge.id)}
                  className="w-4 h-4 rounded border-slate-300 dark:border-white/20 text-indigo-600 focus:ring-indigo-500 cursor-pointer"
                />
                <div className="flex-1 min-w-0">
                  <div className="text-sm font-medium text-slate-900 dark:text-white truncate">
                    {charge.platform}
                  </div>
                  <div className="text-xs text-slate-500 dark:text-slate-400">
                    Vence: {format(new Date(`${charge.dueDate}T12:00:00`), "dd 'de' MMM", { locale: es })}
                  </div>
                </div>
                <div className="font-mono tabular-nums text-sm font-semibold text-slate-900 dark:text-white whitespace-nowrap">
                  {formatCOPPlain(charge.amount)}
                </div>
              </label>
            ))}
          </div>
        </div>

        <div className="flex items-center justify-between p-4 rounded-xl bg-slate-50 dark:bg-white/[0.03] border border-slate-200 dark:border-white/10">
          <span className="text-sm font-medium text-slate-600 dark:text-slate-300">
            Total ({selectedIds.size} {selectedIds.size === 1 ? 'cobro' : 'cobros'})
          </span>
          <span className="font-mono tabular-nums text-lg font-bold text-slate-900 dark:text-white">
            {formatCOPPlain(totalAmount)}
          </span>
        </div>

        <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-3 pt-1">
          <Button type="button" variant="ghost" onClick={onClose} disabled={isSubmitting}>
            Cancelar
          </Button>
          <Button
            type="button"
            onClick={() => onConfirm(Array.from(selectedIds))}
            disabled={selectedIds.size === 0}
            isLoading={isSubmitting}
          >
            {mode === 'whatsapp' ? (
              <>
                <Send size={16} className="mr-2" />
                Abrir WhatsApp
              </>
            ) : (
              <>
                <CheckCircle2 size={16} className="mr-2" />
                Confirmar Pago
              </>
            )}
          </Button>
        </div>
      </div>
    </Modal>
  )
}
