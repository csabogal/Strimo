import { useState, type ChangeEvent, type FormEvent } from 'react'
import { Mail, QrCode, Save, Upload } from 'lucide-react'
import { toast } from 'sonner'
import { useAuth } from '../hooks/useAuth'
import { useUserSettings } from '../hooks/useUserSettings'
import { supabase } from '../lib/supabase'
import { Button } from '../components/ui/Button'
import { Input } from '../components/ui/Input'
import { Skeleton } from '../components/ui/Skeleton'

export const Settings = () => {
  const { user } = useAuth()
  const { settings, isLoading, saveSettings, isSaving, uploadQrImage, isUploadingQr } = useUserSettings()

  const [draftName, setDraftName] = useState<string | null>(null)
  const [draftBrebKey, setDraftBrebKey] = useState<string | null>(null)
  const [isTestingEmail, setIsTestingEmail] = useState(false)

  const displayName = draftName ?? settings?.display_name ?? ''
  const brebKey = draftBrebKey ?? settings?.breb_key ?? ''

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault()
    try {
      await saveSettings({ display_name: displayName, breb_key: brebKey })
      toast.success('Configuración de cobro guardada')
    } catch (error) {
      const message = error instanceof Error ? error.message : 'No se pudo guardar la configuración'
      toast.error(message)
    }
  }

  const handleQrFileChange = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file) return

    if (!file.type.startsWith('image/')) {
      toast.error('Selecciona una imagen válida (PNG o JPEG)')
      return
    }

    try {
      await uploadQrImage(file)
      toast.success('Imagen QR actualizada')
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Error subiendo el QR'
      toast.error(message)
    }
  }

  const handleTestEmail = async () => {
    setIsTestingEmail(true)
    try {
      const { data, error } = await supabase.functions.invoke('process-reminders', {
        body: { test_self: true },
      })
      if (error) throw error
      const res = data as { success?: boolean; resend_error?: string | null; groq_used?: boolean } | null
      if (res?.success) {
        toast.success(`Correo de prueba enviado a ${user?.email ?? 'tu cuenta'}`)
      } else {
        toast.error(res?.resend_error || 'No se pudo enviar el correo de prueba')
      }
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Error enviando prueba'
      toast.error(message)
    } finally {
      setIsTestingEmail(false)
    }
  }

  return (
    <div className="space-y-6 max-w-2xl">
      <div>
        <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-white">
          Configuración de Cobro
        </h1>
        <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
          Personaliza tu llave Bre-B y código QR para WhatsApp, correos y página pública de pago.
        </p>
      </div>

      {isLoading ? (
        <div className="rounded-2xl border border-slate-200 dark:border-white/8 bg-white dark:bg-[#11131c] p-6 space-y-5">
          <Skeleton className="h-11 w-full" />
          <Skeleton className="h-11 w-full" />
          <Skeleton className="h-48 w-full" />
        </div>
      ) : (
        <form
          onSubmit={(e) => void handleSubmit(e)}
          className="rounded-2xl border border-slate-200 dark:border-white/8 bg-white dark:bg-[#11131c] p-6 space-y-5"
        >
          <Input
            label="Nombre visible para tus miembros"
            placeholder="Camilo Sabogal"
            value={displayName}
            onChange={(e) => setDraftName(e.target.value)}
          />

          <Input
            label="Llave Bre-B"
            placeholder="Ej: @tuAlias, celular o correo"
            className="font-mono"
            value={brebKey}
            onChange={(e) => setDraftBrebKey(e.target.value)}
          />

          <div className="space-y-3 pt-2 border-t border-slate-200 dark:border-white/8">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm font-medium text-slate-900 dark:text-white flex items-center gap-2">
                  <QrCode size={16} className="text-indigo-600 dark:text-indigo-400" />
                  Código QR oficial Bre-B
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  Se mostrará en tus correos y en el enlace de pago /pagar.
                </p>
              </div>
              <label className="inline-flex items-center gap-2 px-3.5 min-h-[44px] rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-white/[0.04] hover:bg-slate-100 dark:hover:bg-white/[0.08] text-xs font-medium text-slate-700 dark:text-slate-200 cursor-pointer transition-colors">
                <Upload size={15} />
                <span>{isUploadingQr ? 'Subiendo...' : 'Subir QR'}</span>
                <input
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  onChange={(e) => void handleQrFileChange(e)}
                  disabled={isUploadingQr}
                  className="hidden"
                />
              </label>
            </div>

            {settings?.qr_image_url && (
              <div className="p-4 rounded-xl bg-slate-50 dark:bg-white/[0.03] border border-slate-200 dark:border-white/10 flex items-center gap-4">
                <img
                  src={settings.qr_image_url}
                  alt="Código QR Bre-B"
                  className="w-28 h-28 object-contain rounded-lg bg-white p-1 border border-slate-200"
                />
                <div className="text-xs text-slate-500 dark:text-slate-400 space-y-1">
                  <p className="font-medium text-slate-700 dark:text-slate-200">QR activo</p>
                  <p>Tus suscriptores podrán escanearlo desde la app de su banco.</p>
                </div>
              </div>
            )}
          </div>

          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-4 border-t border-slate-200 dark:border-white/8">
            <Button
              type="button"
              variant="secondary"
              onClick={() => void handleTestEmail()}
              isLoading={isTestingEmail}
            >
              <Mail size={16} className="mr-2" />
              Enviar correo de prueba
            </Button>

            <Button type="submit" isLoading={isSaving}>
              <Save size={16} className="mr-2" />
              Guardar cambios
            </Button>
          </div>
        </form>
      )}
    </div>
  )
}
