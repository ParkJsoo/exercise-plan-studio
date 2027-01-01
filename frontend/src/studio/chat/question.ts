// The consultation protocol and saved turn schema both count UTF-16 units.
export const QUESTION_LIMIT = 160;

export type InputIssue = {
  kind: 'whitespace' | 'too-long' | 'unrecognized';
  message: string;
};

export function questionIssue(text: string): InputIssue | undefined {
  if (text.length > QUESTION_LIMIT) {
    return {kind: 'too-long', message: '답변이 '+QUESTION_LIMIT+'자를 넘었어요. 내용을 나눠서 보내 주세요.'};
  }
  if (text && !text.trim()) {
    return {kind: 'whitespace', message: '공백만 입력했어요. 답변을 적어 주세요.'};
  }
}

export function canSubmit(text: string) {
  return !!text && !questionIssue(text);
}
