import { useState } from 'react'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { Plus, Pencil, Trash2, Phone, Mail } from 'lucide-react'
import { toast } from 'sonner'
import { supabase } from '../lib/supabase'
import { Button } from '../components/ui/Button'
import { Modal } from '../components/ui/Modal'
import { ConfirmDialog } from '../components/ui/ConfirmDialog'
import { MemberForm } from '../components/forms/MemberForm'
import { CardGridSkeleton } from '../components/ui/Skeleton'
import type { Database } from '../lib/database.types'

type Member = Database['public']['Tables']['members']['Row']
type MemberInsert = Database['public']['Tables']['members']['Insert']

export const Members = () => {
  const queryClient = useQueryClient()
  const [isModalOpen, setIsModalOpen] = useState(false)
  const [editingMember, setEditingMember] = useState<Member | null>(null)
  const [memberToDelete, setMemberToDelete] = useState<Member | null>(null)

  const { data: members = [], isLoading } = useQuery({
    queryKey: ['members'],
    queryFn: async () => {
      const { data, error } = await supabase.from('members').select('*').order('name')
      if (error) throw error
      return (data ?? []) as Member[]
    },
  })

  const createMutation = useMutation({
    mutationFn: async (newMember: MemberInsert) => {
      const { error } = await supabase.from('members').insert(newMember)
      if (error) throw error
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['members'] })
      toast.success('Miembro creado')
      handleCloseModal()
    },
    onError: (error) => toast.error(`Error al crear miembro: ${error.message}`),
  })

  const updateMutation = useMutation({
    mutationFn: async ({ id, ...updates }: MemberInsert & { id: string }) => {
      const { error } = await supabase.from('members').update(updates).eq('id', id)
      if (error) throw error
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['members'] })
      toast.success('Miembro actualizado')
      handleCloseModal()
    },
    onError: (error) => toast.error(`Error al actualizar: ${error.message}`),
  })

  const deleteMutation = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from('members').delete().eq('id', id)
      if (error) throw error
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['members'] })
      toast.success('Miembro eliminado')
      setMemberToDelete(null)
    },
    onError: (error) => toast.error(`Error al eliminar: ${error.message}`),
  })

  const handleCloseModal = () => {
    setIsModalOpen(false)
    setEditingMember(null)
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-white">
            Miembros
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
            Personas con las que compartes suscripciones.
          </p>
        </div>
        <Button type="button" onClick={() => setIsModalOpen(true)} className="w-full sm:w-auto">
          <Plus size={18} className="mr-2" />
          Nuevo Miembro
        </Button>
      </div>

      {isLoading ? (
        <CardGridSkeleton count={6} />
      ) : members.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-300 dark:border-white/15 p-10 text-center">
          <p className="text-sm font-medium text-slate-700 dark:text-slate-300">
            No tienes miembros registrados.
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 mb-4">
            Agrega a las personas de tu grupo para asignarlas a tus plataformas.
          </p>
          <Button type="button" onClick={() => setIsModalOpen(true)}>
            <Plus size={16} className="mr-2" />
            Agregar primer miembro
          </Button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {members.map((member) => (
            <div
              key={member.id}
              className="rounded-2xl border border-slate-200 dark:border-white/8 bg-white dark:bg-[#11131c] p-5 flex items-start justify-between gap-3 transition-all duration-200 hover:-translate-y-0.5 hover:border-indigo-300 dark:hover:border-indigo-500/30 hover:shadow-md hover:shadow-indigo-950/5 dark:hover:shadow-black/30"
            >
              <div className="flex gap-3.5 flex-1 min-w-0">
                <div className="w-11 h-11 rounded-full bg-indigo-50 dark:bg-indigo-500/15 text-indigo-700 dark:text-indigo-300 flex items-center justify-center font-semibold text-base flex-shrink-0 overflow-hidden">
                  {member.avatar_url ? (
                    <img src={member.avatar_url} alt={member.name} className="w-full h-full object-cover" />
                  ) : (
                    member.name.charAt(0).toUpperCase()
                  )}
                </div>

                <div className="min-w-0 flex-1">
                  <h3 className="font-semibold text-slate-900 dark:text-white text-base truncate">
                    {member.name}
                  </h3>
                  <div className="flex items-center gap-2 text-slate-500 dark:text-slate-400 text-xs mt-1.5">
                    <Mail size={13} className="flex-shrink-0" />
                    <span className="truncate">{member.email || 'Sin correo'}</span>
                  </div>
                  <div className="flex items-center gap-2 text-slate-500 dark:text-slate-400 text-xs mt-1">
                    <Phone size={13} className="flex-shrink-0" />
                    <span className="truncate font-mono">{member.phone || 'Sin teléfono'}</span>
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-1 flex-shrink-0">
                <button
                  type="button"
                  onClick={() => {
                    setEditingMember(member)
                    setIsModalOpen(true)
                  }}
                  aria-label={`Editar a ${member.name}`}
                  className="min-w-[40px] min-h-[40px] flex items-center justify-center rounded-lg text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-white/10 hover:text-indigo-600 dark:hover:text-indigo-400 transition-colors cursor-pointer"
                >
                  <Pencil size={16} />
                </button>
                <button
                  type="button"
                  onClick={() => setMemberToDelete(member)}
                  aria-label={`Eliminar a ${member.name}`}
                  className="min-w-[40px] min-h-[40px] flex items-center justify-center rounded-lg text-slate-500 dark:text-slate-400 hover:bg-red-50 dark:hover:bg-red-500/10 hover:text-red-600 dark:hover:text-red-400 transition-colors cursor-pointer"
                >
                  <Trash2 size={16} />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      <Modal
        isOpen={isModalOpen}
        onClose={handleCloseModal}
        title={editingMember ? 'Editar Miembro' : 'Nuevo Miembro'}
      >
        <MemberForm
          initialData={editingMember || undefined}
          onSubmit={(data) =>
            editingMember
              ? updateMutation.mutate({ ...data, id: editingMember.id })
              : createMutation.mutate(data)
          }
          isLoading={createMutation.isPending || updateMutation.isPending}
          onCancel={handleCloseModal}
        />
      </Modal>

      <ConfirmDialog
        isOpen={Boolean(memberToDelete)}
        title="Eliminar miembro"
        description={`¿Seguro que deseas eliminar a "${memberToDelete?.name ?? ''}"? Sus suscripciones y cobros asociados también se eliminarán.`}
        confirmLabel="Eliminar"
        isLoading={deleteMutation.isPending}
        onCancel={() => setMemberToDelete(null)}
        onConfirm={() => {
          if (memberToDelete) deleteMutation.mutate(memberToDelete.id)
        }}
      />
    </div>
  )
}
