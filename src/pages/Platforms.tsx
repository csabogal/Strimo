import { useMemo, useState } from 'react'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { Plus, Pencil, Trash2, MonitorPlay, Users, RotateCw } from 'lucide-react'
import { toast } from 'sonner'
import { supabase } from '../lib/supabase'
import { calculateEqualShareCOP, formatCOPPlain, normalizeCOP } from '../lib/money'
import { getCurrentAndNextRotationPayer } from '../lib/rotation'
import { Button } from '../components/ui/Button'
import { Modal } from '../components/ui/Modal'
import { ConfirmDialog } from '../components/ui/ConfirmDialog'
import { PlatformForm } from '../components/forms/PlatformForm'
import { PlatformMembersModal } from '../components/PlatformMembersModal'
import { CardGridSkeleton } from '../components/ui/Skeleton'
import type { Database } from '../lib/database.types'

type Platform = Database['public']['Tables']['platforms']['Row']
type PlatformInsert = Database['public']['Tables']['platforms']['Insert']

interface SubWithMember {
  platform_id: string
  member_id: string
  rotation_order: number | null
  members: { name: string } | null
}

export const Platforms = () => {
  const queryClient = useQueryClient()
  const [isModalOpen, setIsModalOpen] = useState(false)
  const [editingPlatform, setEditingPlatform] = useState<Platform | null>(null)
  const [managingPlatform, setManagingPlatform] = useState<Platform | null>(null)
  const [platformToDelete, setPlatformToDelete] = useState<Platform | null>(null)

  const { data: platforms = [], isLoading } = useQuery({
    queryKey: ['platforms'],
    queryFn: async () => {
      const { data, error } = await supabase.from('platforms').select('*').order('name')
      if (error) throw error
      return (data ?? []) as Platform[]
    },
  })

  const { data: allSubs = [] } = useQuery({
    queryKey: ['subscriptions', 'all-summary'],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('member_subscriptions')
        .select('platform_id, member_id, rotation_order, members(name)')
        .order('rotation_order', { ascending: true })
      if (error) throw error
      return (data ?? []) as unknown as SubWithMember[]
    },
  })

  const subsByPlatform = useMemo(() => {
    const map = new Map<string, SubWithMember[]>()
    for (const sub of allSubs) {
      const list = map.get(sub.platform_id) ?? []
      list.push(sub)
      map.set(sub.platform_id, list)
    }
    return map
  }, [allSubs])

  const createMutation = useMutation({
    mutationFn: async (newPlatform: PlatformInsert) => {
      const { error } = await supabase.from('platforms').insert(newPlatform)
      if (error) throw error
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['platforms'] })
      toast.success('Plataforma creada')
      handleCloseModal()
    },
    onError: (err) => toast.error(err.message),
  })

  const updateMutation = useMutation({
    mutationFn: async ({ id, ...updates }: PlatformInsert & { id: string }) => {
      const { error } = await supabase.from('platforms').update(updates).eq('id', id)
      if (error) throw error

      const currentSubs = subsByPlatform.get(id) ?? []
      if (currentSubs.length > 0) {
        const nextShare =
          updates.payment_strategy === 'rotation'
            ? normalizeCOP(Number(updates.cost))
            : calculateEqualShareCOP(Number(updates.cost), currentSubs.length)

        const { error: subError } = await supabase
          .from('member_subscriptions')
          .update({ share_cost: nextShare })
          .eq('platform_id', id)
        if (subError) throw subError
      }
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['platforms'] })
      queryClient.invalidateQueries({ queryKey: ['subscriptions'] })
      toast.success('Plataforma actualizada')
      handleCloseModal()
    },
    onError: (err) => toast.error(err.message),
  })

  const deleteMutation = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from('platforms').delete().eq('id', id)
      if (error) throw error
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['platforms'] })
      queryClient.invalidateQueries({ queryKey: ['subscriptions'] })
      toast.success('Plataforma eliminada')
      setPlatformToDelete(null)
    },
    onError: (err) => toast.error(err.message),
  })

  const handleCloseModal = () => {
    setIsModalOpen(false)
    setEditingPlatform(null)
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-white">
            Plataformas
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
            Administra costos, cupos y calendario de rotación.
          </p>
        </div>
        <Button type="button" onClick={() => setIsModalOpen(true)} className="w-full sm:w-auto">
          <Plus size={18} className="mr-2" />
          Nueva Plataforma
        </Button>
      </div>

      {isLoading ? (
        <CardGridSkeleton count={6} />
      ) : platforms.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-300 dark:border-white/15 p-10 text-center">
          <p className="text-sm font-medium text-slate-700 dark:text-slate-300">
            Aún no tienes plataformas registradas.
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 mb-4">
            Agrega tu primera suscripción compartida (Netflix, Spotify, HBO, etc.).
          </p>
          <Button type="button" onClick={() => setIsModalOpen(true)}>
            <Plus size={16} className="mr-2" />
            Crear primera plataforma
          </Button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {platforms.map((platform) => {
            const subs = subsByPlatform.get(platform.id) ?? []
            const isRotation = platform.payment_strategy === 'rotation'
            const rotationInfo = isRotation ? getCurrentAndNextRotationPayer(subs) : null
            const currentPayerName = rotationInfo?.current
              ? subs.find((s) => s.member_id === rotationInfo.current?.memberId)?.members?.name
              : null
            const nextPayerName = rotationInfo?.next
              ? subs.find((s) => s.member_id === rotationInfo.next?.memberId)?.members?.name
              : null
            const equalShare =
              !isRotation && subs.length > 0
                ? calculateEqualShareCOP(Number(platform.cost), subs.length)
                : null

            return (
              <div
                key={platform.id}
                className="rounded-2xl border border-slate-200 dark:border-white/8 bg-white dark:bg-[#11131c] p-5 flex flex-col justify-between gap-4 transition-all duration-200 hover:-translate-y-0.5 hover:border-indigo-300 dark:hover:border-indigo-500/30 hover:shadow-md hover:shadow-indigo-950/5 dark:hover:shadow-black/30"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-11 h-11 rounded-xl bg-slate-100 dark:bg-white/[0.06] border border-slate-200 dark:border-white/10 flex items-center justify-center p-2 flex-shrink-0">
                      {platform.icon_url ? (
                        <img src={platform.icon_url} alt={platform.name} className="w-full h-full object-contain" />
                      ) : (
                        <MonitorPlay className="text-slate-500 dark:text-slate-400" size={20} />
                      )}
                    </div>
                    <div className="min-w-0">
                      <h3 className="font-semibold text-slate-900 dark:text-white text-base truncate">
                        {platform.name}
                      </h3>
                      <span className="text-xs text-slate-500 dark:text-slate-400">
                        Corte día {platform.billing_cycle || '1'}
                      </span>
                    </div>
                  </div>

                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => {
                        setEditingPlatform(platform)
                        setIsModalOpen(true)
                      }}
                      aria-label={`Editar ${platform.name}`}
                      className="min-w-[40px] min-h-[40px] flex items-center justify-center rounded-lg text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-white/10 hover:text-indigo-600 dark:hover:text-indigo-400 transition-colors cursor-pointer"
                    >
                      <Pencil size={16} />
                    </button>
                    <button
                      type="button"
                      onClick={() => setPlatformToDelete(platform)}
                      aria-label={`Eliminar ${platform.name}`}
                      className="min-w-[40px] min-h-[40px] flex items-center justify-center rounded-lg text-slate-500 dark:text-slate-400 hover:bg-red-50 dark:hover:bg-red-500/10 hover:text-red-600 dark:hover:text-red-400 transition-colors cursor-pointer"
                    >
                      <Trash2 size={16} />
                    </button>
                  </div>
                </div>

                <div className="divide-y divide-slate-200 dark:divide-white/8 border-t border-slate-200 dark:border-white/8 text-sm">
                  <div className="py-2.5 flex items-center justify-between">
                    <span className="text-slate-500 dark:text-slate-400">Costo total</span>
                    <span className="font-mono tabular-nums font-semibold text-slate-900 dark:text-white">
                      {formatCOPPlain(Number(platform.cost))}
                    </span>
                  </div>

                  <div className="py-2.5 flex items-center justify-between">
                    <span className="text-slate-500 dark:text-slate-400">Estrategia</span>
                    {isRotation ? (
                      <span className="inline-flex items-center gap-1.5 text-xs font-medium text-indigo-700 dark:text-indigo-400">
                        <RotateCw size={13} />
                        Rotación
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-700 dark:text-emerald-400">
                        <Users size={13} />
                        Equitativo{equalShare ? ` (${formatCOPPlain(equalShare)} c/u)` : ''}
                      </span>
                    )}
                  </div>

                  {isRotation && currentPayerName && rotationInfo?.current && (
                    <div className="py-2.5 text-xs space-y-1">
                      <div className="flex items-center justify-between">
                        <span className="text-slate-500 dark:text-slate-400">
                          Turno {rotationInfo.current.nextMonthLabel}
                        </span>
                        <span className="font-semibold text-slate-900 dark:text-white">
                          {currentPayerName}
                        </span>
                      </div>
                      {nextPayerName && rotationInfo.next && (
                        <div className="flex items-center justify-between text-slate-500 dark:text-slate-400">
                          <span>Siguiente ({rotationInfo.next.nextMonthLabel})</span>
                          <span>{nextPayerName}</span>
                        </div>
                      )}
                    </div>
                  )}
                </div>

                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  onClick={() => setManagingPlatform(platform)}
                  className="w-full justify-between"
                >
                  <span>Gestionar miembros y turnos</span>
                  <span className="font-mono text-xs text-slate-500 dark:text-slate-400">
                    {platform.active_slots ?? subs.length}/{platform.total_slots ?? 1}
                  </span>
                </Button>
              </div>
            )
          })}
        </div>
      )}

      <Modal
        isOpen={isModalOpen}
        onClose={handleCloseModal}
        title={editingPlatform ? 'Editar Plataforma' : 'Nueva Plataforma'}
      >
        <PlatformForm
          initialData={editingPlatform || undefined}
          onSubmit={(data) =>
            editingPlatform
              ? updateMutation.mutate({ ...data, id: editingPlatform.id })
              : createMutation.mutate(data)
          }
          isLoading={createMutation.isPending || updateMutation.isPending}
          onCancel={handleCloseModal}
        />
      </Modal>

      {managingPlatform && (
        <Modal
          isOpen
          onClose={() => setManagingPlatform(null)}
          title={`Miembros · ${managingPlatform.name}`}
        >
          <PlatformMembersModal
            platform={managingPlatform}
            onClose={() => setManagingPlatform(null)}
          />
        </Modal>
      )}

      <ConfirmDialog
        isOpen={Boolean(platformToDelete)}
        title="Eliminar plataforma"
        description={`¿Seguro que deseas eliminar "${platformToDelete?.name ?? ''}"? También se desvincularán sus suscripciones.`}
        confirmLabel="Eliminar"
        isLoading={deleteMutation.isPending}
        onCancel={() => setPlatformToDelete(null)}
        onConfirm={() => {
          if (platformToDelete) deleteMutation.mutate(platformToDelete.id)
        }}
      />
    </div>
  )
}
