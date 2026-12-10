import { useCallback, useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { Image } from 'expo-image';
import { useFocusEffect, useRouter } from 'expo-router';
import type * as ExpoVideo from 'expo-video';
import { DECK, EXPLAINER, WEBSITES } from '@vizo/shared';
import { useTranslation } from '@/i18n';
import { useFmt } from '@/i18n/format';
import { useOpen } from '@/features/home/useOpen';
import { routes } from '@/lib/routes';
import { useStyles, useTheme, type Theme } from '@/theme';
import { Button, Icon, SectionHeader, Text, Touchable } from '@/ui';
import { Carousel } from './Carousel';

const makeStyles = ({ c }: Theme) =>
  StyleSheet.create({
    section: { gap: 32 },
    block: { gap: 12 },
    fill: StyleSheet.absoluteFill,
    caption: { gap: 8 },
    video: { aspectRatio: 16 / 9, borderRadius: 16, overflow: 'hidden', borderWidth: 1, borderColor: c.border, backgroundColor: c.surfaceRaised },
    play: { position: 'absolute', top: '50%', start: '50%', width: 64, height: 64, marginTop: -32, marginStart: -32, borderRadius: 32, alignItems: 'center', justifyContent: 'center', backgroundColor: c.fg },
    failed: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 12, padding: 16 },
    center: { textAlign: 'center' },
  });

/* ───────────────────────── websites ───────────────────────── */

function Websites() {
  const { t } = useTranslation('site');
  const s = useStyles(makeStyles);
  const { lang } = useTheme();
  const fmt = useFmt();
  const router = useRouter();
  const total = fmt.num(WEBSITES.length);
  return (
    <Carousel
      count={WEBSITES.length}
      aspect={1440 / 900}
      renderPage={(i, near) =>
        near ? <Image source={{ uri: WEBSITES[i]!.image }} style={s.fill} contentFit="cover" transition={150} accessible={false} /> : null
      }
      pageLabel={(i) => WEBSITES[i]!.name[lang]}
      counter={(i) => t('deck.counter', { n: fmt.num(i + 1), total })}
      caption={(i) => {
        const w = WEBSITES[i]!;
        const name = w.name[lang];
        return (
          <View style={s.caption}>
            <Text variant="h3">{name}</Text>
            <Text variant="body" muted>
              {t(`work.items.${w.id}`)}
            </Text>
            <Button variant="secondary" icon="arrow-up-right" onPress={() => router.push(routes.site(w.id))} accessibilityLabel={`${t('work.visit')} ${name}`}>
              {t('work.visit')}
            </Button>
          </View>
        );
      }}
    />
  );
}

/* ───────────────────────── explainer video ───────────────────────── */

type VideoModule = typeof ExpoVideo;

// expo-video is native: load it lazily so a missing module (or react-native-web without it) degrades to "open in browser".
let video: VideoModule | null | undefined;
const getVideo = (): VideoModule | null => {
  if (video === undefined) {
    try {
      video = require('expo-video') as VideoModule;
    } catch {
      video = null;
    }
  }
  return video;
};

/** Only mounted after the tap, so nothing is downloaded or decoded until the visitor asks for it. */
function Player({ v, onFail }: { v: VideoModule; onFail: () => void }) {
  const s = useStyles(makeStyles);
  const player = v.useVideoPlayer(EXPLAINER.mp4, (p) => p.play());
  useEffect(() => {
    const sub = player.addListener('statusChange', ({ status }) => status === 'error' && onFail());
    return () => sub.remove();
  }, [player, onFail]);
  // textureView: a SurfaceView ignores the rounded-corner clip and floats above the page while it scrolls.
  return <v.VideoView player={player} nativeControls contentFit="contain" surfaceType="textureView" style={s.fill} />;
}

function Explainer() {
  const { t } = useTranslation('services');
  const s = useStyles(makeStyles);
  const { c } = useTheme();
  const open = useOpen();
  const [state, setState] = useState<'poster' | 'playing' | 'failed'>('poster');
  const v = getVideo();
  const fail = useCallback(() => setState('failed'), []);
  // Tabs stay mounted when you leave them: stop the video (and free the player) when this screen loses focus.
  useFocusEffect(useCallback(() => () => setState('poster'), []));

  return (
    <View style={s.video}>
      {state === 'playing' && v ? (
        <Player v={v} onFail={fail} />
      ) : state === 'failed' ? (
        <View style={s.failed}>
          <Text variant="small" muted style={s.center}>
            {t('video.failed')}
          </Text>
          <Button variant="secondary" icon="arrow-up-right" onPress={() => open.url(EXPLAINER.mp4)}>
            {t('video.open')}
          </Button>
        </View>
      ) : (
        <>
          <Image source={{ uri: EXPLAINER.poster }} style={s.fill} contentFit="cover" transition={150} accessible={false} />
          <Touchable
            accessibilityLabel={t('video.play')}
            onPress={() => (v ? setState('playing') : open.url(EXPLAINER.mp4))}
            style={s.fill}
          >
            <View style={s.play}>
              <Icon name="play" size={28} color={c.bg} />
            </View>
          </Touchable>
        </>
      )}
    </View>
  );
}

/* ───────────────────────── presentation deck ───────────────────────── */

function Deck() {
  const { t } = useTranslation('site');
  const s = useStyles(makeStyles);
  const fmt = useFmt();
  const total = fmt.num(DECK.slides);
  const counter = (i: number) => t('deck.counter', { n: fmt.num(i + 1), total });
  return (
    <View style={s.block}>
      <View>
        <Text variant="label">{t('deck.title')}</Text>
        <Text variant="small" muted>
          {t('deck.meta')}
        </Text>
      </View>
      <Carousel
        count={DECK.slides}
        aspect={16 / 9}
        renderPage={(i, near) =>
          near ? (
            <Image
              source={{ uri: DECK.slide(i + 1) }}
              placeholder={{ uri: DECK.thumb(i + 1) }}
              placeholderContentFit="cover"
              style={s.fill}
              contentFit="cover"
              transition={150}
              accessible={false}
            />
          ) : null
        }
        pageLabel={(i) => `${t('deck.title')}, ${counter(i)}`}
        counter={counter}
      />
    </View>
  );
}

/** The website's "Recent work" page: websites, the explainer video and the 10-slide deck. */
export function WorkShowcase() {
  const { t } = useTranslation('site');
  const s = useStyles(makeStyles);
  return (
    <View style={s.section}>
      <SectionHeader center title={t('work.title')} subtitle={t('work.subtitle')} />
      <View style={s.block}>
        <SectionHeader level={3} title={t('work.websites')} />
        <Websites />
      </View>
      <View style={s.block}>
        <SectionHeader level={3} title={t('work.videos')} subtitle={t('work.explainer')} />
        <Explainer />
      </View>
      <View style={s.block}>
        <SectionHeader level={3} title={t('work.presentations')} />
        <Deck />
      </View>
    </View>
  );
}
