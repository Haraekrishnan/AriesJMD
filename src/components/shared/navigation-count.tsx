import { Badge } from '../ui/badge';

export function NavigationCount({ label, total, unlocks = 0 }: {
  label: string; total: number; unlocks?: number;
}) {
  const feedback = total - unlocks;
  const description = label === 'Account'
    ? [unlocks && `${unlocks} account unlock request${unlocks === 1 ? '' : 's'}`,
       feedback && `${feedback} unread feedback item${feedback === 1 ? '' : 's'}`].filter(Boolean).join(', ')
    : `${total} pending action${total === 1 ? '' : 's'} in ${label}`;
  return (
    <Badge variant="destructive" title={description} aria-label={description}
      className="min-h-6 min-w-6 text-center flex items-center justify-center px-1.5">
      {label === 'Account'
        ? [unlocks && `${unlocks} unlock${unlocks === 1 ? '' : 's'}`,
           feedback && `${feedback} feedback`].filter(Boolean).join(' · ')
        : total}
    </Badge>
  );
}
