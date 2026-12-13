import { Html } from '@react-three/drei'
import { useThree } from '@react-three/fiber'
import { useMemo, type ComponentProps } from 'react'

// Canvas binds its pointer event target after the first commit. Keeping HTML
// overlays on one DOM host avoids recreating React roots when that happens.
export function Anchor(props: ComponentProps<typeof Html>) {
  const canvas = useThree((s) => s.gl.domElement)
  const portal = useMemo(() => ({ current: canvas.parentElement! }), [canvas])
  return <Html {...props} portal={portal} />
}
