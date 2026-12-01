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
        'flex h-14 items-center justify-center px-4',
        'bg-surface border-default border-b'
      )}
    >
      <h1 className="text-body text-lg font-semibold">{title}</h1>
    </header>
  );
}
