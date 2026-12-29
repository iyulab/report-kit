import { Locale } from '@iyulab/components/utilities/locale';

export type ReportMessageKey =
  | 'issues' | 'contents' | 'sources' | 'sourceCount' | 'made' | 'tried' | 'print' | 'older' | 'newer' | 'chooseIssue'
  | 'flawed' | 'flawedNote' | 'failed' | 'failedTitle' | 'seeOlder' | 'opening' | 'notOpened' | 'openAgain' | 'none' | 'year';

/** The words the viewer itself shows. An app changes or adds a language with `messages.register(locale, table)`. */
export const messages = Locale.namespace<ReportMessageKey>('@iyulab/report-kit');

messages.register('en', {
  issues: 'Issues',
  contents: 'Contents',
  sources: 'Sources',
  sourceCount: '{count} sources',
  made: 'Made {when}',
  tried: 'Tried {when}',
  print: 'Print',
  older: 'Older issue',
  newer: 'Newer issue',
  chooseIssue: 'Choose an issue, now {issue}',
  flawed: 'Flawed',
  flawedNote: 'Something in this report could not be drawn or checked.',
  failed: 'Not made',
  failedTitle: 'This issue could not be made',
  seeOlder: 'See the one before — {issue}',
  opening: 'Opening',
  notOpened: 'This issue could not be opened',
  openAgain: 'Open again',
  none: 'No reports yet',
  year: '{year}',
});

messages.register('ko', {
  issues: '회차',
  contents: '목차',
  sources: '출처',
  sourceCount: '출처 {count}개',
  made: '{when}에 만듦',
  tried: '{when}에 시도함',
  print: '인쇄',
  older: '앞 회차',
  newer: '다음 회차',
  chooseIssue: '회차 고르기, 지금 {issue}',
  flawed: '흠 있음',
  flawedNote: '이 리포트에는 그리지 못했거나 확인하지 못한 것이 있습니다.',
  failed: '못 만듦',
  failedTitle: '이 회차는 만들지 못했습니다',
  seeOlder: '앞 회차 보기 — {issue}',
  opening: '여는 중',
  notOpened: '이 회차를 열지 못했습니다',
  openAgain: '다시 열기',
  none: '아직 리포트가 없습니다',
  year: '{year}년',
});
