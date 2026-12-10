import { useCallback } from 'react';
import { useTranslation } from '@/i18n';
import { useFmt } from '@/i18n/format';

/** "2–4 weeks" / "من 2 إلى 4 أسابيع": the plural form follows the upper bound, in both languages. */
export function useWeeks() {
  const { t } = useTranslation('services');
  const fmt = useFmt();
  return useCallback(
    ([from, to]: readonly [number, number]) => t('weeks', { count: to, from: fmt.num(from), to: fmt.num(to) }),
    [t, fmt],
  );
}
