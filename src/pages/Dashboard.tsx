import { useMemo, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { Wallet, AlertCircle, CheckCircle2, Mail, Trash2, Send, Copy, MessageSquareText, Plus, QrCode, ArrowRight, FileCheck2, Eye, Check, X, Sparkles } from 'lucide-react'
import { format } from 'date-fns'
import { es } from 'date-fns/locale'
import { toast } from 'sonner'
import { supabase } from '../lib/supabase'
import { generateMonthlyCharges } from '../lib/billing'
import { calculateMonthlySavings, formatCOPPlain, normalizeCOP } from '../lib/money'
import { createIdempotencyKey, createStablePayloadSignature } from '../lib/idempotency'
import { formatMonthYearShort } from '../lib/rotation'
import { createPaymentLink } from '../lib/paymentLinks'
import { generateWhatsAppMessage } from '../lib/whatsappTemplate'
import { useUserSettings } from '../hooks/useUserSettings'
import { Button } from '../components/ui/Button'
import { Modal } from '../components/ui/Modal'
import { ConfirmDialog } from '../components/ui/ConfirmDialog'
import { ChargeSelectionModal } from '../components/ChargeSelectionModal'
import { GenerateChargesModal } from '../components/GenerateChargesModal'
import { PaymentHistoryModal } from '../components/PaymentHistoryModal'
import { OnboardingAIModal } from '../components/OnboardingAIModal'

interface PendingChargeItem {
  id: string
  member_id: string | null
  platform_id: string | null
  amount: number
  due_date: string
  month: number
  year: number
  last_reminder_at: string | null
  last_reminder_type: string | null
  members: { id: string; name: string; email: string | null; phone: string | null; avatar_url: string | null } | null
  platforms: { name: string } | null
}

interface PendingProofItem {
  id: string
  member_id: string
  charge_ids: string[]
  expected_amount: number
  reference_text: string | null
  proof_image_path: string | null
  ai_detected_amount: number | null
  ai_detected_date: string | null
  ai_detected_reference: string | null
  ai_confidence: string | null
  ai_notes: string | null
  created_at: string
  members: { name: string; avatar_url: string | null } | null
}

interface PaymentHistoryItem {
  id: string
  amount_paid: number
  payment_date: string | null
  charges: {
    platforms: { name: string } | null
    members: { name: string } | null
  } | null
}

interface ChargeGroup {
  memberId: string
  member: { id: string; name: string; email: string | null; phone: string | null; avatar_url: string | null }
  totalAmount: number
  platforms: string[]
  chargeIds: string[]
  dueDate: string
  lastReminderAt: string | null
  charges: PendingChargeItem[]
}

const MemberAvatar = ({ name, avatarUrl }: { name: string; avatarUrl?: string | null }) => {
  const [imgError, setImgError] = useState(false)

  return (
    <div className="w-10 h-10 rounded-full bg-indigo-50 dark:bg-indigo-500/15 text-indigo-700 dark:text-indigo-300 font-semibold text-sm flex items-center justify-center flex-shrink-0 overflow-hidden">
      {avatarUrl && !imgError ? (
        <img
          src={avatarUrl}
          alt={name}
          onError={() => setImgError(true)}
          className="w-full h-full object-cover"
        />
      ) : (
        name.charAt(0).toUpperCase()
      )}
    </div>
  )
}

const getDueStatus = (dueDateIso: string): { label: string; className: string } => {
  const today = new Date()
  const todayIso = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`
  const diffDays = Math.round(
    (new Date(`${dueDateIso}T00:00:00Z`).getTime() - new Date(`${todayIso}T00:00:00Z`).getTime()) / 86_400_000,
  )

  if (diffDays < 0) {
    return {
      label: `Vencido (${Math.abs(diffDays)}d)`,
      className: 'bg-red-50 dark:bg-red-500/15 text-red-700 dark:text-red-400',
    }
  }
  if (diffDays === 0) {
    return {
      label: 'Vence hoy',
      className: 'bg-amber-50 dark:bg-amber-500/15 text-amber-700 dark:text-amber-400',
    }
  }
  if (diffDays <= 5) {
    return {
      label: `En ${diffDays}d`,
      className: 'bg-amber-50 dark:bg-amber-500/15 text-amber-700 dark:text-amber-400',
    }
  }
  return {
    label: format(new Date(`${dueDateIso}T12:00:00`), 'dd MMM', { locale: es }),
    className: 'bg-slate-100 dark:bg-white/10 text-slate-600 dark:text-slate-300',
  }
}

export const Dashboard = () => {
  const queryClient = useQueryClient()
  const { settings, isLoading: isLoadingSettings } = useUserSettings()

  const [isGenerateModalOpen, setIsGenerateModalOpen] = useState(false)
  const [isHistoryModalOpen, setIsHistoryModalOpen] = useState(false)
  const [isOnboardingAIOpen, setIsOnboardingAIOpen] = useState(false)
  const [isGeneratingCharges, setIsGeneratingCharges] = useState(false)
  const [sendingEmailFor, setSendingEmailFor] = useState<string | null>(null)
  const [isSendingWhatsApp, setIsSendingWhatsApp] = useState(false)
  const [isProcessingPayment, setIsProcessingPayment] = useState(false)
  const [groupToDelete, setGroupToDelete] = useState<ChargeGroup | null>(null)
  const [isDeletingGroup, setIsDeletingGroup] = useState(false)

  const [groupSummaryText, setGroupSummaryText] = useState<string | null>(null)
  const [isLoadingGroupSummary, setIsLoadingGroupSummary] = useState(false)
  const [resolvingProofId, setResolvingProofId] = useState<string | null>(null)
  const [proofPreview, setProofPreview] = useState<{ memberName: string; imageUrl: string } | null>(null)
  const [isLoadingProofPreview, setIsLoadingProofPreview] = useState(false)
  const paymentIdempotencyRef = useRef<{ signature: string; key: string } | null>(null)

  const [selectionModal, setSelectionModal] = useState<{
    mode: 'whatsapp' | 'payment'
    group: ChargeGroup
  } | null>(null)

  const { data: platforms = [] } = useQuery({
    queryKey: ['platforms'],
    queryFn: async () => {
      const { data, error } = await supabase.from('platforms').select('*')
      if (error) throw error
      return data ?? []
    },
  })

  const { data: pendingCharges = [] } = useQuery({
    queryKey: ['charges', 'pending'],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('charges')
        .select('id, member_id, platform_id, amount, due_date, month, year, last_reminder_at, last_reminder_type, members(id, name, email, phone, avatar_url), platforms(name)')
        .eq('status', 'pending')
        .order('due_date', { ascending: true })
      if (error) throw error
      return (data ?? []) as unknown as PendingChargeItem[]
    },
  })

  const { data: pendingProofs = [] } = useQuery({
    queryKey: ['payment_proofs', 'pending_review'],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('payment_proofs')
        .select('id, member_id, charge_ids, expected_amount, reference_text, proof_image_path, ai_detected_amount, ai_detected_date, ai_detected_reference, ai_confidence, ai_notes, created_at, members(name, avatar_url)')
        .eq('status', 'pending_review')
        .order('created_at', { ascending: false })
      if (error) throw error
      return (data ?? []) as unknown as PendingProofItem[]
    },
  })

  const { data: payHistory = [] } = useQuery({
    queryKey: ['payment_history'],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('payment_history')
        .select('id, amount_paid, payment_date, charges(platforms(name), members(name))')
        .order('payment_date', { ascending: false })
        .limit(6)
      if (error) throw error
      return (data ?? []) as unknown as PaymentHistoryItem[]
    },
  })

  const now = new Date()
  const currentMonth = now.getMonth() + 1
  const currentYear = now.getFullYear()

  const { data: activePeriodSummary } = useQuery({
    queryKey: ['charges', 'month-summary', currentMonth, currentYear],
    queryFn: async () => {
      const { data: currentRows, error: currentErr } = await supabase
        .from('charges')
        .select('amount, status')
        .eq('month', currentMonth)
        .eq('year', currentYear)
      if (currentErr) throw currentErr

      if (currentRows && currentRows.length > 0) {
        return { month: currentMonth, year: currentYear, rows: currentRows }
      }

      const { data: latestRow, error: latestErr } = await supabase
        .from('charges')
        .select('month, year')
        .order('year', { ascending: false })
        .order('month', { ascending: false })
        .limit(1)
        .maybeSingle()
      if (latestErr) throw latestErr

      if (!latestRow) {
        return { month: currentMonth, year: currentYear, rows: [] }
      }

      const { data: fallbackRows, error: fallbackErr } = await supabase
        .from('charges')
        .select('amount, status')
        .eq('month', latestRow.month)
        .eq('year', latestRow.year)
      if (fallbackErr) throw fallbackErr

      return { month: latestRow.month, year: latestRow.year, rows: fallbackRows ?? [] }
    },
  })

  const collectionStats = useMemo(() => {
    const rows = activePeriodSummary?.rows ?? []
    let billed = 0
    let collected = 0
    for (const row of rows) {
      const amount = normalizeCOP(Number(row.amount))
      billed += amount
      if (row.status === 'paid') collected += amount
    }
    const pct = billed > 0 ? Math.min(100, Math.round((collected / billed) * 100)) : 0
    const periodLabel = activePeriodSummary
      ? formatMonthYearShort(activePeriodSummary.month, activePeriodSummary.year)
      : formatMonthYearShort(currentMonth, currentYear)
    return { billed, collected, pct, periodLabel }
  }, [activePeriodSummary, currentMonth, currentYear])

  const groupedChargesList = useMemo(() => {
    const acc = new Map<string, ChargeGroup>()

    for (const charge of pendingCharges) {
      if (!charge.member_id || !charge.members) continue
      const existing = acc.get(charge.member_id)
      const amount = normalizeCOP(Number(charge.amount))
      const platformName = charge.platforms?.name ?? 'Suscripción'

      if (!existing) {
        acc.set(charge.member_id, {
          memberId: charge.member_id,
          member: charge.members,
          totalAmount: amount,
          platforms: [platformName],
          chargeIds: [charge.id],
          dueDate: charge.due_date,
          lastReminderAt: charge.last_reminder_at,
          charges: [charge],
        })
      } else {
        existing.totalAmount += amount
        existing.platforms.push(platformName)
        existing.chargeIds.push(charge.id)
        existing.charges.push(charge)
        if (charge.due_date < existing.dueDate) existing.dueDate = charge.due_date
        if (
          charge.last_reminder_at &&
          (!existing.lastReminderAt || charge.last_reminder_at > existing.lastReminderAt)
        ) {
          existing.lastReminderAt = charge.last_reminder_at
        }
      }
    }

    return Array.from(acc.values())
  }, [pendingCharges])

  const totalPendingAmount = useMemo(
    () => groupedChargesList.reduce((sum, g) => sum + g.totalAmount, 0),
    [groupedChargesList],
  )

  const totalPlatformsCost = useMemo(
    () => platforms.reduce((sum, p) => sum + normalizeCOP(Number(p.cost)), 0),
    [platforms],
  )

  const groupSavingsAmount = useMemo(() => {
    const costByPlatform = new Map(platforms.map((p) => [p.id, Number(p.cost)]))
    return calculateMonthlySavings(
      pendingCharges.map((c) => ({
        platformCost: c.platform_id ? (costByPlatform.get(c.platform_id) ?? Number(c.amount)) : Number(c.amount),
        chargeAmount: Number(c.amount),
      })),
    )
  }, [platforms, pendingCharges])

  const nextDue = pendingCharges[0]

  const handleOpenProofPreview = async (proof: PendingProofItem) => {
    if (!proof.proof_image_path) return
    setIsLoadingProofPreview(true)
    try {
      const { data, error } = await supabase.storage
        .from('payment-proofs')
        .createSignedUrl(proof.proof_image_path, 300)
      if (error || !data?.signedUrl) throw error ?? new Error('No se pudo generar vista previa')
      setProofPreview({ memberName: proof.members?.name ?? 'Miembro', imageUrl: data.signedUrl })
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Error cargando comprobante')
    } finally {
      setIsLoadingProofPreview(false)
    }
  }

  const handleResolveProof = async (proofId: string, action: 'approve' | 'reject') => {
    setResolvingProofId(proofId)
    try {
      const { data: paidCount, error } = await supabase.rpc('resolve_payment_proof', {
        p_proof_id: proofId,
        p_action: action,
      })
      if (error) throw error
      if (action === 'approve') {
        toast.success(`Comprobante aprobado (${paidCount ?? 1} cobro(s) conciliados)`)
      } else {
        toast.info('Comprobante rechazado; el cobro sigue pendiente')
      }
      queryClient.invalidateQueries({ queryKey: ['payment_proofs'] })
      queryClient.invalidateQueries({ queryKey: ['charges'] })
      queryClient.invalidateQueries({ queryKey: ['payment_history'] })
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Error procesando comprobante')
    } finally {
      setResolvingProofId(null)
    }
  }

  const handleConfirmGenerateCharges = async (month: number, year: number) => {
    setIsGeneratingCharges(true)
    try {
      const result = await generateMonthlyCharges(month, year)
      toast.success(`Generados ${result.created} cobros nuevos (${result.skipped} ya existentes omitidos)`)
      queryClient.invalidateQueries({ queryKey: ['charges'] })
      queryClient.invalidateQueries({ queryKey: ['charges-preview'] })
      setIsGenerateModalOpen(false)
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Error generando cobros'
      toast.error(message)
    } finally {
      setIsGeneratingCharges(false)
    }
  }

  const handleConfirmWhatsApp = async (chargeIds: string[]) => {
    if (!selectionModal) return
    const { group } = selectionModal
    const selectedCharges = group.charges.filter((c) => chargeIds.includes(c.id))
    const selectedTotal = selectedCharges.reduce((sum, c) => sum + normalizeCOP(Number(c.amount)), 0)
    const dueDateFormatted = format(new Date(`${group.dueDate}T12:00:00`), 'dd/MM/yyyy')
    const chargesPayload = selectedCharges.map((c) => ({
      platformName: c.platforms?.name ?? 'Suscripción',
      amount: normalizeCOP(Number(c.amount)),
    }))

    const popup = window.open('', '_blank')
    setIsSendingWhatsApp(true)

    try {
      const paymentUrl = await createPaymentLink(group.memberId, chargeIds)
      let message: string | null = null

      try {
        const { data, error } = await supabase.functions.invoke('generate-group-reminder', {
          body: {
            mode: 'individual',
            member_id: group.memberId,
            member_name: group.member.name,
            charges: chargesPayload,
            total_amount: selectedTotal,
            due_date: dueDateFormatted,
            payment_url: paymentUrl,
          },
        })
        if (!error) {
          const payload = data as { message?: string } | null
          if (payload?.message) message = payload.message
        }
      } catch {
        // Fallback determinístico si Groq/Edge Function no responde
      }

      if (!message) {
        message = generateWhatsAppMessage({
          memberName: group.member.name,
          charges: chargesPayload,
          totalAmount: selectedTotal,
          dueDate: dueDateFormatted,
          brebKey: settings?.breb_key,
          paymentUrl,
        })
      }

      const phone = (group.member.phone ?? '').replace(/\D/g, '')
      const waUrl = `https://api.whatsapp.com/send?phone=${phone}&text=${encodeURIComponent(message)}`
      if (popup && !popup.closed) {
        popup.location.href = waUrl
      } else {
        window.open(waUrl, '_blank')
      }
      setSelectionModal(null)
    } finally {
      setIsSendingWhatsApp(false)
    }
  }

  const handleConfirmPayment = async (chargeIds: string[]) => {
    if (!selectionModal) return
    const sortedIds = [...chargeIds].sort()
    const signature = createStablePayloadSignature([sortedIds])
    if (paymentIdempotencyRef.current?.signature !== signature) {
      paymentIdempotencyRef.current = {
        signature,
        key: createIdempotencyKey('pay'),
      }
    }

    setIsProcessingPayment(true)
    try {
      const { data: paidCount, error } = await supabase.rpc('record_charges_payment', {
        p_charge_ids: chargeIds,
        p_method: 'manual',
        p_notes: 'Pago registrado desde Dashboard',
        p_idempotency_key: paymentIdempotencyRef.current.key,
      })
      if (error) throw error

      paymentIdempotencyRef.current = null
      toast.success(`${paidCount ?? chargeIds.length} cobro(s) registrado(s) como pagado(s)`)
      queryClient.invalidateQueries({ queryKey: ['charges'] })
      queryClient.invalidateQueries({ queryKey: ['payment_history'] })
      setSelectionModal(null)
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Error registrando el pago'
      toast.error(message)
    } finally {
      setIsProcessingPayment(false)
    }
  }

  const handleDeleteChargeGroup = async () => {
    if (!groupToDelete) return
    setIsDeletingGroup(true)
    try {
      const { error } = await supabase.from('charges').delete().in('id', groupToDelete.chargeIds)
      if (error) throw error
      toast.success('Cobros eliminados')
      queryClient.invalidateQueries({ queryKey: ['charges'] })
      setGroupToDelete(null)
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Error al eliminar los cobros'
      toast.error(message)
    } finally {
      setIsDeletingGroup(false)
    }
  }

  const handleSendManualEmail = async (memberId: string) => {
    setSendingEmailFor(memberId)
    try {
      const { data, error } = await supabase.functions.invoke('process-reminders', {
        body: { member_id: memberId },
      })

      if (error) throw error

      const responseData = data as {
        processed?: number
        failed?: number
        details?: { status: string; error?: string }[]
      } | null

      if (responseData?.processed && responseData.processed > 0) {
        toast.success('Correo enviado con detalle de pago y QR')
        queryClient.invalidateQueries({ queryKey: ['charges'] })
      } else {
        const reason = responseData?.details?.[0]?.error || 'No se pudo enviar el correo'
        toast.error(reason)
      }
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Error conectando con el servicio de correo'
      toast.error(message)
    } finally {
      setSendingEmailFor(null)
    }
  }

  const handleOpenGroupSummary = async () => {
    if (groupedChargesList.length === 0) {
      toast.info('No hay cobros pendientes para resumir.')
      return
    }
    setIsLoadingGroupSummary(true)
    try {
      const { data, error } = await supabase.functions.invoke('generate-group-reminder')
      if (error) throw error
      const payload = data as { message?: string; error?: string } | null
      if (!payload?.message) throw new Error(payload?.error || 'Respuesta vacía del servicio')
      setGroupSummaryText(payload.message)
    } catch (error) {
      const message = error instanceof Error ? error.message : 'No se pudo generar el resumen grupal'
      toast.error(message)
    } finally {
      setIsLoadingGroupSummary(false)
    }
  }

  return (
    <div className="space-y-8">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-white">
            Dashboard
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
            Control mensual de cobros, pagos y recordatorios.
          </p>
        </div>
        <div className="flex flex-wrap gap-2.5">
          <Button
            type="button"
            variant="outline"
            onClick={() => setIsOnboardingAIOpen(true)}
          >
            <Sparkles size={16} className="mr-2" />
            Configurar con IA
          </Button>
          {groupedChargesList.length > 0 && (
            <Button
              type="button"
              variant="secondary"
              onClick={() => void handleOpenGroupSummary()}
              isLoading={isLoadingGroupSummary}
            >
              <MessageSquareText size={16} className="mr-2" />
              Resumen grupal
            </Button>
          )}
          <Button type="button" onClick={() => setIsGenerateModalOpen(true)}>
            <Plus size={16} className="mr-2" />
            Generar Cobros
          </Button>
        </div>
      </div>

      {/* Aviso de onboarding Bre-B / QR para cuentas nuevas sin configurar */}
      {!isLoadingSettings && (!settings?.breb_key || !settings?.qr_image_url) && (
        <div className="rounded-2xl border border-indigo-200 dark:border-indigo-500/30 bg-indigo-50/70 dark:bg-indigo-500/10 px-5 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start sm:items-center gap-3">
            <QrCode size={20} className="text-indigo-600 dark:text-indigo-400 flex-shrink-0 mt-0.5 sm:mt-0" />
            <div>
              <p className="text-sm font-semibold text-slate-900 dark:text-white">
                Configura tu llave Bre-B y código QR
              </p>
              <p className="text-xs text-slate-600 dark:text-slate-300 mt-0.5">
                Completa tus datos de cobro para que aparezcan automáticamente en tus mensajes de WhatsApp, correos y enlaces de pago.
              </p>
            </div>
          </div>
          <Link
            to="/settings"
            className="inline-flex items-center justify-center gap-1.5 px-4 min-h-[44px] rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold transition-colors whitespace-nowrap"
          >
            Configurar ahora
            <ArrowRight size={14} />
          </Link>
        </div>
      )}

      {/* KPIs Financieros */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="rounded-2xl border border-slate-200 dark:border-white/8 bg-white dark:bg-[#11131c] p-5 transition-all duration-200 hover:-translate-y-0.5 hover:border-indigo-300 dark:hover:border-indigo-500/30 hover:shadow-md hover:shadow-indigo-950/5 dark:hover:shadow-black/30">
          <div className="flex items-center justify-between mb-3">
            <span className="text-xs font-medium uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Costo Plataformas
            </span>
            <Wallet size={18} className="text-indigo-600 dark:text-indigo-400" />
          </div>
          <p className="font-mono tabular-nums text-2xl font-bold text-slate-900 dark:text-white">
            {formatCOPPlain(totalPlatformsCost)}
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            {platforms.length} plataformas configuradas
            {groupSavingsAmount > 0 ? ` · Ahorro del grupo: ${formatCOPPlain(groupSavingsAmount)}` : ''}
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200 dark:border-white/8 bg-white dark:bg-[#11131c] p-5 transition-all duration-200 hover:-translate-y-0.5 hover:border-indigo-300 dark:hover:border-indigo-500/30 hover:shadow-md hover:shadow-indigo-950/5 dark:hover:shadow-black/30">
          <div className="flex items-center justify-between mb-3">
            <span className="text-xs font-medium uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Pendiente por Cobrar
            </span>
            <AlertCircle size={18} className="text-amber-600 dark:text-amber-400" />
          </div>
          <p className="font-mono tabular-nums text-2xl font-bold text-slate-900 dark:text-white">
            {formatCOPPlain(totalPendingAmount)}
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            {pendingCharges.length} recibo(s) en {groupedChargesList.length} miembro(s)
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200 dark:border-white/8 bg-white dark:bg-[#11131c] p-5 transition-all duration-200 hover:-translate-y-0.5 hover:border-indigo-300 dark:hover:border-indigo-500/30 hover:shadow-md hover:shadow-indigo-950/5 dark:hover:shadow-black/30">
          <div className="flex items-center justify-between mb-3">
            <span className="text-xs font-medium uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Recaudo · {collectionStats.periodLabel}
            </span>
            <CheckCircle2 size={18} className="text-emerald-600 dark:text-emerald-400" />
          </div>
          <div className="flex items-baseline justify-between gap-2">
            <p className="font-mono tabular-nums text-2xl font-bold text-slate-900 dark:text-white">
              {collectionStats.pct}%
            </p>
            <span className="font-mono tabular-nums text-xs text-slate-500 dark:text-slate-400">
              {formatCOPPlain(collectionStats.collected)} / {formatCOPPlain(collectionStats.billed)}
            </span>
          </div>
          <div className="mt-2.5 h-2 w-full rounded-full bg-slate-100 dark:bg-white/10 overflow-hidden">
            <div
              className="h-full rounded-full bg-emerald-600 dark:bg-emerald-500 transition-all duration-300"
              style={{ width: `${collectionStats.pct}%` }}
            />
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-2 truncate">
            {nextDue
              ? `Próximo corte: ${nextDue.platforms?.name ?? 'Suscripción'} (${format(new Date(`${nextDue.due_date}T12:00:00`), 'dd MMM', { locale: es })})`
              : 'Sin vencimientos pendientes'}
          </p>
        </div>
      </div>

      {/* Pagos por verificar (comprobantes reportados desde /pagar/:token) */}
      {pendingProofs.length > 0 && (
        <section className="rounded-2xl border border-indigo-200 dark:border-indigo-500/30 bg-white dark:bg-[#11131c] overflow-hidden">
          <div className="px-5 py-4 border-b border-indigo-100 dark:border-indigo-500/20 bg-indigo-50/60 dark:bg-indigo-500/10 flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <FileCheck2 size={18} className="text-indigo-600 dark:text-indigo-400" />
              <div>
                <h2 className="text-base font-semibold text-slate-900 dark:text-white">
                  Pagos por verificar ({pendingProofs.length})
                </h2>
                <p className="text-xs text-slate-600 dark:text-slate-400">
                  Comprobantes reportados por miembros con lectura asistida por IA.
                </p>
              </div>
            </div>
          </div>

          <div className="divide-y divide-slate-200 dark:divide-white/8">
            {pendingProofs.map((proof) => {
              const expected = normalizeCOP(Number(proof.expected_amount))
              const detected = proof.ai_detected_amount !== null ? normalizeCOP(Number(proof.ai_detected_amount)) : null
              const matchesExpected = detected !== null && detected === expected

              return (
                <div
                  key={proof.id}
                  className="px-5 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                >
                  <div className="flex items-start gap-3.5 min-w-0 flex-1">
                    <MemberAvatar
                      name={proof.members?.name ?? 'Miembro'}
                      avatarUrl={proof.members?.avatar_url}
                    />
                    <div className="space-y-1 min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="font-semibold text-sm sm:text-base text-slate-900 dark:text-white">
                          {proof.members?.name ?? 'Miembro'}
                        </p>
                      <span className="font-mono text-xs font-semibold text-slate-700 dark:text-slate-300">
                        Esperado: {formatCOPPlain(expected)}
                      </span>
                      {detected !== null && (
                        <span
                          className={`text-[11px] font-medium px-2 py-0.5 rounded-full ${
                            matchesExpected
                              ? 'bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                              : 'bg-amber-50 dark:bg-amber-500/15 text-amber-700 dark:text-amber-300'
                          }`}
                        >
                          IA detectó: {formatCOPPlain(detected)}
                        </span>
                      )}
                    </div>

                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      {proof.reference_text ? `Ref: ${proof.reference_text} · ` : ''}
                      {proof.ai_detected_reference ? `Comprobante #${proof.ai_detected_reference} · ` : ''}
                      {proof.ai_detected_date ? `${proof.ai_detected_date} · ` : ''}
                      {format(new Date(proof.created_at), 'dd MMM HH:mm', { locale: es })}
                    </p>
                    {proof.ai_notes && (
                      <p className="text-xs text-slate-600 dark:text-slate-300">{proof.ai_notes}</p>
                    )}
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    {proof.proof_image_path && (
                      <Button
                        type="button"
                        size="sm"
                        variant="secondary"
                        disabled={isLoadingProofPreview}
                        onClick={() => void handleOpenProofPreview(proof)}
                      >
                        <Eye size={15} className="mr-1.5" />
                        Ver
                      </Button>
                    )}
                    <Button
                      type="button"
                      size="sm"
                      disabled={resolvingProofId === proof.id}
                      onClick={() => void handleResolveProof(proof.id, 'approve')}
                    >
                      <Check size={15} className="mr-1.5" />
                      Aprobar
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant="danger"
                      disabled={resolvingProofId === proof.id}
                      onClick={() => void handleResolveProof(proof.id, 'reject')}
                      aria-label="Rechazar comprobante"
                      title="Rechazar comprobante"
                    >
                      <X size={15} />
                    </Button>
                  </div>
                </div>
              )
            })}
          </div>
        </section>
      )}

      {/* Cobros Pendientes (Lista plana con divisores, sin cards anidadas) */}
      <section className="rounded-2xl border border-slate-200 dark:border-white/8 bg-white dark:bg-[#11131c] overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 dark:border-white/8 flex items-center justify-between">
          <div>
            <h2 className="text-base font-semibold text-slate-900 dark:text-white">
              Cobros Pendientes ({groupedChargesList.length})
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Cobra por WhatsApp o correo con llave Bre-B y QR incluidos.
            </p>
          </div>
        </div>

        {groupedChargesList.length > 0 ? (
          <div className="divide-y divide-slate-200 dark:divide-white/8">
            {groupedChargesList.map((group) => {
              const status = getDueStatus(group.dueDate)
              return (
                <div
                  key={group.memberId}
                  className="px-5 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4 hover:bg-slate-50/70 dark:hover:bg-white/[0.02] transition-colors"
                >
                  <div className="flex items-start sm:items-center gap-3.5 min-w-0 flex-1">
                    <MemberAvatar name={group.member.name} avatarUrl={group.member.avatar_url} />
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="font-semibold text-slate-900 dark:text-white text-sm sm:text-base truncate">
                          {group.member.name}
                        </p>
                        <span className={`text-[11px] font-medium px-2 py-0.5 rounded-full ${status.className}`}>
                          {status.label}
                        </span>
                      </div>
                      <p className="text-xs text-slate-500 dark:text-slate-400 truncate mt-0.5">
                        {group.platforms.join(' · ')}
                        {group.lastReminderAt
                          ? ` · Último aviso: ${format(new Date(group.lastReminderAt), 'dd MMM', { locale: es })}`
                          : ''}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center justify-between sm:justify-end gap-3">
                    <span className="font-mono tabular-nums font-bold text-slate-900 dark:text-white text-base">
                      {formatCOPPlain(group.totalAmount)}
                    </span>

                    <div className="flex items-center gap-1.5">
                      {group.member.phone && (
                        <button
                          type="button"
                          onClick={() => setSelectionModal({ mode: 'whatsapp', group })}
                          aria-label={`Cobrar por WhatsApp a ${group.member.name}`}
                          title="Enviar cobro por WhatsApp"
                          className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-xl bg-emerald-50 dark:bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 hover:bg-emerald-100 dark:hover:bg-emerald-500/20 transition-colors cursor-pointer"
                        >
                          <Send size={17} />
                        </button>
                      )}
                      {group.member.email && (
                        <button
                          type="button"
                          onClick={() => void handleSendManualEmail(group.memberId)}
                          disabled={sendingEmailFor === group.memberId}
                          aria-label={`Enviar correo a ${group.member.name}`}
                          title="Enviar correo con QR y llave Bre-B"
                          className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-xl bg-indigo-50 dark:bg-indigo-500/10 text-indigo-700 dark:text-indigo-400 hover:bg-indigo-100 dark:hover:bg-indigo-500/20 transition-colors disabled:opacity-50 cursor-pointer"
                        >
                          <Mail size={17} className={sendingEmailFor === group.memberId ? 'animate-pulse' : ''} />
                        </button>
                      )}
                      <Button
                        type="button"
                        size="sm"
                        onClick={() => setSelectionModal({ mode: 'payment', group })}
                        aria-label={`Registrar pago de ${group.member.name}`}
                        title="Registrar pago"
                      >
                        <CheckCircle2 size={17} />
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        variant="danger"
                        onClick={() => setGroupToDelete(group)}
                        aria-label={`Eliminar cobros de ${group.member.name}`}
                        title="Eliminar cobros pendientes"
                      >
                        <Trash2 size={17} />
                      </Button>
                    </div>
                  </div>
                </div>
              )
            })}
          </div>
        ) : (
          <div className="px-5 py-12 text-center">
            <p className="text-sm font-medium text-slate-700 dark:text-slate-300">
              No hay cobros pendientes en este momento.
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
              Usa "Generar Cobros" cuando empiece el nuevo periodo.
            </p>
          </div>
        )}
      </section>

      {/* Historial Reciente */}
      <section className="rounded-2xl border border-slate-200 dark:border-white/8 bg-white dark:bg-[#11131c] overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 dark:border-white/8 flex items-center justify-between gap-3">
          <h2 className="text-base font-semibold text-slate-900 dark:text-white">Últimos Pagos</h2>
          {payHistory.length > 0 && (
            <button
              type="button"
              onClick={() => setIsHistoryModalOpen(true)}
              className="text-xs font-medium text-indigo-600 dark:text-indigo-400 hover:underline cursor-pointer min-h-[36px] px-2"
            >
              Ver historial completo
            </button>
          )}
        </div>

        {payHistory.length > 0 ? (
          <div className="divide-y divide-slate-200 dark:divide-white/8">
            {payHistory.map((item) => (
              <div key={item.id} className="px-5 py-3.5 flex items-center justify-between gap-4">
                <div className="min-w-0">
                  <p className="text-sm font-medium text-slate-900 dark:text-white truncate">
                    {item.charges?.members?.name ?? 'Miembro'}
                  </p>
                  <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                    {item.charges?.platforms?.name ?? 'Suscripción'}
                    {item.payment_date
                      ? ` · ${format(new Date(item.payment_date), 'dd MMM yyyy', { locale: es })}`
                      : ''}
                  </p>
                </div>
                <span className="font-mono tabular-nums text-sm font-semibold text-emerald-700 dark:text-emerald-400 whitespace-nowrap">
                  {formatCOPPlain(Number(item.amount_paid))}
                </span>
              </div>
            ))}
          </div>
        ) : (
          <p className="px-5 py-8 text-center text-sm text-slate-500 dark:text-slate-400">
            Sin historial de pagos registrado.
          </p>
        )}
      </section>

      {/* Modales */}
      <GenerateChargesModal
        isOpen={isGenerateModalOpen}
        onClose={() => setIsGenerateModalOpen(false)}
        isGenerating={isGeneratingCharges}
        onConfirm={handleConfirmGenerateCharges}
      />

      <PaymentHistoryModal
        isOpen={isHistoryModalOpen}
        onClose={() => setIsHistoryModalOpen(false)}
      />

      <OnboardingAIModal
        isOpen={isOnboardingAIOpen}
        onClose={() => setIsOnboardingAIOpen(false)}
      />

      {selectionModal && (
        <ChargeSelectionModal
          key={`${selectionModal.mode}-${selectionModal.group.memberId}`}
          isOpen
          onClose={() => setSelectionModal(null)}
          mode={selectionModal.mode}
          memberName={selectionModal.group.member.name}
          isSubmitting={isProcessingPayment || isSendingWhatsApp}
          charges={selectionModal.group.charges.map((c) => ({
            id: c.id,
            platform: c.platforms?.name ?? 'Suscripción',
            amount: normalizeCOP(Number(c.amount)),
            dueDate: c.due_date,
          }))}
          onConfirm={selectionModal.mode === 'whatsapp' ? handleConfirmWhatsApp : handleConfirmPayment}
        />
      )}

      <Modal
        isOpen={Boolean(groupSummaryText)}
        onClose={() => setGroupSummaryText(null)}
        title="Resumen para grupo de WhatsApp"
      >
        <div className="space-y-4">
          <div className="rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-white/[0.03] p-4 text-sm text-slate-800 dark:text-slate-200 whitespace-pre-line max-h-72 overflow-y-auto">
            {groupSummaryText}
          </div>
          <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2.5">
            <Button
              type="button"
              variant="secondary"
              onClick={() => {
                if (!groupSummaryText) return
                navigator.clipboard.writeText(groupSummaryText)
                toast.success('Resumen copiado al portapapeles')
              }}
            >
              <Copy size={16} className="mr-2" />
              Copiar texto
            </Button>
            <Button
              type="button"
              onClick={() => {
                if (!groupSummaryText) return
                window.open(`https://api.whatsapp.com/send?text=${encodeURIComponent(groupSummaryText)}`, '_blank')
              }}
            >
              <Send size={16} className="mr-2" />
              Abrir en WhatsApp
            </Button>
          </div>
        </div>
      </Modal>

      <ConfirmDialog
        isOpen={Boolean(groupToDelete)}
        title="Eliminar cobros pendientes"
        description={`Se eliminarán todos los cobros pendientes de ${groupToDelete?.member.name ?? ''}. Esta acción no se puede deshacer.`}
        confirmLabel="Eliminar cobros"
        isLoading={isDeletingGroup}
        onCancel={() => setGroupToDelete(null)}
        onConfirm={() => void handleDeleteChargeGroup()}
      />

      <Modal
        isOpen={Boolean(proofPreview)}
        onClose={() => setProofPreview(null)}
        title={`Comprobante · ${proofPreview?.memberName ?? ''}`}
        size="lg"
      >
        {proofPreview && (
          <div className="flex flex-col items-center gap-3">
            <img
              src={proofPreview.imageUrl}
              alt={`Comprobante de ${proofPreview.memberName}`}
              className="max-h-[70vh] w-auto rounded-xl border border-slate-200 dark:border-white/10 object-contain"
            />
          </div>
        )}
      </Modal>
    </div>
  )
}
