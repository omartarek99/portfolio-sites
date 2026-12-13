import { useLoader, useThree } from '@react-three/fiber'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { KTX2Loader } from 'three/examples/jsm/loaders/KTX2Loader.js'
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js'
import { Box3, Vector3 } from 'three'
import { useMemo } from 'react'
import { building, height, towers } from '@/lib/building'
import { ignore } from './Batch'
export function Model({ url, tower = false }: { url: string; tower?: boolean }) {
  const gl = useThree((s) => s.gl)
  const asset = useLoader(GLTFLoader, url, (l) => {
    l.setMeshoptDecoder(MeshoptDecoder)
    l.setKTX2Loader(new KTX2Loader().setTranscoderPath('/basis/').detectSupport(gl))
  })
  const object = useMemo(() => {
    const clone = asset.scene.clone(true)
    clone.traverse((node) => {
      node.raycast = ignore
    })
    if (tower) {
      const box = new Box3().setFromObject(clone)
      const k = (height(towers[0]) + towers[0].crown.height) / box.getSize(new Vector3()).y
      clone.scale.multiplyScalar(k)
      const origin = box.getCenter(new Vector3())
      origin.y = box.min.y
      clone.position.sub(origin.multiplyScalar(k)).add(new Vector3(...building.calibration))
    }
    return clone
  }, [asset, tower])
  return <primitive object={object} />
}
