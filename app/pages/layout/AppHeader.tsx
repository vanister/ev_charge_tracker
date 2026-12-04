import { clsx } from 'clsx';

type AppHeaderProps = {
  title: string;
};

export function AppHeader(props: AppHeaderProps) {
  const { title } = props;

  return (
    <header
      className={clsx(
        'fixed top-0 right-0 left-0 z-10',
        // Grows by the top safe area so the title stays clear of the status bar
        'flex h-[calc(3.5rem+var(--safe-top))] items-center justify-center',
        'px-4 pt-[var(--safe-top)]',
        'bg-surface border-default border-b'
      )}
    >
      <h1 className="text-body text-lg font-semibold">{title}</h1>
    </header>
  );
}
