/** Chat tab of the active project: the #general channel. */
import { useRouter } from 'expo-router';
import { useRef } from 'react';
import { View } from 'react-native';
import { useTranslation } from '@/i18n';
import { useOverview } from '@/lib/queries';
import { routes } from '@/lib/routes';
import { useActiveProject } from '@/lib/session';
import { EmptyState } from '@/ui';
import { Conversation } from './Conversation';

function Channel({ projectId }: { projectId: string }) {
  const { t } = useTranslation('chat');
  const overview = useOverview(projectId).data;
  // the unread count as it was when the channel opened (marking as read zeroes it, the divider must stay)
  const unread = useRef<number | null>(null);
  if (unread.current === null && overview) unread.current = overview.project.unread.chat;
  return (
    <Conversation
      projectId={projectId}
      thread={null}
      unread={unread.current ?? 0}
      quickReplies
      showPinned
      emptyTitle={t('channel.emptyTitle')}
      emptyBody={t('channel.emptyBody')}
    />
  );
}

export default function ChatScreen() {
  const { t } = useTranslation('chat');
  const router = useRouter();
  const project = useActiveProject();
  if (!project) {
    return (
      <View style={{ flex: 1, justifyContent: 'center' }}>
        <EmptyState
          icon="message"
          title={t('channel.noProjectTitle')}
          body={t('channel.noProjectBody')}
          action={{ label: t('channel.toProjects'), onPress: () => router.navigate(routes.project()) }}
        />
      </View>
    );
  }
  return <Channel key={project.id} projectId={project.id} />;
}
