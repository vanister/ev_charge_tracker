import type { ReactNode } from 'react';
import type { AddEditFormStatus } from '../hooks/useAddEditForm';
import { Button } from './Button';
import { EmptyState } from './EmptyState';
import { FormFooter } from './FormFooter';

type AddEditFormPageProps = {
  formId: string;
  status: AddEditFormStatus;
  // What the record is called, such as "Vehicle"
  recordName: string;
  backLabel: string;
  submitLabel: string;
  onCancel: () => void;
  children: ReactNode;
};

export function AddEditFormPage(props: AddEditFormPageProps) {
  const isSaving = props.status === 'saving';

  if (props.status === 'loading') {
    return (
      <div className="add-edit-form-page flex min-h-100 items-center justify-center">
        <div className="text-body-secondary">Loading...</div>
      </div>
    );
  }

  if (props.status === 'notFound') {
    return (
      <EmptyState
        title={`${props.recordName} Not Found`}
        message={`The ${props.recordName.toLowerCase()} you're trying to edit could not be found.`}
        actionLabel={props.backLabel}
        onAction={props.onCancel}
      />
    );
  }

  return (
    <div className="add-edit-form-page mx-auto max-w-2xl px-4 pt-8 pb-20">
      {props.children}

      <FormFooter>
        <div className="flex gap-3">
          <Button
            type="button"
            variant="secondary"
            fullWidth
            onClick={props.onCancel}
            disabled={isSaving}
          >
            Cancel
          </Button>
          <Button form={props.formId} type="submit" variant="primary" fullWidth disabled={isSaving}>
            {isSaving ? 'Saving...' : props.submitLabel}
          </Button>
        </div>
      </FormFooter>
    </div>
  );
}
