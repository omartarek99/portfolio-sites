import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { AutoRotator, BlockWipeHeadline, DigitRoller, FadeUpStagger } from '../../../animations';
import { Button, Choice } from '../../components/ui';
import { SITE } from '../../config';
import { fmtDate } from '../../lib/dates';
import { LANGS } from '../../lib/i18n';
import { downloadBlob } from '../../lib/storage';
import { useClock, useLocale } from '../../store';
import { firebaseConfigured, useAccount } from '../../store/account';
import { notify } from '../../store/notice';
import { receiptPng, shareOrDownload } from '../receipt/export';
import { MemoryShow, Print } from './Showcase';
import { collage, MIN_PHOTOS, STYLES, type ShowStyle } from './styles';
import { useMemories } from './store';

export default function MemoriesPage() {
  const { t } = useTranslation();
  const { today } = useClock();
  const { lang, locale } = useLocale();
  const navigate = useNavigate();
  const asked = useSearchParams()[0].get('date');
  const date = asked && /^\d{4}-\d{2}-\d{2}$/.test(asked) && asked <= today ? asked : today;
  const { items, loaded, load, add, setCaption, remove } = useMemories();
  const [busy, setBusy] = useState(false);
  const [style, setStyle] = useState<ShowStyle>('spin');
  // Whether this day is on your board already (null: unknown, or signed out)
  const [pinned, setPinned] = useState<boolean | null>(null);
  const user = useAccount((s) => s.user);
  const capture = useRef<HTMLDivElement>(null);

  useEffect(() => void load(), [load]);

  useEffect(() => {
    setPinned(null);
    if (!firebaseConfigured || !user) return;
    let live = true;
    import('../../lib/board')
      .then((m) => m.pinnedStyle(date))
      .then((s) => {
        if (!live) return;
        setPinned(!!s);
        if (s) setStyle(s);
      })
      .catch(() => {});
    return () => {
      live = false;
    };
  }, [date, user]);

  const day = items.filter((m) => m.date === date).sort((a, b) => a.createdAt - b.createdAt);
  const otherDays = [...new Set(items.map((m) => m.date))]
    .filter((d) => d !== date)
    .sort()
    .reverse();
  const captions = day.filter((m) => m.caption.trim());
  const long = { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' } as const;

  const onFiles = async (files: FileList | null) => {
    if (!files?.length) return;
    setBusy(true);
    const { added, failed } = await add([...files], date);
    setBusy(false);
    notify(failed ? t('memories.error') : t('memories.added', { count: added }));
  };

  const styles = STYLES.filter((x) => day.length >= MIN_PHOTOS[x]);
  const pickedStyle = styles.includes(style) ? style : 'collage';
  const toBoard = async () => {
    setBusy(true);
    try {
      if (!useAccount.getState().user) await (await import('../../lib/sync')).signIn();
      const { pinMemories } = await import('../../lib/board');
      const n = await pinMemories(date, pickedStyle, day);
      setPinned(true);
      notify(n < day.length ? t('memories.boardSome', { count: n }) : t('memories.boardAdded'));
    } catch {
      notify(t('board.error'));
    } finally {
      setBusy(false);
    }
  };

  const offBoard = async () => {
    setBusy(true);
    try {
      await (await import('../../lib/board')).unpinMemories(date);
      setPinned(false);
      notify(t('board.removed'));
    } catch {
      notify(t('board.error'));
    } finally {
      setBusy(false);
    }
  };

  const image = async (share: boolean) => {
    if (!capture.current) return;
    setBusy(true);
    try {
      const blob = await receiptPng(capture.current);
      const file = `dayslip-memories-${date}.png`;
      if (!share) {
        downloadBlob(blob, file);
        notify(t('memories.saved'));
      } else {
        const r = await shareOrDownload(blob, file, t('memories.slip'));
        if (r !== 'cancelled') notify(t(r === 'shared' ? 'memories.shared' : 'memories.saved'));
      }
    } catch {
      notify(t('receipt.error'));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      <header className="space-y-3">
        <BlockWipeHeadline
          key={lang}
          lines={[t('memories.title')]}
          className="font-display text-xl"
          accent="rgb(var(--sticky))"
        />
        <p className="max-w-measure text-graphite-soft">{t('memories.intro')}</p>
        <div className="flex flex-wrap items-center gap-2">
          <label className="flex items-center gap-2 text-sm">
            <span className="sr-only">{t('memories.day')}</span>
            <input
              type="date"
              className="field w-auto"
              max={today}
              value={date}
              onChange={(e) =>
                e.target.value &&
                navigate(
                  e.target.value === today ? '/memories' : `/memories?date=${e.target.value}`,
                )
              }
            />
          </label>
          <label className="inline-flex min-h-11 cursor-pointer items-center rounded bg-graphite px-4 font-semibold text-paper has-[:focus-visible]:outline has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-ballpoint">
            {busy ? t('memories.adding') : t('memories.add')}
            <input
              type="file"
              accept="image/*"
              multiple
              className="sr-only"
              disabled={busy}
              onChange={(e) => {
                void onFiles(e.target.files);
                e.target.value = '';
              }}
            />
          </label>
        </div>
        <p className="text-xs text-graphite-soft">{t('memories.local')}</p>
      </header>

      {loaded && day.length === 0 && <p className="text-lg">{t('memories.empty')}</p>}

      {day.length > 0 && (
        <>
          {/* The slip: what Save and Share capture */}
          <section className="-mx-4 lg:mx-0">
            <div ref={capture} className="flex justify-center bg-paper px-2 pb-6 pt-2">
              <div className="receipt-lift">
                <article
                  data-paper="thermal"
                  lang={lang}
                  dir={LANGS[lang].dir}
                  className="receipt-paper w-[min(352px,calc(100vw-16px))] px-5 pb-7 pt-7 font-receipt text-r-sm uppercase text-receipt-ink"
                >
                  <header className="text-center">
                    <p className="font-receipt-head text-r-lg font-bold tracking-tight" dir="ltr">
                      {t('app.name')}
                    </p>
                    <p className="mt-1 text-r-md">{t('memories.slip')}</p>
                    <p className="mt-3">{fmtDate(date, locale, long)}</p>
                  </header>
                  <hr className="my-3 border-0 border-t border-dashed border-current" />

                  <FadeUpStagger
                    key={`${date}-${day.length}`}
                    className={`${collage(day.length)} gap-3 px-1 py-2`}
                    trigger="mount"
                    y={28}
                    stagger={0.09}
                  >
                    {day.map((m, i) => (
                      <Print key={m.id} m={m} i={i} big={i === 0 && day.length >= 3} />
                    ))}
                  </FadeUpStagger>

                  {captions.length > 0 && (
                    <>
                      <hr className="my-3 border-0 border-t border-dashed border-current" />
                      <p>{t('memories.notes')}:</p>
                      <AutoRotator
                        items={captions.map((m) => (
                          <p key={m.id} className="min-h-[2lh] normal-case">
                            “{m.caption}”
                          </p>
                        ))}
                        seconds={5}
                      />
                    </>
                  )}

                  <hr className="my-3 border-0 border-t border-dashed border-current" />
                  <div className="flex justify-between">
                    <span>{t('memories.photos')}:</span>
                    <DigitRoller
                      key={date}
                      value={day.length}
                      minDigits={2}
                      trigger="mount"
                      duration={1.4}
                      className="tnum"
                    />
                  </div>
                  <p className="mt-6 text-center text-r-md">{t('memories.closing')}</p>
                  <p className="mt-2 text-center normal-case" dir="ltr">
                    {SITE}
                    {lang === 'ar' ? '/ar' : ''}
                  </p>
                </article>
              </div>
            </div>
          </section>

          <div className="flex flex-wrap items-center gap-2">
            <Button variant="primary" disabled={busy} onClick={() => void image(false)}>
              {t('memories.save')}
            </Button>
            <Button disabled={busy} onClick={() => void image(true)}>
              {t('memories.share')}
            </Button>
          </div>

          {(
            [
              ['spin', 'spinHint'],
              ['wheel', 'wheelHint'],
              ['fan', 'flipHint'],
            ] as const
          ).map(
            ([kind, hint]) =>
              day.length >= MIN_PHOTOS[kind] && (
                <section key={kind} className="space-y-2">
                  <h2 className="text-lg font-semibold">{t(`memories.style.${kind}`)}</h2>
                  <p className="text-sm text-graphite-soft">{t(`memories.${hint}`)}</p>
                  <MemoryShow style={kind} photos={day} />
                </section>
              ),
          )}

          {firebaseConfigured && (
            <section className="space-y-3 border-y border-rule py-4">
              <h2 className="text-lg font-semibold">{t('memories.boardTitle')}</h2>
              <p className="max-w-measure text-sm text-graphite-soft">
                {pinned ? t('memories.boardOn') : t('memories.boardHint')}
              </p>
              <Choice
                name="show-style"
                legend={t('memories.boardStyle')}
                value={pickedStyle}
                options={styles.map((x) => ({ value: x, label: t(`memories.style.${x}`) }))}
                onChange={setStyle}
              />
              <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
                <Button variant="primary" disabled={busy} onClick={() => void toBoard()}>
                  {pinned ? t('memories.boardUpdate') : t('board.add')}
                </Button>
                {pinned && (
                  <Button variant="danger" disabled={busy} onClick={() => void offBoard()}>
                    {t('memories.boardRemove')}
                  </Button>
                )}
                <Link
                  to="/board"
                  className="inline-flex min-h-11 items-center text-sm underline decoration-rule underline-offset-4"
                >
                  {t('board.title')}
                </Link>
              </div>
            </section>
          )}

          <section className="space-y-3">
            <h2 className="text-lg font-semibold">{t('memories.photos')}</h2>
            <ul className="space-y-3">
              {day.map((m) => (
                <li key={m.id} className="flex items-center gap-3">
                  <img src={m.url} alt="" className="size-14 shrink-0 rounded-sm object-cover" />
                  <input
                    className="field flex-1"
                    aria-label={t('memories.caption')}
                    placeholder={t('memories.caption')}
                    maxLength={80}
                    value={m.caption}
                    onChange={(e) => setCaption(m.id, e.target.value)}
                  />
                  <Button
                    variant="danger"
                    onClick={() => void remove(m.id).then(() => notify(t('memories.removed')))}
                  >
                    {t('memories.remove')}
                  </Button>
                </li>
              ))}
            </ul>
          </section>
        </>
      )}

      {otherDays.length > 0 && (
        <section className="space-y-2">
          <h2 className="text-lg font-semibold">{t('memories.otherDays')}</h2>
          <ul className="divide-y divide-rule border-y border-rule">
            {otherDays.map((d) => (
              <li key={d}>
                <Link
                  to={d === today ? '/memories' : `/memories?date=${d}`}
                  className="flex min-h-12 items-center justify-between gap-3"
                >
                  <span>{fmtDate(d, locale, long)}</span>
                  <span className="text-sm text-graphite-soft">
                    {t('memories.count', { count: items.filter((m) => m.date === d).length })}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
