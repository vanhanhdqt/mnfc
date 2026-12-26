/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useEffect, useRef, useState } from 'react';
import { AnalyzerView } from './components/AnalyzerView';
import { GuideLegalView } from './components/GuideLegalView';
import { Header, type StudioTab } from './components/Header';
import { HistoryView } from './components/HistoryView';
import { LocalWorkbenchView } from './components/LocalWorkbenchView';
import {
  appendExportedFormat,
  parseImportedHistoryJson,
  removeHistoryRecord,
  upsertHistoryRecord,
  type ExportFormatId,
  type HistoryRecord,
} from './core/historyStore';

const HISTORY_STORAGE_KEY = 'suno_studio_v1_history';

function loadInitialHistory(): HistoryRecord[] {
  try {
    const raw = window.localStorage.getItem(HISTORY_STORAGE_KEY);
    if (!raw) return [];
    return parseImportedHistoryJson(raw);
  } catch {
    return [];
  }
}

export default function App() {
  const [activeTab, setActiveTab] = useState<StudioTab>('analyzer');
  const [urlInput, setUrlInput] = useState('');
  const [history, setHistory] = useState<HistoryRecord[]>(loadInitialHistory);
  const urlInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    try {
      window.localStorage.setItem(HISTORY_STORAGE_KEY, JSON.stringify(history));
    } catch {
      // Ignore quota errors gracefully without crashing UI
    }
  }, [history]);

  const handleAddHistoryRecord = (record: HistoryRecord) => {
    setHistory((prev) => upsertHistoryRecord(prev, record));
  };

  const handleRecordExport = (recordId: string, format: ExportFormatId) => {
    setHistory((prev) => appendExportedFormat(prev, recordId, format));
  };

  const handleQuickNewLink = () => {
    setActiveTab('analyzer');
    window.setTimeout(() => {
      urlInputRef.current?.focus();
    }, 30);
  };

  const handleRetryFromHistory = (url: string) => {
    setUrlInput(url);
    setActiveTab('analyzer');
    window.setTimeout(() => {
      urlInputRef.current?.focus();
    }, 30);
  };

  return (
    <div className="min-h-screen flex flex-col bg-slate-50 text-slate-900">
      <Header
        activeTab={activeTab}
        historyCount={history.length}
        onSelectTab={setActiveTab}
        onQuickNewLink={handleQuickNewLink}
      />

      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-8 sm:px-6">
        {activeTab === 'analyzer' && (
          <AnalyzerView
            urlInput={urlInput}
            urlInputRef={urlInputRef}
            onChangeUrlInput={setUrlInput}
            onAddHistoryRecord={handleAddHistoryRecord}
            onRecordExport={handleRecordExport}
            onOpenLocalWorkbench={() => setActiveTab('local')}
          />
        )}

        {activeTab === 'local' && (
          <LocalWorkbenchView
            onAddHistoryRecord={handleAddHistoryRecord}
            onRecordExport={handleRecordExport}
          />
        )}

        {activeTab === 'history' && (
          <HistoryView
            records={history}
            onRetryUrl={handleRetryFromHistory}
            onDeleteRecord={(id) => setHistory((prev) => removeHistoryRecord(prev, id))}
            onClearAll={() => setHistory([])}
            onImportRecords={(imported) => setHistory(imported)}
          />
        )}

        {activeTab === 'guide' && <GuideLegalView />}
      </main>

      <footer className="border-t border-slate-200 bg-white">
        <div className="mx-auto flex max-w-6xl flex-col gap-2 px-4 py-5 text-xs text-slate-500 sm:flex-row sm:items-center sm:justify-between sm:px-6">
          <span>Suno Downloader Studio V1 — Xử lý trực tiếp trên trình duyệt</span>
          <div className="flex items-center gap-4">
            <button
              type="button"
              onClick={() => setActiveTab('local')}
              className="hover:text-slate-800 underline-offset-4 hover:underline"
            >
              Xử lý tệp cục bộ
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('guide')}
              className="hover:text-slate-800 underline-offset-4 hover:underline"
            >
              Minh bạch kỹ thuật &amp; Bản quyền
            </button>
          </div>
        </div>
      </footer>
    </div>
  );
}
