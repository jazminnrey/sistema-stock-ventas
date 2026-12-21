import logoUrl from '@/shared/assets/logo.webp'

/** Sin 3D (o mientras carga): el logo sobre el papel, como un cartel plano. */
export function SignFallback() {
  return (
    <div className="flex h-[330px] items-center justify-center md:h-[min(64vh,600px)]">
      <div className="bg-paper w-full max-w-sm rounded-2xl border-4 border-brand p-6 shadow-md">
        <img src={logoUrl} alt="Chicas Bonitas" className="w-full" />
      </div>
    </div>
  )
}
