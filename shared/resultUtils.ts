import type { Failure, Success } from './result-types';

export function success(): Success<void>;
export function success<T>(data: T): Success<T>;
export function success<T>(data?: T): Success<T | void> {
  const successResult: Success<T | void> = { success: true, data: data as T };

  return successResult;
}

export function failure(error: string): Failure {
  const failureResult: Failure = { success: false, error };

  return failureResult;
}
