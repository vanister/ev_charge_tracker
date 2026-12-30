import { useEffect } from 'react';
import type { Result } from '../../shared/result-types';
import { useImmerState } from './useImmerState';

export type RecordFormStatus = 'loading' | 'notFound' | 'ready' | 'saving';

type RecordFormOptions<TForm> = {
  initialValues: TForm;
  // Reads the starting values, undefined when the record doesn't exist
  load?: () => Promise<TForm | undefined>;
  save: (values: TForm) => Promise<Result<unknown>>;
  onSaved: (values: TForm) => void | Promise<void>;
};

type RecordFormState<TForm> = {
  values: TForm;
  status: RecordFormStatus;
  error: string;
};

export function useRecordForm<TForm extends Record<string, string>>(
  options: RecordFormOptions<TForm>
) {
  const [state, setState] = useImmerState<RecordFormState<TForm>>({
    values: options.initialValues,
    status: options.load ? 'loading' : 'ready',
    error: ''
  });

  useEffect(() => {
    const loadValues = async () => {
      if (!options.load) {
        return;
      }

      const loaded = await options.load();

      setState((draft) => {
        draft.values = loaded ?? draft.values;
        draft.status = loaded ? 'ready' : 'notFound';
      });
    };

    loadValues();
    // Loads once on mount, a later run would overwrite what the user typed
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const setValues = (changes: Partial<TForm>) => {
    setState((draft) => {
      Object.assign(draft.values, changes);
      draft.error = '';
    });
  };

  const handleChange = (field: keyof TForm, value: string) => {
    setValues({ [field]: value } as Partial<TForm>);
  };

  const handleSubmit = async (e: React.SubmitEvent<HTMLFormElement>) => {
    e.preventDefault();

    setState((draft) => {
      draft.status = 'saving';
      draft.error = '';
    });

    const result = await options.save(state.values);

    if (!result.success) {
      setState((draft) => {
        draft.status = 'ready';
        draft.error = result.error;
      });
      return;
    }

    await options.onSaved(state.values);
  };

  const recordForm = { ...state, setValues, handleChange, handleSubmit };

  return recordForm;
}
