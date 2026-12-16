// The history of the objects a user visited (request 14, spec of
// 2026-12-16): on every site (owner, 2026-12-16: no site setting); each
// visitor switches it on for themselves. The page itself lives in the
// browser; the server sends the frame and the key.
import {RecordPage} from '@/components/back/record-page';
import {settings} from '@p-322/content';
import {historyKey} from '@/lib/history';
import {HistoryPage} from '@/components/history/history-page';

export default function History() {
  return (
    <div className="mx-auto w-full max-w-[1800px] px-4 py-8 sm:px-10">
      <RecordPage kind="history" />
      <HistoryPage storageKey={historyKey(settings.siteUrl)} />
    </div>
  );
}
