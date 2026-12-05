import { useMemo, useState } from 'react'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { Check, ArrowUp, ArrowDown } from 'lucide-react'
import { supabase } from '../lib/supabase'
import { Button } from './ui/Button'
import { calculateEqualShareCOP, normalizeCOP } from '../lib/money'
import { getRotationSchedule } from '../lib/rotation'
import type { Database } from '../lib/database.types'

type Platform = Database['public']['Tables']['platforms']['Row']
type Member = Database['public']['Tables']['members']['Row']

interface PlatformMembersModalProps {
  platform: Platform
  onClose: () => void
}

interface SubscriptionItem {
  member_id: string
  rotation_order: number | null
}

export const PlatformMembersModal = ({ platform, onClose }: PlatformMembersModalProps) => {
  const queryClient = useQueryClient()

  const { data: allMembers = [] } = useQuery({
    queryKey: ['members'],
    queryFn: async () => {
      const { data, error } = await supabase.from('members').select('*').order('name')
      if (error) throw error
      return (data ?? []) as Member[]
    },
  })

  const { data: currentSubsData = [], isLoading: isLoadingSubs } = useQuery({
    queryKey: ['subscriptions', platform.id],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('member_subscriptions')
        .select('member_id, rotation_order')
        .eq('platform_id', platform.id)
        .order('rotation_order', { ascending: true })
      if (error) throw error
      return (data ?? []) as SubscriptionItem[]
    },
  })

  const [draftSelected, setDraftSelected] = useState<string[] | null>(null)
  const [draftRotation, setDraftRotation] = useState<SubscriptionItem[] | null>(null)

  const selectedMembers = useMemo(
    () => draftSelected ?? currentSubsData.map((s) => s.member_id),
    [draftSelected, currentSubsData],
  )

  const rotationMembers = useMemo(() => {
    if (platform.payment_strategy !== 'rotation') return []
    if (draftRotation) return draftRotation
    return currentSubsData.map((s, idx) => ({
      member_id: s.member_id,
      rotation_order: s.rotation_order ?? idx + 1,
    }))
  }, [draftRotation, currentSubsData, platform.payment_strategy])

  const rotationSchedule = useMemo(() => getRotationSchedule(rotationMembers), [rotationMembers])

  const updateSubsMutation = useMutation({
    mutationFn: async (newMemberIds: string[]) => {
      const currentIds = currentSubsData.map((s) => s.member_id)
      const toDelete = currentIds.filter((id) => !newMemberIds.includes(id))
      const toAdd = newMemberIds.filter((id) => !currentIds.includes(id))

      if (toDelete.length > 0) {
        const { error } = await supabase
          .from('member_subscriptions')
          .delete()
          .eq('platform_id', platform.id)
          .in('member_id', toDelete)
        if (error) throw error
      }

      if (toAdd.length > 0) {
        let nextOrder = 1
        if (platform.payment_strategy === 'rotation') {
          const maxOrder =
            rotationMembers.length > 0
              ? Math.max(...rotationMembers.map((r) => r.rotation_order ?? 0))
              : 0
          nextOrder = maxOrder + 1
        }

        const inserts = toAdd.map((memberId, index) => ({
          member_id: memberId,
          platform_id: platform.id,
          rotation_order: platform.payment_strategy === 'rotation' ? nextOrder + index : null,
          share_cost:
            platform.payment_strategy === 'rotation'
              ? normalizeCOP(Number(platform.cost))
              : calculateEqualShareCOP(Number(platform.cost), newMemberIds.length),
        }))

        const { error } = await supabase.from('member_subscriptions').insert(inserts)
        if (error) throw error
      }

      if (platform.payment_strategy === 'equal' && newMemberIds.length > 0) {
        const newShare = calculateEqualShareCOP(Number(platform.cost), newMemberIds.length)
        const { error } = await supabase
          .from('member_subscriptions')
          .update({ share_cost: newShare })
          .eq('platform_id', platform.id)
        if (error) throw error
      }

      const { error: platError } = await supabase
        .from('platforms')
        .update({ active_slots: newMemberIds.length })
        .eq('id', platform.id)
      if (platError) throw platError
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['subscriptions'] })
      queryClient.invalidateQueries({ queryKey: ['platforms'] })
      toast.success('Suscripciones actualizadas')
      onClose()
    },
    onError: (err) => toast.error(err.message),
  })

  const reorderMutation = useMutation({
    mutationFn: async (items: { member_id: string; rotation_order: number }[]) => {
      for (const item of items) {
        const { error } = await supabase
          .from('member_subscriptions')
          .update({ rotation_order: item.rotation_order })
          .match({ platform_id: platform.id, member_id: item.member_id })
        if (error) throw error
      }
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['subscriptions'] })
      queryClient.invalidateQueries({ queryKey: ['platforms'] })
      toast.success('Orden de rotación actualizado')
    },
    onError: (err) => toast.error(`Error al reordenar: ${err.message}`),
  })

  const toggleMember = (memberId: string) => {
    const isCurrentlySelected = selectedMembers.includes(memberId)
    if (!isCurrentlySelected && platform.total_slots && selectedMembers.length >= platform.total_slots) {
      toast.error(`Máximo ${platform.total_slots} cupos permitidos`)
      return
    }
    const next = isCurrentlySelected
      ? selectedMembers.filter((id) => id !== memberId)
      : [...selectedMembers, memberId]
    setDraftSelected(next)
  }

  const moveOrder = (index: number, direction: 'up' | 'down') => {
    const targetIndex = direction === 'up' ? index - 1 : index + 1
    if (targetIndex < 0 || targetIndex >= rotationMembers.length) return

    const swapped = [...rotationMembers]
    const current = swapped[index]
    swapped[index] = swapped[targetIndex]
    swapped[targetIndex] = current

    const updates = swapped.map((item, idx) => ({
      member_id: item.member_id,
      rotation_order: idx + 1,
    }))

    setDraftRotation(updates)
    reorderMutation.mutate(updates)
  }

  return (
    <div className="space-y-6">
      <div>
        <div className="flex items-center justify-between mb-2">
          <h4 className="text-sm font-medium text-slate-600 dark:text-slate-300">
            Miembros en {platform.name}
          </h4>
          <span className="font-mono text-xs bg-indigo-50 dark:bg-indigo-500/15 text-indigo-700 dark:text-indigo-300 px-2.5 py-1 rounded-full font-medium">
            {selectedMembers.length} / {platform.total_slots ?? 1} cupos
          </span>
        </div>

        {isLoadingSubs ? (
          <p className="text-sm text-slate-500 py-4">Cargando miembros...</p>
        ) : (
          <div className="rounded-xl border border-slate-200 dark:border-white/10 divide-y divide-slate-200 dark:divide-white/8 max-h-[36vh] overflow-y-auto">
            {allMembers.map((member) => {
              const isSelected = selectedMembers.includes(member.id)
              return (
                <button
                  type="button"
                  key={member.id}
                  onClick={() => toggleMember(member.id)}
                  className={`w-full flex items-center justify-between p-3 text-left transition-colors cursor-pointer min-h-[48px] ${
                    isSelected
                      ? 'bg-indigo-50 dark:bg-indigo-500/15'
                      : 'hover:bg-slate-50 dark:hover:bg-white/[0.04]'
                  }`}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div
                      className={`w-8 h-8 rounded-full flex items-center justify-center text-xs font-semibold flex-shrink-0 ${
                        isSelected
                          ? 'bg-indigo-600 text-white'
                          : 'bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-300'
                      }`}
                    >
                      {member.avatar_url ? (
                        <img src={member.avatar_url} alt={member.name} className="w-full h-full rounded-full object-cover" />
                      ) : (
                        member.name.charAt(0).toUpperCase()
                      )}
                    </div>
                    <span
                      className={`text-sm truncate ${
                        isSelected
                          ? 'font-medium text-slate-900 dark:text-white'
                          : 'text-slate-600 dark:text-slate-400'
                      }`}
                    >
                      {member.name}
                    </span>
                  </div>
                  {isSelected && <Check size={16} className="text-indigo-600 dark:text-indigo-400 flex-shrink-0" />}
                </button>
              )
            })}
          </div>
        )}

        {platform.payment_strategy === 'rotation' && rotationMembers.length > 0 && (
          <div className="mt-5 border-t border-slate-200 dark:border-white/10 pt-4">
            <div className="flex items-center justify-between mb-3">
              <h4 className="text-sm font-medium text-slate-700 dark:text-slate-300">
                Calendario de Rotación
              </h4>
              <span className="text-xs text-slate-500 dark:text-slate-400">
                Aviso automático día 7
              </span>
            </div>

            <div className="rounded-xl border border-slate-200 dark:border-white/10 divide-y divide-slate-200 dark:divide-white/8 max-h-[32vh] overflow-y-auto">
              {rotationMembers.map((rm, idx) => {
                const member = allMembers.find((m) => m.id === rm.member_id)
                if (!member) return null
                const entry = rotationSchedule.find((s) => s.memberId === rm.member_id)

                return (
                  <div key={rm.member_id} className="flex items-center justify-between gap-2 px-3 py-2">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span className="w-6 h-6 flex items-center justify-center rounded-full bg-slate-100 dark:bg-white/10 font-mono text-xs font-semibold text-slate-700 dark:text-slate-200 flex-shrink-0">
                        {idx + 1}
                      </span>
                      <span className="text-sm text-slate-900 dark:text-slate-100 truncate">
                        {member.name}
                      </span>
                    </div>

                    <div className="flex items-center gap-1.5 flex-shrink-0">
                      {entry && (
                        <span
                          className={`font-mono text-xs px-2 py-1 rounded-md font-medium ${
                            entry.isCurrentMonth
                              ? 'bg-indigo-100 dark:bg-indigo-500/20 text-indigo-700 dark:text-indigo-300'
                              : 'bg-slate-100 dark:bg-white/5 text-slate-600 dark:text-slate-400'
                          }`}
                        >
                          {entry.nextMonthLabel}
                          {entry.isCurrentMonth ? ' · Este mes' : ''}
                        </span>
                      )}

                      <button
                        type="button"
                        onClick={() => moveOrder(idx, 'up')}
                        disabled={idx === 0 || reorderMutation.isPending}
                        aria-label={`Subir turno de ${member.name}`}
                        className="p-2 min-w-[40px] min-h-[40px] flex items-center justify-center rounded-lg hover:bg-slate-100 dark:hover:bg-white/10 disabled:opacity-30 text-slate-600 dark:text-slate-300 cursor-pointer disabled:cursor-not-allowed"
                      >
                        <ArrowUp size={16} />
                      </button>
                      <button
                        type="button"
                        onClick={() => moveOrder(idx, 'down')}
                        disabled={idx === rotationMembers.length - 1 || reorderMutation.isPending}
                        aria-label={`Bajar turno de ${member.name}`}
                        className="p-2 min-w-[40px] min-h-[40px] flex items-center justify-center rounded-lg hover:bg-slate-100 dark:hover:bg-white/10 disabled:opacity-30 text-slate-600 dark:text-slate-300 cursor-pointer disabled:cursor-not-allowed"
                      >
                        <ArrowDown size={16} />
                      </button>
                    </div>
                  </div>
                )
              })}
            </div>
          </div>
        )}
      </div>

      <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-3 pt-4 border-t border-slate-200 dark:border-white/8">
        <Button type="button" variant="ghost" onClick={onClose} className="w-full sm:w-auto">
          Cancelar
        </Button>
        <Button
          type="button"
          onClick={() => void updateSubsMutation.mutateAsync(selectedMembers)}
          isLoading={updateSubsMutation.isPending || reorderMutation.isPending}
          className="w-full sm:w-auto"
        >
          Guardar Cambios
        </Button>
      </div>
    </div>
  )
}
