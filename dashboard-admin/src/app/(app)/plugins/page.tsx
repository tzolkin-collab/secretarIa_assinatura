import { requireAuth } from '@/lib/auth'
import { Package } from 'lucide-react'

export default async function PluginsPage() {
  await requireAuth()

  return (
    <div className="max-w-5xl mx-auto space-y-6">
      <div>
        <h1 className="text-xl font-semibold text-zinc-900 dark:text-white flex items-center gap-2">
          <Package className="w-5 h-5 text-violet-500" />
          Plugins
        </h1>
        <p className="text-sm text-zinc-500 dark:text-zinc-400 mt-0.5">
          Catálogo de bundles de skills e conectores por instância.
        </p>
      </div>

      <div className="rounded-xl border border-dashed border-zinc-200 dark:border-zinc-800 px-6 py-16 text-center bg-white dark:bg-zinc-900">
        <Package className="w-7 h-7 text-zinc-300 dark:text-zinc-600 mx-auto mb-3" />
        <p className="text-sm text-zinc-500 dark:text-zinc-400">
          Catálogo de plugins — temporariamente em revisão durante a limpeza do legado.
        </p>
      </div>
    </div>
  )
}
