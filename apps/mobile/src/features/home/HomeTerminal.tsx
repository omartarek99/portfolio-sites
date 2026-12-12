import { memo, useCallback, useMemo, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { useRouter } from 'expo-router';
import { radii } from '@vizo/shared';
import { useTranslation } from '@/i18n';
import { routes } from '@/lib/routes';
import { useStyles, type Theme } from '@/theme';
import { Terminal, Text, Touchable, type TerminalEntry } from '@/ui';
import { NAVIGATE, SHOWCASE, appendEntry, runCommand, type TerminalText } from './terminal';

const makeStyles = ({ c }: Theme) =>
  StyleSheet.create({
    chips: { flexDirection: 'row', flexWrap: 'wrap', columnGap: 8, marginTop: 8 },
    hit: { justifyContent: 'center' }, // keeps the 48dp touch target around a slimmer pill
    chip: { paddingVertical: 8, paddingHorizontal: 12, borderRadius: radii.btn, borderWidth: 1, borderColor: c.border, backgroundColor: c.surface },
    cmd: { writingDirection: 'ltr' },
  });

/** A runnable command. Not a `Chip`: those announce "selected / not selected", and this is a plain action button. */
const CommandChip = memo(function CommandChip({ cmd, onRun }: { cmd: string; onRun: (cmd: string) => void }) {
  const { t } = useTranslation('home');
  const s = useStyles(makeStyles);
  return (
    <Touchable accessibilityLabel={t('terminal.run', { cmd })} onPress={() => onRun(cmd)} style={s.hit}>
      <View style={s.chip}>
        <Text variant="mono" style={s.cmd}>
          {cmd}
        </Text>
      </View>
    </Touchable>
  );
});

/** The interactive "meet Vizo" terminal: type a command or tap a chip. `contact` and `hire` also navigate. */
export function HomeTerminal() {
  const { t } = useTranslation(['home', 'site']);
  const s = useStyles(makeStyles);
  const router = useRouter();
  const [entries, setEntries] = useState<TerminalEntry[]>([]);

  const text = useMemo<TerminalText>(
    () => ({
      whoami: t('site:terminal.whoami'),
      ls: t('site:terminal.ls'),
      cat: t('site:terminal.cat'),
      help: t('home:terminal.help'),
      contact: t('home:terminal.contact'),
      hire: t('home:terminal.hire'),
      notFound: (cmd) => t('home:terminal.notFound', { cmd }),
    }),
    [t],
  );

  const run = useCallback(
    (input: string) => {
      if (!input.trim()) return;
      const { cmd, out, action } = runCommand(input, text);
      setEntries((prev) => (action === 'clear' ? [] : appendEntry(prev, { cmd, out })));
      if (action === 'contact') router.navigate(routes.contact());
      else if (action === 'hire') router.navigate(routes.projects());
    },
    [text, router],
  );

  return (
    <View>
      <Terminal entries={entries} onSubmit={run} typewriter />
      <View style={s.chips}>
        {[...SHOWCASE, ...NAVIGATE].map((cmd) => (
          <CommandChip key={cmd} cmd={cmd} onRun={run} />
        ))}
      </View>
    </View>
  );
}
