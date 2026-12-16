// The history of the objects a user visited (request 14, spec of
// 2026-12-16): only for sites that turn it on. The page itself lives in the
// browser; the server sends the frame and the key.
import {RecordPage} from '@/components/back/record-page';
import {notFound} from 'next/navigation';
import {settings} from '@p-322/content';
import {historyKey} from '@/lib/history';
import {HistoryPage} from '@/components/history/history-page';

export default function History() {
  if (!settings.objectHistory) notFound();
  return (
    <div className="mx-auto w-full max-w-[1800px] px-4 py-8 sm:px-10">
      <RecordPage kind="history" />
      <HistoryPage storageKey={historyKey(settings.siteUrl)} />
    </div>
  );
}
