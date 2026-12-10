import { ASSISTANT_EMPTY_STATES } from '../../constants';
import type { AssistantArea } from '../../../shared/assistant-types';

type AssistantEmptyStateProps = {
  area: AssistantArea;
};

export function AssistantEmptyState(props: AssistantEmptyStateProps) {
  const { intro, examples } = ASSISTANT_EMPTY_STATES[props.area];

  return (
    <div className="assistant-empty-state text-body-tertiary space-y-2 text-sm">
      <p>{intro}</p>
      <p>Try {examples.map((example) => `“${example}”`).join(' or ')}.</p>
    </div>
  );
}
