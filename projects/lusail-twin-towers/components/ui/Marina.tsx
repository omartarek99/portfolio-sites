import { memo, useEffect, useRef, useState } from 'react'
import Image from 'next/image'
import { ArrowUp, ArrowUpRight, ChevronLeft, ChevronRight, Pause, Play, X } from 'lucide-react'
import { home, useTour } from '@/lib/store'
import { useText } from '@/lib/i18n'

const photos = [
  ['The twin façades above the shared podium', 'واجهتا البرجين فوق المنصة المشتركة'],
  ['Night traffic along the marina boulevard', 'شارع المارينا ليلاً'],
  ['Both towers at dusk', 'البرجان عند الغسق'],
  ['The landscaped entrance canopy', 'مظلة المدخل والحديقة'],
  ['The coloured terraces from above', 'الشرفات الملونة من الأعلى'],
  ['A view up between the towers', 'إطلالة إلى الأعلى بين البرجين'],
  ['The towers overlooking the marina', 'البرجان المطلان على المارينا'],
  ['The patterned screen in the lobby', 'الزخارف في البهو'],
]
const wrap = (n: number) => (n + photos.length) % photos.length
const number = (n: number) => String(n).padStart(2, '0')

function Marina() {
  const { lang } = useText()
  const ar = lang === 'ar'
  const label = (en: string, arabic: string) => (ar ? arabic : en)
  const reduced = useTour((s) => s.reduced)
  const [paused, setPaused] = useState(false)
  const [visible, setVisible] = useState(false)
  const [active, setActive] = useState(true)
  const [index, setIndex] = useState(0)
  const [full, setFull] = useState<number | null>(null)
  const dialog = useRef<HTMLDialogElement>(null)
  const gallery = useRef<HTMLDivElement>(null)
  const start = useRef(0)
  const direction = ar ? -1 : 1
  const move = (delta: number) => {
    setPaused(true)
    if (full !== null) setFull(wrap(full + delta))
    else setIndex((i) => i + delta)
  }
  useEffect(() => {
    const observer = new IntersectionObserver(([entry]) => setVisible(entry.isIntersecting))
    observer.observe(gallery.current!)
    const update = () => setActive(!document.hidden)
    update()
    document.addEventListener('visibilitychange', update)
    return () => {
      observer.disconnect()
      document.removeEventListener('visibilitychange', update)
    }
  }, [])
  useEffect(() => {
    if (!active || !visible || paused || reduced || full !== null) return
    const id = setInterval(() => setIndex((i) => i + 1), 2000)
    return () => clearInterval(id)
  }, [active, visible, paused, reduced, full])
  const controls = (
    <>
      <button aria-label={label('Previous photo', 'الصورة السابقة')} onClick={() => move(-1)}>
        <ChevronLeft className="flip" />
      </button>
      <button aria-label={label('Next photo', 'الصورة التالية')} onClick={() => move(1)}>
        <ChevronRight className="flip" />
      </button>
    </>
  )
  const open = (n: number) => {
    setPaused(true)
    setFull(n)
    dialog.current?.showModal()
  }
  const src = (n: number) => '/marina/' + (n + 1) + '.jpg'
  return (
    <article
      className="marina"
      id="marina"
      aria-labelledby="marina-heading"
      onKeyDown={(e) => {
        if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
          e.preventDefault()
          e.stopPropagation()
          move((e.key === 'ArrowLeft' ? -1 : 1) * direction)
        }
      }}
    >
      <section className="marinaLead">
        <Image unoptimized fill src={src(5)} alt={photos[5][ar ? 1 : 0]} />
        <div>
          <div className="eyebrow">{label('Marina District, Lusail', 'منطقة المارينا، لوسيل')}</div>
          <h2 id="marina-heading">{label('Marina Twin Towers', 'برجا المارينا التوأم')}</h2>
        </div>
      </section>
      <section className="marinaDetails">
        <div>
          <h2>{label('Project details', 'تفاصيل المشروع')}</h2>
          <p>
            {label(
              'Overlooking the Arabian Gulf, the towers share a single entrance podium. Strips of red, orange and yellow trace the shifting edges of the floors. Patterned screens wrap the corners between bands of glass.',
              'يطل البرجان على الخليج العربي ويشتركان في منصة واحدة عند المدخل. تحدد الأشرطة الحمراء والبرتقالية والصفراء حواف الطوابق المتدرجة، وتلتف الشاشات المزخرفة حول الزوايا بين الواجهات الزجاجية.',
            )}
          </p>
          <dl>
            <div>
              <dt>{label('Built-up area', 'مساحة البناء')}</dt>
              <dd>98,000 {label('m²', 'م²')}</dd>
            </div>
            <div>
              <dt>{label('Completed', 'تاريخ الإنجاز')}</dt>
              <dd>{label('August 2016', 'أغسطس 2016')}</dd>
            </div>
          </dl>
        </div>
        <button onClick={() => open(6)}>
          <Image fill unoptimized src={src(6)} alt={photos[6][ar ? 1 : 0]} />
        </button>
      </section>
      <section className="marinaPhotos" ref={gallery} aria-label={label('Photo gallery', 'معرض الصور')}>
        <header>
          <h2>{label('Photo gallery', 'معرض الصور')}</h2>
          <div className="photoTools">
            <span dir="ltr">{number(wrap(index) + 1)} / 08</span>
            {!reduced && (
              <button
                aria-label={
                  paused
                    ? label('Play slideshow', 'تشغيل العرض')
                    : label('Pause slideshow', 'إيقاف العرض')
                }
                onClick={() => setPaused(!paused)}
              >
                {paused ? <Play /> : <Pause />}
              </button>
            )}
            {controls}
          </div>
        </header>
        <div
          className="photoStrip"
          onTouchStart={(e) => {
            start.current = e.touches[0].clientX
          }}
          onTouchEnd={(e) => {
            const dx = start.current - e.changedTouches[0].clientX
            if (Math.abs(dx) > 45) move(Math.sign(dx) * direction)
          }}
        >
          {[-2, -1, 0, 1, 2, 3].map((offset) => {
            const n = wrap(index + offset)
            return (
              <button
                key={n}
                style={{ transform: 'translateX(' + offset * 100 * direction + '%)' }}
                onClick={() => open(n)}
                tabIndex={offset === 0 ? 0 : -1}
                aria-hidden={offset !== 0}
              >
                <Image unoptimized fill src={src(n)} alt={photos[n][ar ? 1 : 0]} />
              </button>
            )
          })}
        </div>
      </section>
      <footer>
        <a
          href="https://jmjgroupholding.com/development/marina-twin-towers/"
          target="_blank"
          rel="noopener noreferrer"
        >
          {label('Photography & project details', 'الصور وتفاصيل المشروع')} · JMJ Group Holding{' '}
          <ArrowUpRight size={17} />
        </a>
        <button onClick={() => home()}>
          {label('Back to the towers', 'العودة إلى البرجين')} <ArrowUp size={18} />
        </button>
      </footer>
      <dialog
        className="photoViewer"
        ref={dialog}
        data-lenis-prevent=""
        onClose={() => setFull(null)}
        aria-label={label('Tower photograph', 'صورة البرج')}
      >
        {full !== null && <Image unoptimized fill src={src(full)} alt={photos[full][ar ? 1 : 0]} />}
        <div className="photoTools">
          {controls}
          <button
            onClick={() => dialog.current?.close()}
            aria-label={label('Close photo', 'إغلاق الصورة')}
          >
            <X />
          </button>
        </div>
      </dialog>
    </article>
  )
}
export default memo(Marina)
