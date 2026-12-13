import { patch, state, type Tier } from './store'
export function selectTier(tier: Tier | 'auto') {
  try {
    localStorage.setItem('marina.quality', tier)
  } catch {}
  if (tier === 'auto') {
    patch({ auto: true })
    void detect()
  } else patch({ tier, auto: false })
}
export async function detect(gl?: WebGL2RenderingContext | WebGLRenderingContext) {
  let saved = ''
  try {
    saved = localStorage.getItem('marina.quality') ?? ''
  } catch {}
  if (saved === 'low' || saved === 'medium' || saved === 'high') {
    patch({ tier: saved, auto: false })
    return
  }
  try {
    const { getGPUTier } = await import('detect-gpu')
    const { tier, isMobile } = await getGPUTier({
      glContext: gl,
      benchmarksURL: location.origin + '/benchmarks',
    })
    if (state().auto) patch({ tier: tier <= 1 ? 'low' : tier === 2 || isMobile ? 'medium' : 'high' })
  } catch {
    if (state().auto) patch({ tier: 'low' })
  }
}
export function lower() {
  const { tier, auto } = state()
  if (!auto || tier === 'low') return
  patch({ tier: tier === 'high' ? 'medium' : 'low', notice: 'qualityDown' })
  window.setTimeout(() => patch({ notice: '' }), 3200)
}
