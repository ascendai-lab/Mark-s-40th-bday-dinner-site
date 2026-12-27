export type AnswerKind = 'yes' | 'maybe' | 'no';

/** A maybe is saved as not attending, so it never takes a seat. Replies sent before there was a maybe have no such field. */
export const answerOf = (r: { attending: boolean; maybe?: boolean }): AnswerKind =>
  r.attending ? 'yes' : r.maybe ? 'maybe' : 'no';
