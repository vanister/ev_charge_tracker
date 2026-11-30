import type { ReactNode } from 'react';
import { useLocation } from 'react-router-dom';
import { PAGE_TRANSITION_DURATION } from '../../constants';

type PageTransitionProps = {
  children: ReactNode;
};

export function PageTransition(props: PageTransitionProps) {
  const location = useLocation();

  // Keyed by location so each navigation remounts the page and replays the enter animation
  return (
    <div
      key={location.key}
      className="page-transition animate-page-enter"
      style={{ animationDuration: `${PAGE_TRANSITION_DURATION}ms` }}
    >
      {props.children}
    </div>
  );
}
