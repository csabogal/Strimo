import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { supabase } from '../lib/supabase'
import { useAuth } from './useAuth'
import type { Database } from '../lib/database.types'

export type UserSettings = Database['public']['Tables']['user_settings']['Row']

export const useUserSettings = () => {
  const { user } = useAuth()
  const queryClient = useQueryClient()

  const query = useQuery({
    queryKey: ['user_settings', user?.id],
    enabled: Boolean(user?.id),
    queryFn: async () => {
      if (!user?.id) return null
      const { data, error } = await supabase
        .from('user_settings')
        .select('*')
        .eq('user_id', user.id)
        .maybeSingle()
      if (error) throw error
      return data
    },
  })

  const updateMutation = useMutation({
    mutationFn: async (input: { display_name: string; breb_key: string; qr_image_url?: string | null }) => {
      if (!user?.id) throw new Error('Sesión no encontrada')
      const { data, error } = await supabase
        .from('user_settings')
        .upsert(
          {
            user_id: user.id,
            display_name: input.display_name.trim() || null,
            breb_key: input.breb_key.trim() || null,
            qr_image_url: input.qr_image_url ?? query.data?.qr_image_url ?? null,
            updated_at: new Date().toISOString(),
          },
          { onConflict: 'user_id' },
        )
        .select()
        .single()
      if (error) throw error
      return data
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['user_settings', user?.id] })
    },
  })

  const uploadQrMutation = useMutation({
    mutationFn: async (file: File) => {
      if (!user?.id) throw new Error('Sesión no encontrada')
      const allowedTypes: Record<string, string> = {
        'image/jpeg': 'jpg',
        'image/jpg': 'jpg',
        'image/png': 'png',
        'image/webp': 'webp',
      }
      const ext = allowedTypes[file.type.toLowerCase()]
      if (!ext) {
        throw new Error('Formato no permitido. Usa únicamente JPG, PNG o WebP.')
      }
      if (file.size > 2 * 1024 * 1024) {
        throw new Error('La imagen del QR no puede superar los 2 MB.')
      }
      const path = `${user.id}/qr-breb.${ext}`

      const { error: uploadError } = await supabase.storage
        .from('payment-qr')
        .upload(path, file, { upsert: true, contentType: file.type || 'image/jpeg' })
      if (uploadError) throw uploadError

      const { data: urlData } = supabase.storage.from('payment-qr').getPublicUrl(path)
      const publicUrl = `${urlData.publicUrl}?t=${Date.now()}`

      const { data, error: saveError } = await supabase
        .from('user_settings')
        .upsert(
          {
            user_id: user.id,
            display_name: query.data?.display_name ?? null,
            breb_key: query.data?.breb_key ?? null,
            qr_image_url: publicUrl,
            updated_at: new Date().toISOString(),
          },
          { onConflict: 'user_id' },
        )
        .select()
        .single()

      if (saveError) throw saveError
      return data
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['user_settings', user?.id] })
    },
  })

  return {
    settings: query.data,
    isLoading: query.isLoading,
    saveSettings: updateMutation.mutateAsync,
    isSaving: updateMutation.isPending,
    uploadQrImage: uploadQrMutation.mutateAsync,
    isUploadingQr: uploadQrMutation.isPending,
  }
}
