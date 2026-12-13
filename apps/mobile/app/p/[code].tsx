import { Redirect } from 'expo-router';
import LinkByCodeScreen from '@/features/projects/LinkByCodeScreen';
import { isDemo } from '@/lib/api';
import { routes } from '@/lib/routes';

/** Project-code links need the project API. Without one they would show demo data, so they open the real portal. */
export default function ProjectLink() {
  return isDemo ? <Redirect href={routes.projects()} /> : <LinkByCodeScreen />;
}
