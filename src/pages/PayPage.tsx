import { useParams } from 'react-router-dom'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { motion } from 'framer-motion'
import { Check, CheckCircle2, ChevronDown, Clock, Copy, Download, History, Sparkles, Upload } from 'lucide-react'
import { useRef, useState, type ChangeEvent, type FormEvent } from 'react'
import { format } from 'date-fns'
import { es } from 'date-fns/locale'
import { toast } from 'sonner'
import { supabase } from '../lib/supabase'
import { formatCOPPlain, normalizeCOP } from '../lib/money'
import { createIdempotencyKey, createStablePayloadSignature } from '../lib/idempotency'
import { ThemeToggle } from '../components/ui/ThemeToggle'
import { Skeleton } from '../components/ui/Skeleton'
import { Button } from '../components/ui/Button'

interface PublicPaymentCharge {
  id: string
  platform_name: string
  amount: number
  due_date: string
  status: string | null
}

interface PublicRecentPayment {
  id: string
  platform_name: string
  amount_paid: number
  payment_date: string | null
}

interface PublicPendingProof {
  id: string
  status: string
  reference_text: string | null
  ai_detected_amount: number | null
  ai_notes: string | null
  created_at: string
}

interface PublicPaymentDetails {
  collector_name: string
  breb_key: string | null
  qr_image_url: string | null
  member_name: string
  charges: PublicPaymentCharge[]
  total_pending: number
  monthly_savings?: number
  recent_payments?: PublicRecentPayment[]
  pending_proof?: PublicPendingProof | null
  expires_at: string
}

const compressReceiptImage = (
  file: File,
): Promise<{ base64: string; mime: string; previewUrl: string }> =>
  new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onerror = () => reject(new Error('No se pudo leer la imagen'))
    reader.onload = () => {
      const img = new Image()
      img.onerror = () => reject(new Error('Archivo de imagen inválido'))
      img.onload = () => {
        const maxDim = 1280
        const scale = Math.min(1, maxDim / Math.max(img.width, img.height))
        const width = Math.max(1, Math.round(img.width * scale))
        const height = Math.max(1, Math.round(img.height * scale))
        const canvas = document.createElement('canvas')
        canvas.width = width
        canvas.height = height
        const ctx = canvas.getContext('2d')
        if (!ctx) {
          reject(new Error('No se pudo procesar la imagen'))
          return
        }
        ctx.drawImage(img, 0, 0, width, height)
        const dataUrl = canvas.toDataURL('image/jpeg', 0.82)
        const base64 = dataUrl.split(',')[1] ?? ''
        resolve({ base64, mime: 'image/jpeg', previewUrl: dataUrl })
      }
      img.src = String(reader.result)
    }
    reader.readAsDataURL(file)
  })

const PAYMENT_CHANNELS = ['Nequi', 'Bancolombia', 'Daviplata', 'Nu', 'Otro'] as const

