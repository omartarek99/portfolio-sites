/** @type {import('next').NextConfig} */
export default {
  devIndicators: false,
  outputFileTracingRoot: process.cwd(),
  experimental: { cpus: 3, optimizePackageImports: ['@react-three/drei', 'lucide-react'] },
  async headers() {
    return ['models', 'textures', 'hdri'].map((folder) => ({
      source: '/' + folder + '/:path*',
      headers: [{ key: 'Cache-Control', value: 'public, max-age=31536000, immutable' }],
    }))
  },
}
