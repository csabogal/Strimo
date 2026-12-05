import { twMerge } from 'tailwind-merge'

interface SkeletonProps {
  className?: string
}

/**
 * Bloque de carga con efecto shimmer sutil en tono índigo.
 */
export const Skeleton = ({ className }: SkeletonProps) => (
  <div
    aria-hidden="true"
    className={twMerge(
      'strimo-shimmer rounded-xl bg-slate-200/80 dark:bg-white/[0.06]',
      className,
    )}
  />
)

/**
 * Grilla de tarjetas skeleton reutilizable para vistas de listado.
 */
export const CardGridSkeleton = ({ count = 6 }: { count?: number }) => (
  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
    {Array.from({ length: count }).map((_, index) => (
      <div
        key={index}
        className="rounded-2xl border border-slate-200 dark:border-white/8 bg-white dark:bg-[#11131c] p-5 space-y-3"
      >
        <div className="flex items-center gap-3">
          <Skeleton className="h-10 w-10 rounded-full shrink-0" />
          <div className="flex-1 space-y-2">
            <Skeleton className="h-4 w-2/3" />
            <Skeleton className="h-3 w-1/2" />
          </div>
        </div>
        <Skeleton className="h-3 w-full" />
        <div className="flex items-center justify-between pt-1">
          <Skeleton className="h-6 w-20 rounded-full" />
          <Skeleton className="h-8 w-24" />
        </div>
      </div>
    ))}
  </div>
)
