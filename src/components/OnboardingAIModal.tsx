import { useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { Sparkles, CheckCircle2, Users, MonitorPlay } from 'lucide-react'
import { toast } from 'sonner'
import { supabase } from '../lib/supabase'
import { calculateEqualShareCOP, formatCOPPlain, normalizeCOP } from '../lib/money'
import { Modal } from './ui/Modal'
import { Button } from './ui/Button'

interface ParsedPlatform {
  name: string
  cost: number
  billing_cycle: string
  payment_strategy: 'equal' | 'rotation'
  member_names: string[]
}

interface ParsedOnboardingResult {
  members: { name: string }[]
  platforms: ParsedPlatform[]
}

interface OnboardingAIModalProps {
  isOpen: boolean
  onClose: () => void
}

const EXAMPLE_TEXT =
  'Comparto Netflix ($ 45.000, corta el 15) con Ana y Juan, y Prime Video ($ 25.000) rotativo con Ana.'

/**
 * Modal de Onboarding rápido con IA para crear miembros, plataformas y asignaciones desde texto libre.
 */
export const OnboardingAIModal = ({ isOpen, onClose }: OnboardingAIModalProps) => {
  const queryClient = useQueryClient()
  const [promptText, setPromptText] = useState('')
  const [isAnalyzing, setIsAnalyzing] = useState(false)
  const [isSaving, setIsSaving] = useState(false)
  const [preview, setPreview] = useState<ParsedOnboardingResult | null>(null)

  const handleAnalyze = async () => {
    if (promptText.trim().length < 8) {
      toast.error('Escribe al menos una plataforma con su valor y con quién la compartes.')
      return
    }
    setIsAnalyzing(true)
    try {
      const { data, error } = await supabase.functions.invoke('ai-onboarding', {
        body: { text: promptText.trim() },
      })
      if (error) throw error
      const payload = data as (ParsedOnboardingResult & { error?: string }) | null
      if (!payload || payload.error) {
        throw new Error(payload?.error || 'No se pudo interpretar el texto')
      }
      setPreview({
        members: payload.members ?? [],
        platforms: payload.platforms ?? [],
      })
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Error analizando con IA')
    } finally {
      setIsAnalyzing(false)
    }
  }

  const handleApplySetup = async () => {
    if (!preview || preview.platforms.length === 0) return
    setIsSaving(true)
    try {
      const { data: existingMembers, error: existingErr } = await supabase
        .from('members')
        .select('id, name')
      if (existingErr) throw existingErr

      const memberIdByName = new Map<string, string>()
      for (const m of existingMembers ?? []) {
        memberIdByName.set(m.name.trim().toLowerCase(), m.id)
      }

      const newMemberNames = preview.members
        .map((m) => m.name.trim())
        .filter((name) => name && !memberIdByName.has(name.toLowerCase()))

      if (newMemberNames.length > 0) {
        const { data: insertedMembers, error: memErr } = await supabase
          .from('members')
          .insert(newMemberNames.map((name) => ({ name, active: true })))
          .select('id, name')
        if (memErr) throw memErr
        for (const m of insertedMembers ?? []) {
          memberIdByName.set(m.name.trim().toLowerCase(), m.id)
        }
      }

      let createdPlatforms = 0
      for (const p of preview.platforms) {
        const assignedIds = p.member_names
          .map((n) => memberIdByName.get(n.trim().toLowerCase()))
          .filter((id): id is string => Boolean(id))

        const { data: insertedPlatform, error: platErr } = await supabase
          .from('platforms')
          .insert({
            name: p.name,
            cost: normalizeCOP(p.cost),
            billing_cycle: p.billing_cycle,
            payment_strategy: p.payment_strategy,
            total_slots: Math.max(1, assignedIds.length || 1),
            active_slots: assignedIds.length,
          })
          .select('id')
          .single()
        if (platErr) throw platErr
        createdPlatforms += 1

        if (assignedIds.length > 0 && insertedPlatform) {
          const shareCost =
            p.payment_strategy === 'rotation'
              ? normalizeCOP(p.cost)
              : calculateEqualShareCOP(p.cost, assignedIds.length)

          const { error: subErr } = await supabase.from('member_subscriptions').insert(
            assignedIds.map((memberId, index) => ({
              platform_id: insertedPlatform.id,
              member_id: memberId,
              share_cost: shareCost,
              rotation_order: p.payment_strategy === 'rotation' ? index + 1 : null,
            })),
          )
          if (subErr) throw subErr
        }
      }

      toast.success(
        `Listo: ${newMemberNames.length} miembro(s) y ${createdPlatforms} plataforma(s) creadas.`,
      )
      queryClient.invalidateQueries({ queryKey: ['members'] })
      queryClient.invalidateQueries({ queryKey: ['platforms'] })
      queryClient.invalidateQueries({ queryKey: ['subscriptions'] })
      setPromptText('')
      setPreview(null)
      onClose()
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Error guardando configuración')
    } finally {
      setIsSaving(false)
    }
  }

  return (
    <Modal isOpen={isOpen} onClose={onClose} title="Configuración rápida con IA" size="lg">
      <div className="space-y-4">
        <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300">
          Describe en una frase qué plataformas compartes, cuánto valen y con quién. La IA armará los miembros, plataformas y cuotas automáticamente.
        </p>

        <div className="space-y-2">
          <textarea
            rows={3}
            value={promptText}
            onChange={(e) => {
              setPromptText(e.target.value)
              if (preview) setPreview(null)
            }}
            placeholder={EXAMPLE_TEXT}
            className="w-full rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#181b27] p-3.5 text-sm text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-500/40"
          />
          <div className="flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => {
                setPromptText(EXAMPLE_TEXT)
                setPreview(null)
              }}
              className="text-xs font-medium text-indigo-600 dark:text-indigo-400 hover:underline cursor-pointer"
            >
              Usar ejemplo
            </button>
            <Button
              type="button"
              size="sm"
              isLoading={isAnalyzing}
              onClick={() => void handleAnalyze()}
            >
              <Sparkles size={15} className="mr-1.5" />
              Analizar con IA
            </Button>
          </div>
        </div>

        {preview && (
          <div className="rounded-2xl border border-indigo-200 dark:border-indigo-500/30 bg-indigo-50/50 dark:bg-indigo-500/10 p-4 space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold uppercase tracking-wider text-indigo-700 dark:text-indigo-300">
                Vista previa detectada
              </span>
              <span className="inline-flex items-center gap-1 text-xs text-slate-600 dark:text-slate-300">
                <Users size={13} />
                {preview.members.length} miembro(s)
              </span>
            </div>

            <div className="space-y-2">
              {preview.platforms.map((p, idx) => {
                const count = Math.max(1, p.member_names.length)
                const share =
                  p.payment_strategy === 'rotation'
                    ? normalizeCOP(p.cost)
                    : calculateEqualShareCOP(p.cost, count)

                return (
                  <div
                    key={`${p.name}-${idx}`}
                    className="rounded-xl bg-white dark:bg-[#11131c] border border-slate-200 dark:border-white/10 px-3.5 py-2.5 flex items-center justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-slate-900 dark:text-white inline-flex items-center gap-1.5">
                        <MonitorPlay size={14} className="text-indigo-500 shrink-0" />
                        {p.name}
                      </p>
                      <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                        {p.payment_strategy === 'rotation' ? 'Rotativo' : 'Equitativo'} · Día {p.billing_cycle} ·{' '}
                        {p.member_names.length > 0 ? p.member_names.join(', ') : 'Sin miembros'}
                      </p>
                    </div>
                    <div className="text-right shrink-0">
                      <p className="font-mono text-sm font-bold text-slate-900 dark:text-white">
                        {formatCOPPlain(p.cost)}
                      </p>
                      <p className="font-mono text-[11px] text-emerald-700 dark:text-emerald-400">
                        {p.payment_strategy === 'rotation' ? 'Turno: ' : 'Cuota: '}
                        {formatCOPPlain(share)}
                      </p>
                    </div>
                  </div>
                )
              })}
            </div>

            <Button
              type="button"
              className="w-full"
              isLoading={isSaving}
              onClick={() => void handleApplySetup()}
            >
              <CheckCircle2 size={16} className="mr-2" />
              Crear todo en 1 clic
            </Button>
          </div>
        )}
      </div>
    </Modal>
  )
}
