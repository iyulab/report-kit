import { Locale } from '@iyulab/components/utilities/locale';
import { WORDS, type ReportMessageKey } from '../words.js';

export type { ReportMessageKey };

/** The words the viewer itself shows. An app changes or adds a language with `messages.register(locale, table)`. */
export const messages = Locale.namespace<ReportMessageKey>('@iyulab/report-kit');

messages.register('en', WORDS.en);
messages.register('ko', WORDS.ko);
