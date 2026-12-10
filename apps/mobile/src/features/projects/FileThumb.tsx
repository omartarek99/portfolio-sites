import { memo } from 'react';
import { StyleSheet, View } from 'react-native';
import { Image } from 'expo-image';
import type { FileItem } from '@vizo/shared';
import { useStyles, useTheme, type Theme } from '@/theme';
import { Icon, type IconName } from '@/ui';
import { mediaOf } from './files';

const makeStyles = ({ c }: Theme) =>
  StyleSheet.create({
    box: { alignItems: 'center', justifyContent: 'center', overflow: 'hidden', borderRadius: 12, borderWidth: 1, borderColor: c.border, backgroundColor: c.surfaceRaised },
    play: { position: 'absolute', alignItems: 'center', justifyContent: 'center', width: 28, height: 28, borderRadius: 14, backgroundColor: c.overlay },
  });

/** Square preview: the signed thumbnail for images/videos, a file-type glyph for everything else. Decorative (the row/card carries the label). */
export const FileThumb = memo(function FileThumb({ file, size }: { file: FileItem; size: number }) {
  const s = useStyles(makeStyles);
  const { c } = useTheme();
  const media = mediaOf(file);
  const icon: IconName = media === 'image' ? 'image' : media === 'video' ? 'video' : file.type === 'application/pdf' ? 'pdf' : 'file';
  return (
    <View style={[s.box, { width: size, height: size }]} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      {file.thumbUrl && media !== 'file' ? (
        <Image source={{ uri: file.thumbUrl }} style={StyleSheet.absoluteFill} contentFit="cover" transition={150} recyclingKey={file.id} accessibilityIgnoresInvertColors />
      ) : (
        <Icon name={icon} size={Math.round(size * 0.42)} color={c.muted} />
      )}
      {media === 'video' ? (
        <View style={s.play}>
          <Icon name="play" size={14} color="#fff" />
        </View>
      ) : null}
    </View>
  );
});
