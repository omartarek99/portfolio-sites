import type { ReactNode } from 'react';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { QueryClientProvider } from '@tanstack/react-query';
import i18next from 'i18next';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { DEMO_CODE, demoData, summarize } from '@vizo/shared';
import { bootI18n } from '@/i18n';
import { getApi } from '@/lib/api';
import { usePrefs } from '@/lib/prefs';
import { qk, queryClient } from '@/lib/queryClient';
import { routes } from '@/lib/routes';
import { session } from '@/lib/session';
import { ThemeProvider } from '@/theme';
import { TaskCard } from './TaskCard';
import { TaskDetailBody } from './TaskDetailBody';
import { WaitingOnMeCard } from './WaitingOnMeCard';
import { ltr } from './taskLogic';

jest.mock('react-native-reanimated', () => require('@/ui/reanimated.mock'));
const mockPush = jest.fn();
jest.mock('expo-router', () => ({ useScrollToTop: () => {}, useRouter: () => ({ push: mockPush }), Stack: { Screen: () => null } }));

const metrics = { frame: { x: 0, y: 0, width: 360, height: 800 }, insets: { top: 0, left: 0, right: 0, bottom: 0 } };
const Wrap = ({ children }: { children: ReactNode }) => (
  <SafeAreaProvider initialMetrics={metrics}>
    <ThemeProvider>
      <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
    </ThemeProvider>
  </SafeAreaProvider>
);

const { project, tasks } = demoData('en');
const task = (key: string) => tasks.find((t) => t.key === key)!;
let pid = '';

beforeAll(async () => {
  usePrefs.setState({ lang: 'en', mode: 'dark' });
  bootI18n();
  await session.link(await getApi().linkProject(DEMO_CODE));
  pid = project.id;
});
afterEach(() => act(async () => void (await i18next.changeLanguage('en'))));
afterAll(() => queryClient.clear()); // 7-day GC timers would keep the worker alive

describe('Waiting on me card', () => {
  it('lists what the client must act on and opens the task on tap', async () => {
    await render(<WaitingOnMeCard projectId={pid} />, { wrapper: Wrap });
    expect(await screen.findByText('Homepage hero design')).toBeOnTheScreen();
    expect(screen.getByText('Send your logo and bakery photos')).toBeOnTheScreen();
    expect(screen.getByText('Review and approve')).toBeOnTheScreen(); // client_review wording
    await fireEvent.press(screen.getByRole('button', { name: /Homepage hero design/ }));
    expect(mockPush).toHaveBeenCalledWith(routes.task(pid, 'tsk_2'));
  });

  it('renders nothing when there is nothing waiting', async () => {
    queryClient.setQueryData(qk.overview('quiet'), { ...summarize(project, tasks), waitingOnMe: [] });
    await render(<WaitingOnMeCard projectId="quiet" />, { wrapper: Wrap });
    expect(screen.queryByRole('header')).toBeNull(); // no card at all
    expect(screen.queryByText('Waiting on you')).toBeNull();
  });
});

describe('Task card', () => {
  it('speaks key, title, status, priority, assignee and blocked reason', async () => {
    await render(<TaskCard task={task('VZ-8')} onOpen={jest.fn()} />, { wrapper: Wrap });
    const card = screen.getByRole('button', { name: /Blocked: Waiting for client content/ });
    expect(card.props.accessibilityLabel).toContain('WhatsApp order button');
    expect(card.props.accessibilityLabel).toContain('Medium priority');
    expect(card.props.accessibilityLabel).toContain('Assigned to Vizo team');
  });
});

describe('Task detail checklist', () => {
  const onToggle = jest.fn();
  beforeEach(() => onToggle.mockClear());

  it("client's own items are real checkboxes with state; Omar's items are disabled and say why", async () => {
    await render(<TaskDetailBody task={{ ...task('VZ-3'), checklist: [...task('VZ-3').checklist, { id: 'c9', text: 'Send menu PDF', done: false, assignee: 'client' }] }} projectId={pid} kind="website" ticking={new Set()} sent={[]} onToggle={onToggle} />, { wrapper: Wrap });
    const mine = screen.getByRole('checkbox', { name: 'Send menu PDF' });
    expect(mine).not.toBeChecked();
    expect(mine).toBeEnabled();
    const omars = screen.getByRole('checkbox', { name: 'Categories' });
    expect(omars).toBeChecked();
    expect(omars).toBeDisabled();
    expect(screen.getAllByText("Vizo's step").length).toBeGreaterThan(0); // visible reason, not only a hint
    await fireEvent.press(mine);
    expect(onToggle).toHaveBeenCalledTimes(1);
  });

  it('shows the thread preview, history and a way into the thread', async () => {
    await render(<TaskDetailBody task={task('VZ-2')} projectId={pid} kind="website" ticking={new Set()} sent={[]} onToggle={onToggle} />, { wrapper: Wrap });
    expect(await screen.findByText('Good catch — I will raise it from 28 to 34 px.')).toBeOnTheScreen();
    expect(await screen.findByText(`Vizo team moved ${ltr('VZ-2')} to Client review · 3 hours ago`)).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('button', { name: 'Open thread' }));
    expect(mockPush).toHaveBeenCalledWith(routes.thread(pid, 'task', 'tsk_2'));
  });
});

describe('Arabic', () => {
  it('uses the right plural form for task counts and Arabic status words', async () => {
    await act(async () => void (await i18next.changeLanguage('ar')));
    const count = (n: number) => i18next.t('tasks:taskCount', { count: n, n: String(n) });
    expect([count(0), count(1), count(2), count(3), count(11), count(100)]).toEqual(['لا مهام', 'مهمة واحدة', 'مهمتان', '3 مهام', '11 مهمة', '100 مهمة']);
    await render(<TaskCard task={task('VZ-2')} onOpen={jest.fn()} />, { wrapper: Wrap });
    expect(screen.getByRole('button', { name: /مراجعة العميل/ })).toBeOnTheScreen();
  });
});
