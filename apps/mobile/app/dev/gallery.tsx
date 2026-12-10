/**
 * Dev-only visual-QA page: every UI-kit component in the current theme + language (toggle both from the header).
 * Copy here is English on purpose (a developer tool, never shipped: production redirects to /).
 */
import { useState, type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import { Redirect } from 'expo-router';
import { useStyles, type Theme } from '@/theme';
import {
  AppHeader, Avatar, Badge, Button, Card, Chip, Divider, EmptyState, ErrorState, Field, GradientTitle, Icon, Logo, OfflineBanner,
  ProgressBar, ProgressRing, Reveal, Screen, SectionHeader, SegmentedControl, Sheet, Skeleton, StatusChip, Terminal, Text, Touchable,
  WhatsAppFab, toast, type ButtonVariant, type IconName, type TerminalEntry, type TextVariant, type Tone,
} from '@/ui';
import { ICONS } from '@/ui/icons';

const VARIANTS: ButtonVariant[] = ['primary', 'secondary', 'ghost', 'accent', 'danger', 'whatsapp'];
const TEXTS: TextVariant[] = ['hero', 'title', 'h2', 'h3', 'body', 'small', 'xs', 'label', 'mono'];
const TONES: Tone[] = ['neutral', 'info', 'success', 'warning', 'danger'];

const makeStyles = ({ c }: Theme) =>
  StyleSheet.create({
    page: { gap: 32 },
    block: { gap: 12 },
    wrap: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 8 },
    icons: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
    icon: { width: 72, alignItems: 'center', gap: 4, paddingVertical: 8, borderRadius: 8, borderWidth: 1, borderColor: c.border },
    fab: { height: 80, borderWidth: 1, borderColor: c.border, borderRadius: 12, overflow: 'hidden' },
  });

function Block({ title, children }: { title: string; children: ReactNode }) {
  const s = useStyles(makeStyles);
  return (
    <View style={s.block}>
      <Text variant="label" muted>
        {title}
      </Text>
      {children}
    </View>
  );
}

