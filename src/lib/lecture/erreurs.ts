/** Échec de lecture : un message pour le cabinet, un détail pour la supervision. */
export class LectureError extends Error {
  constructor(
    readonly human: string,
    readonly technical: string,
    readonly retryable: boolean
  ) {
    super(technical);
  }
}