export const PayPage = () => {
  const { token } = useParams<{ token: string }>()
  const queryClient = useQueryClient()
  const [copiedField, setCopiedField] = useState<'key' | 'amount' | null>(null)
  const [qrLoaded, setQrLoaded] = useState(false)
  const [showPastPayments, setShowPastPayments] = useState(false)
  const [showProofForm, setShowProofForm] = useState(false)
  const [selectedChannel, setSelectedChannel] = useState<string | null>(null)
  const [referenceText, setReferenceText] = useState('')
  const [proofImage, setProofImage] = useState<{
    base64: string
    mime: string
    previewUrl: string
  } | null>(null)
  const [isSubmittingProof, setIsSubmittingProof] = useState(false)
  const proofIdempotencyRef = useRef<{ signature: string; key: string } | null>(null)

  const { data, isLoading, isError } = useQuery({
    queryKey: ['public-payment', token],
    enabled: Boolean(token),
    queryFn: async () => {
      if (!token) return null
      const { data: rpcData, error } = await supabase.rpc('get_public_payment_details', {
        p_token: token,
      })
      if (error) throw error
      return rpcData as unknown as PublicPaymentDetails | null
    },
  })

  const copyValue = async (value: string, field: 'key' | 'amount', label: string) => {
    await navigator.clipboard.writeText(value)
    setCopiedField(field)
    toast.success(`${label} copiado`)
    setTimeout(() => setCopiedField(null), 1800)
  }

  const handleSelectProofImage = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file) return
    if (!file.type.startsWith('image/')) {
      toast.error('Selecciona una imagen válida (JPG, PNG o WebP)')
      return
    }
    try {
      const compressed = await compressReceiptImage(file)
      setProofImage(compressed)
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Error procesando la imagen')
    }
  }

  const buildEffectiveReference = (): string | undefined => {
    const trimmed = referenceText.trim()
    if (selectedChannel && trimmed) return `${selectedChannel} · ${trimmed}`
    return selectedChannel || trimmed || undefined
  }

  const submitPaymentReport = async () => {
    if (!token) return
    const effectiveReference = buildEffectiveReference()

    const signature = createStablePayloadSignature([
      token,
      effectiveReference ?? '',
      proofImage?.base64 ?? '',
    ])
    if (proofIdempotencyRef.current?.signature !== signature) {
      proofIdempotencyRef.current = {
        signature,
        key: createIdempotencyKey('proof'),
      }
    }

    setIsSubmittingProof(true)
    try {
      const { data: resData, error } = await supabase.functions.invoke('submit-payment-proof', {
        headers: {
          'Idempotency-Key': proofIdempotencyRef.current.key,
        },
        body: {
          token,
          reference_text: effectiveReference,
          image_base64: proofImage?.base64,
          image_mime: proofImage?.mime,
        },
      })
      if (error) throw error
      const payload = resData as { error?: string } | null
      if (payload?.error) throw new Error(payload.error)

      proofIdempotencyRef.current = null
      toast.success('Pago reportado. Quedó pendiente de confirmación.')
      setShowProofForm(false)
      setSelectedChannel(null)
      setReferenceText('')
      setProofImage(null)
      await queryClient.invalidateQueries({ queryKey: ['public-payment', token] })
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'No se pudo enviar el reporte')
    } finally {
      setIsSubmittingProof(false)
    }
  }

  const handleSubmitProof = async (e: FormEvent) => {
    e.preventDefault()
    await submitPaymentReport()
  }

  return (
    <main className="min-h-screen bg-[#f6f7fb] dark:bg-[#0a0b10] text-slate-900 dark:text-slate-100 py-8 px-4">
      <div className="max-w-lg mx-auto space-y-5">
        <div className="flex items-center justify-between">
          <div className="inline-flex items-center rounded-xl bg-white px-2.5 py-1 border border-slate-200/80 dark:border-white/10">
            <img
              src="/img/strimo-wordmark-light.png"
              alt="Strimo"
              className="h-7 w-auto object-contain"
            />
          </div>
          <ThemeToggle compact />
        </div>

        {isLoading ? (
          <div className="rounded-2xl border border-slate-200 dark:border-white/8 bg-white dark:bg-[#11131c] overflow-hidden">
            <div className="p-6 border-b border-slate-200 dark:border-white/8 space-y-3">
              <Skeleton className="h-3 w-32" />
              <Skeleton className="h-6 w-48" />
              <div className="pt-2 flex items-baseline justify-between">
                <Skeleton className="h-4 w-28" />
                <Skeleton className="h-8 w-32" />
              </div>
            </div>
            <div className="p-6 space-y-4">
              <Skeleton className="h-10 w-full" />
              <Skeleton className="h-10 w-full" />
            </div>
            <div className="p-6 bg-slate-50 dark:bg-white/[0.02] border-t border-slate-200 dark:border-white/8 flex flex-col items-center gap-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 w-full">
                <Skeleton className="h-12 w-full" />
                <Skeleton className="h-12 w-full" />
              </div>
              <Skeleton className="w-64 h-64 sm:w-72 sm:h-72 rounded-xl" />
            </div>
          </div>
        ) : isError || !data ? (
          <div className="rounded-2xl border border-slate-200 dark:border-white/8 bg-white dark:bg-[#11131c] p-8 text-center space-y-2">
            <h1 className="text-lg font-semibold">Enlace no disponible</h1>
            <p className="text-sm text-slate-500 dark:text-slate-400">
              Este enlace expiró o no es válido. Pide un nuevo recordatorio a quien administra tu grupo.
            </p>
          </div>
        ) : (
          <motion.div
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.24, ease: 'easeOut' }}
            className="rounded-2xl border border-slate-200 dark:border-white/8 bg-white dark:bg-[#11131c] overflow-hidden shadow-lg shadow-slate-950/5 dark:shadow-black/30"
          >
            <div className="p-6 border-b border-slate-200 dark:border-white/8">
              <p className="text-xs font-medium uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Cobro de {data.collector_name}
              </p>
              <h1 className="text-xl font-bold mt-1">Hola, {data.member_name}</h1>
              <div className="mt-4 flex items-baseline justify-between">
                <span className="text-sm text-slate-500 dark:text-slate-400">Total pendiente</span>
                <span className="font-mono tabular-nums text-3xl font-bold text-slate-900 dark:text-white">
                  {formatCOPPlain(normalizeCOP(Number(data.total_pending)))}
                </span>
              </div>
              {normalizeCOP(Number(data.monthly_savings ?? 0)) > 0 && (
                <div className="mt-3 inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-medium bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-200/80 dark:border-emerald-500/25">
                  <Sparkles size={13} />
                  Ahorras {formatCOPPlain(normalizeCOP(Number(data.monthly_savings ?? 0)))} este mes compartiendo este grupo
                </div>
              )}
            </div>

            {/* Desglose */}
            <div className="divide-y divide-slate-200 dark:divide-white/8 px-6">
              {data.charges.map((charge) => (
                <div key={charge.id} className="py-3.5 flex items-center justify-between gap-3">
                  <div>
                    <p className="text-sm font-medium text-slate-900 dark:text-white">
                      {charge.platform_name}
                    </p>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      Vence {format(new Date(`${charge.due_date}T12:00:00`), 'dd MMM yyyy', { locale: es })}
                      {charge.status === 'paid' ? ' · Pagado' : ''}
                    </p>
                  </div>
                  <span className="font-mono tabular-nums text-sm font-semibold text-slate-900 dark:text-white">
                    {formatCOPPlain(normalizeCOP(Number(charge.amount)))}
                  </span>
                </div>
              ))}
            </div>

            {/* Datos Bre-B y QR */}
            {(data.breb_key || data.qr_image_url) && (
              <div className="p-6 bg-slate-50 dark:bg-white/[0.02] border-t border-slate-200 dark:border-white/8 space-y-4">
                <p className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  Paga al instante con Bre-B
                </p>

                {data.breb_key && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <button
                      type="button"
                      onClick={() => void copyValue(data.breb_key!, 'key', 'Llave Bre-B')}
                      className="flex items-center justify-between gap-2 px-4 min-h-[48px] rounded-xl border border-indigo-200 dark:border-indigo-500/30 bg-indigo-50 dark:bg-indigo-500/15 text-indigo-800 dark:text-indigo-200 font-medium text-sm cursor-pointer hover:bg-indigo-100 dark:hover:bg-indigo-500/25 transition-colors"
                    >
                      <span className="font-mono font-semibold truncate">{data.breb_key}</span>
                      {copiedField === 'key' ? <Check size={16} /> : <Copy size={16} />}
                    </button>

                    <button
                      type="button"
                      onClick={() =>
                        void copyValue(
                          String(normalizeCOP(Number(data.total_pending))),
                          'amount',
                          'Monto exacto',
                        )
                      }
                      className="flex items-center justify-between gap-2 px-4 min-h-[48px] rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#181b27] text-slate-800 dark:text-slate-200 font-medium text-sm cursor-pointer hover:bg-slate-100 dark:hover:bg-white/10 transition-colors"
                    >
                      <span>Copiar monto exacto</span>
                      {copiedField === 'amount' ? <Check size={16} /> : <Copy size={16} />}
                    </button>
                  </div>
                )}

                {data.qr_image_url && (
                  <div className="flex flex-col items-center gap-3 pt-2">
                    <div className="relative w-64 sm:w-72 max-w-full min-h-[256px] rounded-xl bg-white border border-slate-200 dark:border-white/10 overflow-hidden flex items-center justify-center">
                      {!qrLoaded && (
                        <Skeleton className="absolute inset-0 rounded-xl" />
                      )}
                      <img
                        src={data.qr_image_url}
                        alt="Código QR Bre-B"
                        onLoad={() => setQrLoaded(true)}
                        className={`w-full h-auto rounded-xl transition-opacity duration-300 ${
                          qrLoaded ? 'opacity-100' : 'opacity-0'
                        }`}
                      />
                    </div>
                    <a
                      href={data.qr_image_url}
                      download="qr-breb.jpeg"
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-2 text-xs font-medium text-indigo-600 dark:text-indigo-400 hover:underline min-h-[40px]"
                    >
                      <Download size={14} />
                      Descargar imagen QR
                    </a>
                  </div>
                )}

                <p className="text-xs text-slate-500 dark:text-slate-400 text-center">
                  Abre la app de tu banco o billetera, elige transferir con llave Bre-B o escanea el QR.
                </p>
              </div>
            )}

            {/* Reportar pago / Comprobante */}
            {normalizeCOP(Number(data.total_pending)) > 0 && (
              <div className="p-6 border-t border-slate-200 dark:border-white/8 space-y-4">
                {data.pending_proof ? (
                  <div className="rounded-xl border border-amber-200 dark:border-amber-500/30 bg-amber-50/70 dark:bg-amber-500/10 p-4 space-y-1.5">
                    <div className="flex items-center gap-2 text-sm font-semibold text-amber-800 dark:text-amber-300">
                      <Clock size={16} />
                      Pago reportado · En verificación
                    </div>
                    <p className="text-xs text-amber-700/90 dark:text-amber-200/80">
                      Ya enviaste tu reporte para {data.collector_name}. En cuanto lo confirme quedará aplicado.
                    </p>
                    {data.pending_proof.ai_detected_amount ? (
                      <p className="text-xs font-mono text-amber-800 dark:text-amber-300 pt-1">
                        Monto detectado: {formatCOPPlain(normalizeCOP(Number(data.pending_proof.ai_detected_amount)))}
                      </p>
                    ) : null}
                  </div>
                ) : (
                  <div className="space-y-4">
                    <div className="space-y-2">
                      <p className="text-xs font-medium text-slate-600 dark:text-slate-400">
                        ¿Ya transferiste? Elige desde dónde pagaste{' '}
                        <span className="font-normal text-slate-500 dark:text-slate-400">(opcional)</span>
                      </p>
                      <div className="flex flex-wrap gap-2">
                        {PAYMENT_CHANNELS.map((channel) => {
                          const active = selectedChannel === channel
                          return (
                            <button
                              key={channel}
                              type="button"
                              onClick={() => setSelectedChannel(active ? null : channel)}
                              className={`px-3.5 min-h-[38px] rounded-full text-xs font-semibold border transition-colors cursor-pointer ${
                                active
                                  ? 'bg-indigo-600 border-indigo-600 text-white shadow-xs'
                                  : 'bg-slate-50 dark:bg-white/[0.04] border-slate-200 dark:border-white/10 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-white/[0.08]'
                              }`}
                            >
                              {channel}
                            </button>
                          )
                        })}
                      </div>
                    </div>

                    {!showProofForm ? (
                      <div className="space-y-2 text-center">
                        <Button
                          type="button"
                          className="w-full"
                          isLoading={isSubmittingProof}
                          onClick={() => void submitPaymentReport()}
                        >
                          <CheckCircle2 size={17} className="mr-2" />
                          {selectedChannel ? `Ya pagué por ${selectedChannel}` : 'Ya pagué'}
                        </Button>

                        <button
                          type="button"
                          onClick={() => setShowProofForm(true)}
                          className="inline-flex items-center justify-center gap-1.5 min-h-[38px] px-3 text-xs font-medium text-slate-500 dark:text-slate-400 hover:text-indigo-600 dark:hover:text-indigo-400 transition-colors cursor-pointer"
                        >
                          <Upload size={14} />
                          Adjuntar captura o nota (opcional)
                        </button>
                      </div>
                    ) : (
                      <form onSubmit={(e) => void handleSubmitProof(e)} className="space-y-3.5 pt-2 border-t border-slate-200/80 dark:border-white/8">
                        <div className="flex items-center justify-between">
                          <p className="text-sm font-semibold text-slate-900 dark:text-white">
                            Adjuntar comprobante (opcional)
                          </p>
                          <button
                            type="button"
                            onClick={() => setShowProofForm(false)}
                            className="text-xs text-slate-500 hover:text-slate-800 dark:hover:text-slate-200 cursor-pointer"
                          >
                            Cerrar
                          </button>
                        </div>

                        <label className="block">
                          <span className="text-xs font-medium text-slate-600 dark:text-slate-400 inline-flex items-center gap-1.5">
                            Pantallazo del comprobante
                            <span className="text-[11px] font-normal text-slate-500 dark:text-slate-400">(Opcional)</span>
                          </span>
                          <input
                            type="file"
                            accept="image/*"
                            onChange={(e) => void handleSelectProofImage(e)}
                            className="mt-1.5 block w-full text-xs text-slate-600 dark:text-slate-300 file:mr-3 file:py-2 file:px-3.5 file:rounded-xl file:border file:border-indigo-200 dark:file:border-indigo-500/30 file:text-xs file:font-semibold file:bg-indigo-50 file:text-indigo-700 hover:file:bg-indigo-100 dark:file:bg-indigo-500/15 dark:file:text-indigo-300 dark:hover:file:bg-indigo-500/25 file:transition-colors file:cursor-pointer cursor-pointer"
                          />
                        </label>

                        {proofImage && (
                          <div className="rounded-xl border border-slate-200 dark:border-white/10 p-2 bg-slate-50 dark:bg-white/[0.02] flex items-center gap-3">
                            <img
                              src={proofImage.previewUrl}
                              alt="Vista previa comprobante"
                              className="w-16 h-16 rounded-lg object-cover border border-slate-200 dark:border-white/10"
                            />
                            <div className="min-w-0 flex-1">
                              <p className="text-xs font-medium text-slate-700 dark:text-slate-200">
                                Comprobante listo para enviar
                              </p>
                              <button
                                type="button"
                                onClick={() => setProofImage(null)}
                                className="text-xs text-red-600 dark:text-red-400 hover:underline mt-0.5 cursor-pointer"
                              >
                                Quitar imagen
                              </button>
                            </div>
                          </div>
                        )}

                        <div>
                          <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                            Nota o referencia{' '}
                            <span className="font-normal text-slate-500 dark:text-slate-400">(Opcional)</span>
                          </label>
                          <input
                            type="text"
                            value={referenceText}
                            onChange={(e) => setReferenceText(e.target.value)}
                            placeholder="Ej: Ref #M12345"
                            className="w-full h-11 px-3.5 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#181b27] text-sm text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-500/40"
                          />
                        </div>

                        <Button type="submit" isLoading={isSubmittingProof} className="w-full">
                          <CheckCircle2 size={17} className="mr-2" />
                          {proofImage
                            ? 'Enviar comprobante y avisar'
                            : selectedChannel
                              ? `Confirmar pago por ${selectedChannel}`
                              : 'Confirmar que ya pagué'}
                        </Button>
                      </form>
                    )}
                  </div>
                )}
              </div>
            )}

            {/* Tus pagos anteriores */}
            {data.recent_payments && data.recent_payments.length > 0 && (
              <div className="border-t border-slate-200 dark:border-white/8">
                <button
                  type="button"
                  onClick={() => setShowPastPayments((prev) => !prev)}
                  className="w-full px-6 py-4 flex items-center justify-between gap-3 text-left hover:bg-slate-50 dark:hover:bg-white/[0.02] transition-colors cursor-pointer"
                >
                  <span className="inline-flex items-center gap-2 text-sm font-medium text-slate-700 dark:text-slate-200">
                    <History size={16} className="text-indigo-500" />
                    Tus pagos anteriores ({data.recent_payments.length})
                  </span>
                  <ChevronDown
                    size={18}
                    className={`text-slate-400 transition-transform duration-200 ${
                      showPastPayments ? 'rotate-180' : ''
                    }`}
                  />
                </button>

                {showPastPayments && (
                  <div className="px-6 pb-5 divide-y divide-slate-200 dark:divide-white/8">
                    {data.recent_payments.map((payment) => (
                      <div key={payment.id} className="py-2.5 flex items-center justify-between gap-3">
                        <div className="min-w-0">
                          <p className="text-sm font-medium text-slate-800 dark:text-slate-200 truncate">
                            {payment.platform_name}
                          </p>
                          <p className="text-xs text-slate-500 dark:text-slate-400">
                            {payment.payment_date
                              ? `Pagado ${format(new Date(payment.payment_date), 'dd MMM yyyy', { locale: es })}`
                              : 'Pago confirmado'}
                          </p>
                        </div>
                        <span className="font-mono tabular-nums text-sm font-semibold text-emerald-700 dark:text-emerald-400 whitespace-nowrap">
                          {formatCOPPlain(normalizeCOP(Number(payment.amount_paid)))}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </motion.div>
        )}
      </div>
    </main>
  )
}