function Gallery() {
  const s = useStyles(makeStyles);
  const [seg, setSeg] = useState<'a' | 'b' | 'c'>('a');
  const [chip, setChip] = useState(true);
  const [sheet, setSheet] = useState(false);
  const [entries, setEntries] = useState<TerminalEntry[]>([{ cmd: 'help', out: 'whoami · ls · cat · contact · hire' }]);
  return (
    <>
      <AppHeader />
      <Screen>
        <View style={s.page}>
          <Block title="GradientTitle / Text">
            <GradientTitle>Your brand, built beautifully</GradientTitle>
            {TEXTS.map((v) => (
              <Text key={v} variant={v}>
                {v} — Vizo websites, videos
              </Text>
            ))}
            <Text muted>muted body copy</Text>
          </Block>

          <Block title="Logo">
            <View style={s.wrap}>
              <Logo />
              <Logo wordmark />
            </View>
          </Block>

          <Block title="Button">
            <View style={s.wrap}>
              {VARIANTS.map((v) => (
                <Button key={v} variant={v} icon="send" onPress={() => {}}>
                  {v}
                </Button>
              ))}
              <Button loading>loading</Button>
              <Button disabled>disabled</Button>
            </View>
            <Button fullWidth variant="accent" icon="arrow-up-right">
              fullWidth
            </Button>
          </Block>

          <Block title="Chip / SegmentedControl">
            <View style={s.wrap}>
              <Chip label="Website" selected={chip} onPress={() => setChip((v) => !v)} />
              <Chip label="Video" onPress={() => {}} />
              <Chip label="Disabled" disabled />
            </View>
            <SegmentedControl value={seg} onChange={setSeg} options={[{ value: 'a', label: 'One' }, { value: 'b', label: 'Two' }, { value: 'c', label: 'Three' }]} />
          </Block>

          <Block title="Card">
            <Card>
              <Text variant="h3">Card</Text>
              <Text muted>surface + hairline, radius 24</Text>
            </Card>
            <Card glow large>
              <Text variant="h3" style={{ textAlign: 'center' }}>
                CTA card with glow
              </Text>
            </Card>
            <Card onPress={() => {}} accessibilityLabel="Pressable card">
              <Text>Pressable card</Text>
            </Card>
          </Block>

          <Block title="Field">
            <Field label="Your name" optional placeholder="Omar" />
            <Field label="Details" multiline placeholder="What is it for?" />
            <Field label="Email" error="Enter a valid email" defaultValue="nope" />
          </Block>

          <Block title="Terminal">
            <Terminal typewriter entries={entries} onSubmit={(cmd) => setEntries((e) => [...e, { cmd, out: `command not found: ${cmd}` }])} />
          </Block>

          <Block title="Progress">
            <View style={s.wrap}>
              <ProgressRing value={0} />
              <ProgressRing value={64} />
              <ProgressRing value={100} size={96} />
            </View>
            <ProgressBar value={40} />
          </Block>

          <Block title="StatusChip / Badge / Avatar">
            <View style={s.wrap}>
              {TONES.map((t) => (
                <StatusChip key={t} tone={t} label={t} />
              ))}
            </View>
            <View style={s.wrap}>
              <Badge count={3} />
              <Badge count={120} />
              <Badge dot />
              <Badge count={2} tone="danger" />
              <Avatar name="Omar Tarek" />
              <Avatar name="عمر" size={32} />
            </View>
          </Block>

          <Block title="SectionHeader / Divider / Reveal">
            <SectionHeader title="Recent work" subtitle="A taste of what Vizo makes." center />
            <SectionHeader level={3} title="In-app heading" action={{ label: 'See all', onPress: () => {} }} />
            <Divider />
            <Reveal index={1}>
              <Text>Revealed (fade + rise)</Text>
            </Reveal>
          </Block>

          <Block title="States">
            <EmptyState icon="file" title="Nothing here yet" body="Files you share will show up here." action={{ label: 'Add files', onPress: () => {} }} />
            <ErrorState onRetry={() => {}} />
            <Skeleton height={20} />
            <Skeleton height={64} radius={24} />
            <OfflineBanner />
          </Block>

          <Block title="Sheet / Toast">
            <View style={s.wrap}>
              <Button variant="secondary" onPress={() => setSheet(true)}>
                Open sheet
              </Button>
              <Button variant="secondary" onPress={() => toast.show('Saved', { tone: 'success' })}>
                Toast
              </Button>
              <Button variant="secondary" onPress={() => toast.show('Something went wrong', { tone: 'error' })}>
                Error toast
              </Button>
            </View>
          </Block>

          <Block title="WhatsAppFab">
            <View style={s.fab}>
              <WhatsAppFab bottom={12} />
            </View>
          </Block>

          <Block title={`Icons (${Object.keys(ICONS).length})`}>
            <View style={s.icons}>
              {(Object.keys(ICONS) as IconName[]).map((n) => (
                <View key={n} style={s.icon}>
                  <Icon name={n} size={24} />
                  <Text variant="xs" numberOfLines={1}>
                    {n}
                  </Text>
                </View>
              ))}
            </View>
          </Block>

          <Touchable onPress={() => {}} accessibilityLabel="Touchable">
            <Text variant="small" muted>
              Touchable (48dp minimum, haptic tap)
            </Text>
          </Touchable>
        </View>
      </Screen>
      <Sheet visible={sheet} onClose={() => setSheet(false)} title="Bottom sheet">
        <Text muted>Drag the handle down, tap the scrim, or press back to dismiss.</Text>
        <Button variant="secondary" onPress={() => setSheet(false)}>
          Close
        </Button>
      </Sheet>
    </>
  );
}

export default function GalleryRoute() {
  return __DEV__ ? <Gallery /> : <Redirect href="/" />;
}
