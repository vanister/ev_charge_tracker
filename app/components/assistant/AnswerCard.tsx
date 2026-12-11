import clsx from 'clsx';
import { ASSISTANT_NOT_ENOUGH_DATA } from '../../constants';
import type { AnswerCard as AnswerCardData } from '../../types/assistant-types';

type AnswerCardProps = {
  answer: AnswerCardData;
};

export function AnswerCard(props: AnswerCardProps) {
  const { title, rows, scope } = props.answer;

  return (
    <div
      className={clsx(
        'answer-card',
        'mt-2 w-full rounded-xl border',
        'bg-background border-default'
      )}
    >
      <p className="text-body border-default border-b p-3 text-sm font-semibold">{title}</p>

      <dl className="space-y-1 p-3 text-sm">
        {rows.map((row, index) => (
          // Labels can repeat, such as two deleted locations that are both Unknown
          <div key={`${row.label}-${index}`} className="flex justify-between gap-3">
            <dt className="text-body-secondary">{row.label}</dt>
            <dd
              className={clsx(
                'text-right',
                row.value === ASSISTANT_NOT_ENOUGH_DATA ? 'text-body-secondary' : 'text-body'
              )}
            >
              {row.value}
            </dd>
          </div>
        ))}
      </dl>

      <p className="text-body-secondary border-default border-t p-3 text-xs">{scope}</p>
    </div>
  );
}
