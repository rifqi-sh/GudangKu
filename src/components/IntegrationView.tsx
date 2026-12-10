import { useState } from 'react';
import {
  AlertCircle,
  Check,
  CheckCircle2,
  Copy,
  Database,
  RefreshCw,
  Server,
  UploadCloud,
} from 'lucide-react';
import gasCodeRaw from '../../gas/Code.gs?raw';
import gasIndexHtmlRaw from '../../gas/index.html?raw';
import type { IntegrationConfig, ServerHealth } from '../types/warehouse';

interface IntegrationViewProps {
  config: IntegrationConfig;
  health: ServerHealth | null;
  spreadsheetName?: string;
  lastSync: string;
  busy: boolean;
  onTestConnection: (draft: IntegrationConfig) => Promise<string>;
  onConnectSheets: (draft: IntegrationConfig) => Promise<void>;
  onDisconnectSheets: () => void;
  onMigrateLocalToSheets: (draft: IntegrationConfig) => Promise<void>;
  onResetLocalData: () => void;
}

export function IntegrationView({
  config,
  health,
  spreadsheetName,
  lastSync,
  busy,
  onTestConnection,
  onConnectSheets,
  onDisconnectSheets,
  onMigrateLocalToSheets,
  onResetLocalData,
}: IntegrationViewProps) {
  const [gasUrl, setGasUrl] = useState(config.gasUrl);
  const [gasSecret, setGasSecret] = useState(config.gasSecret);
  const [activeGuideTab, setActiveGuideTab] = useState<'gas' | 'vercel'>('gas');
  const [activeCodeFile, setActiveCodeFile] = useState<'code.gs' | 'index.html'>('code.gs');
  const [copiedCode, setCopiedCode] = useState(false);
  const [copiedCurl, setCopiedCurl] = useState(false);
  const [feedback, setFeedback] = useState<{
    type: 'success' | 'error';
    message: string;
  } | null>(null);

  const draftConfig: IntegrationConfig = {
    mode: 'google-sheets',
    gasUrl: gasUrl.trim(),
    gasSecret: gasSecret.trim(),
  };

  const handleTest = async () => {
    setFeedback(null);
    try {
      const msg = await onTestConnection(draftConfig);
      setFeedback({ type: 'success', message: msg });
    } catch (err) {
      setFeedback({
        type: 'error',
        message: err instanceof Error ? err.message : 'Koneksi gagal.',
      });
    }
  };

  const handleSaveAndConnect = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    try {
      await onConnectSheets(draftConfig);
      setFeedback({
        type: 'success',
        message: 'Berhasil terhubung dan memuat data dari Google Sheets.',
      });
    } catch (err) {
      setFeedback({
        type: 'error',
        message: err instanceof Error ? err.message : 'Gagal menghubungkan.',
      });
    }
  };

  const handleMigrate = async () => {
    setFeedback(null);
    try {
      await onMigrateLocalToSheets(draftConfig);
      setFeedback({
        type: 'success',
        message:
          'Data awal berhasil dikirim ke Google Sheets dan mode live telah aktif.',
      });
    } catch (err) {
      setFeedback({
        type: 'error',
        message: err instanceof Error ? err.message : 'Migrasi gagal.',
      });
    }
  };

  const displayedCode = activeCodeFile === 'code.gs' ? gasCodeRaw : gasIndexHtmlRaw;

  const handleCopyCode = async () => {
    await navigator.clipboard.writeText(displayedCode);
    setCopiedCode(true);
    setTimeout(() => setCopiedCode(false), 2000);
  };

  const sampleVercelCurl = `curl -s "${typeof window !== 'undefined' ? window.location.origin : 'https://domain-anda.vercel.app'}/api/gas?action=bootstrap"`;

  const handleCopyCurl = async () => {
    await navigator.clipboard.writeText(sampleVercelCurl);
    setCopiedCurl(true);
    setTimeout(() => setCopiedCurl(false), 2000);
  };

  return (
    <div className="space-y-6">
      <div>
        <h2 className="font-display text-2xl font-bold text-zinc-900">
          Integrasi Google Sheets &amp; Vercel
        </h2>
        <p className="text-xs text-zinc-500 mt-0.5">
          Hubungkan Google Apps Script sebagai database utama dan deploy melalui Vercel Serverless API
        </p>
      </div>

      {/* Architecture Status Strip */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div className="bg-white border border-[#EAE6E0] rounded-2xl p-5">
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="text-xs font-medium text-zinc-500">
                Database Utama (Google Sheets + Apps Script)
              </p>
              <p className="mt-1.5 text-base font-bold text-zinc-900">
                {config.mode === 'google-sheets'
                  ? spreadsheetName || 'Terhubung ke Google Sheets'
                  : 'Mode Sandbox Lokal (Browser)'}
              </p>
              <p className="mt-1 text-xs text-zinc-500 tabular-nums">
                Sinkronisasi terakhir: {new Date(lastSync).toLocaleString('id-ID')}
              </p>
            </div>
            <div className="w-10 h-10 rounded-xl bg-[#FFF3ED] text-[#E87C52] flex items-center justify-center shrink-0">
              <Database className="w-5 h-5" />
            </div>
          </div>
        </div>

        <div className="bg-white border border-[#EAE6E0] rounded-2xl p-5">
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="text-xs font-medium text-zinc-500">
                Vercel Serverless Proxy (/api/gas)
              </p>
              <p className="mt-1.5 text-base font-bold text-zinc-900">
                {health?.envConfigured
                  ? 'Env Var GAS_WEB_APP_URL Aktif'
                  : 'Siap Proxy via Header / Env Var'}
              </p>
              <p className="mt-1 text-xs text-zinc-500">
                Runtime: {health?.runtime || 'node-express'} · Endpoint:{' '}
                <span className="font-mono">/api/gas</span>
              </p>
            </div>
            <div className="w-10 h-10 rounded-xl bg-[#E5DDFB] text-zinc-900 flex items-center justify-center shrink-0">
              <Server className="w-5 h-5" />
            </div>
          </div>
        </div>
      </div>

      {/* Connection Form */}
      <section className="bg-white border border-[#EAE6E0] rounded-2xl p-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-4 border-b border-[#F0EDE8]">
          <div>
            <h3 className="text-base font-bold text-zinc-900">
              Konfigurasi Koneksi Google Apps Script
            </h3>
            <p className="text-xs text-zinc-500 mt-0.5">
              Permintaan diteruskan melalui Vercel Serverless Route{' '}
              <span className="font-mono">/api/gas</span> agar bebas kendala CORS.
            </p>
          </div>
          {config.mode === 'google-sheets' && (
            <button
              type="button"
              onClick={onDisconnectSheets}
              className="text-xs font-semibold text-[#E87C52] hover:text-[#D76B42] underline self-start sm:self-auto whitespace-nowrap shrink-0"
            >
              Kembali ke Mode Lokal
            </button>
          )}
        </div>

        <form onSubmit={handleSaveAndConnect} className="mt-5 space-y-4">
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
            <div className="lg:col-span-2">
              <label
                htmlFor="gas-url"
                className="block text-xs font-medium text-zinc-700 mb-1.5"
              >
                Google Apps Script Web App URL
              </label>
              <input
                id="gas-url"
                type="url"
                value={gasUrl}
                onChange={(e) => setGasUrl(e.target.value)}
                placeholder="https://script.google.com/macros/s/AKfycb.../exec"
                disabled={Boolean(health?.envConfigured)}
                className="w-full px-3.5 py-2.5 text-sm font-mono bg-white border border-[#EAE6E0] rounded-xl focus:outline-none focus:ring-2 focus:ring-[#E87C52]/20 focus:border-[#E87C52] disabled:bg-[#FAF9F7] disabled:text-zinc-500"
              />
              {health?.envConfigured && (
                <p className="mt-1 text-xs text-emerald-700">
                  URL dikunci oleh Environment Variable server (GAS_WEB_APP_URL).
                </p>
              )}
            </div>

            <div>
              <label
                htmlFor="gas-secret"
                className="block text-xs font-medium text-zinc-700 mb-1.5"
              >
                API Secret Token (Opsional)
              </label>
              <input
                id="gas-secret"
                type="password"
                value={gasSecret}
                onChange={(e) => setGasSecret(e.target.value)}
                placeholder="Sesuai Script Properties API_SECRET"
                disabled={Boolean(health?.envConfigured)}
                className="w-full px-3.5 py-2.5 text-sm font-mono bg-white border border-[#EAE6E0] rounded-xl focus:outline-none focus:ring-2 focus:ring-[#E87C52]/20 focus:border-[#E87C52] disabled:bg-[#FAF9F7] disabled:text-zinc-500"
              />
            </div>
          </div>

          {feedback && (
            <div
              className={`flex items-start gap-2.5 p-3.5 rounded-xl border text-sm ${
                feedback.type === 'success'
                  ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                  : 'bg-red-50 border-red-200 text-red-800'
              }`}
            >
              {feedback.type === 'success' ? (
                <CheckCircle2 className="w-4 h-4 mt-0.5 shrink-0" />
              ) : (
                <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" />
              )}
              <span>{feedback.message}</span>
            </div>
          )}

          <div className="flex flex-wrap items-center gap-3 pt-1">
            <button
              type="button"
              onClick={handleTest}
              disabled={busy || (!gasUrl.trim() && !health?.envConfigured)}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-zinc-700 bg-white border border-[#EAE6E0] hover:bg-[#FAF9F7] disabled:opacity-50 rounded-xl transition-colors whitespace-nowrap shrink-0"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${busy ? 'animate-spin' : ''}`} />
              <span>Uji Koneksi</span>
            </button>

            <button
              type="submit"
              disabled={busy || (!gasUrl.trim() && !health?.envConfigured)}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#E87C52] hover:bg-[#D76B42] disabled:opacity-50 rounded-xl transition-colors whitespace-nowrap shrink-0"
            >
              <Database className="w-3.5 h-3.5" />
              <span>Simpan &amp; Hubungkan Sheets</span>
            </button>

            <button
              type="button"
              onClick={handleMigrate}
              disabled={busy || (!gasUrl.trim() && !health?.envConfigured)}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-zinc-900 bg-[#FCE277] hover:bg-[#FAD857] disabled:opacity-50 rounded-xl transition-colors whitespace-nowrap shrink-0"
            >
              <UploadCloud className="w-3.5 h-3.5" />
              <span>Ekspor Data Lokal ke Sheets</span>
            </button>

            {config.mode === 'local' && (
              <button
                type="button"
                onClick={onResetLocalData}
                className="ml-auto text-xs font-medium text-zinc-500 hover:text-zinc-900 whitespace-nowrap shrink-0"
              >
                Reset Data Sandbox Lokal
              </button>
            )}
          </div>
        </form>
      </section>

      {/* Setup Documentation & Code.gs */}
      <section className="bg-white border border-[#EAE6E0] rounded-2xl overflow-hidden">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 px-6 py-4 border-b border-[#F0EDE8]">
          <div>
            <h3 className="text-base font-bold text-zinc-900">
              Panduan Pemasangan Google Apps Script &amp; Vercel
            </h3>
            <p className="text-xs text-zinc-500 mt-0.5">
              Ikuti langkah berikut untuk menghubungkan Google Sheets dan men-deploy ke Vercel.
            </p>
          </div>
          <div className="inline-flex items-center p-1 bg-[#F4F2EE] rounded-full self-start sm:self-auto">
            <button
              type="button"
              onClick={() => setActiveGuideTab('gas')}
              className={`px-3.5 py-1 text-xs font-semibold rounded-full transition-colors whitespace-nowrap shrink-0 ${
                activeGuideTab === 'gas'
                  ? 'bg-[#E87C52] text-white shadow-xs'
                  : 'text-zinc-600 hover:text-zinc-900'
              }`}
            >
              1. Google Apps Script
            </button>
            <button
              type="button"
              onClick={() => setActiveGuideTab('vercel')}
              className={`px-3.5 py-1 text-xs font-semibold rounded-full transition-colors whitespace-nowrap shrink-0 ${
                activeGuideTab === 'vercel'
                  ? 'bg-[#E87C52] text-white shadow-xs'
                  : 'text-zinc-600 hover:text-zinc-900'
              }`}
            >
              2. Integrasi Vercel
            </button>
          </div>
        </div>

        {activeGuideTab === 'gas' ? (
          <div className="p-6 space-y-5">
            <ol className="grid grid-cols-1 md:grid-cols-3 gap-4 text-sm text-zinc-700">
              <li className="border border-[#EAE6E0] rounded-xl p-4 bg-[#FAF9F7]">
                <p className="font-semibold text-zinc-900">01. Buat Google Sheets</p>
                <p className="mt-1 text-xs text-zinc-600 leading-relaxed">
                  Buka <span className="font-mono">sheets.new</span>, lalu masuk ke menu{' '}
                  <strong>Extensions &rarr; Apps Script</strong>. Skrip akan otomatis membuat tab{' '}
                  <span className="font-mono">Inventory</span>,{' '}
                  <span className="font-mono">Transactions</span>,{' '}
                  <span className="font-mono">Suppliers</span>, dan{' '}
                  <span className="font-mono">Users</span>.
                </p>
              </li>
              <li className="border border-[#EAE6E0] rounded-xl p-4 bg-[#FAF9F7]">
                <p className="font-semibold text-zinc-900">02. Tempel Code.gs &amp; index.html</p>
                <p className="mt-1 text-xs text-zinc-600 leading-relaxed">
                  Salin <span className="font-mono">Code.gs</span> ke editor Apps Script. Jika
                  ingin membuka UI langsung di Apps Script tanpa Vercel, tambahkan file{' '}
                  <strong>HTML</strong> bernama <span className="font-mono">index</span> lalu tempel{' '}
                  <span className="font-mono">gas/index.html</span>. Opsional: isi{' '}
                  <span className="font-mono">API_SECRET</span> di{' '}
                  <strong>Project Settings &rarr; Script Properties</strong>.
                </p>
              </li>
              <li className="border border-[#EAE6E0] rounded-xl p-4 bg-[#FAF9F7]">
                <p className="font-semibold text-zinc-900">03. Deploy Web App</p>
                <p className="mt-1 text-xs text-zinc-600 leading-relaxed">
                  Klik <strong>Deploy &rarr; New deployment &rarr; Web app</strong>. Pilih{' '}
                  <em>Execute as: Me</em> dan <em>Who has access: Anyone</em>, lalu salin URL{' '}
                  <span className="font-mono">/exec</span> ke formulir di atas.
                </p>
              </li>
            </ol>

            <div className="border border-[#EAE6E0] rounded-xl overflow-hidden">
              <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 bg-zinc-900 text-zinc-200">
                <div className="inline-flex items-center gap-1 bg-zinc-800 p-1 rounded-lg">
                  <button
                    type="button"
                    onClick={() => {
                      setActiveCodeFile('code.gs');
                      setCopiedCode(false);
                    }}
                    className={`px-3 py-1 text-xs font-mono rounded-md transition-colors ${
                      activeCodeFile === 'code.gs'
                        ? 'bg-[#E87C52] text-white font-semibold'
                        : 'text-zinc-300 hover:text-white'
                    }`}
                  >
                    gas/Code.gs
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setActiveCodeFile('index.html');
                      setCopiedCode(false);
                    }}
                    className={`px-3 py-1 text-xs font-mono rounded-md transition-colors ${
                      activeCodeFile === 'index.html'
                        ? 'bg-[#E87C52] text-white font-semibold'
                        : 'text-zinc-300 hover:text-white'
                    }`}
                  >
                    gas/index.html (UI)
                  </button>
                </div>
                <button
                  type="button"
                  onClick={handleCopyCode}
                  className="inline-flex items-center gap-1.5 px-3 py-1 text-xs font-medium bg-zinc-800 hover:bg-zinc-700 text-white rounded-lg transition-colors"
                >
                  {copiedCode ? (
                    <>
                      <Check className="w-3.5 h-3.5 text-emerald-400" />
                      <span>Tersalin</span>
                    </>
                  ) : (
                    <>
                      <Copy className="w-3.5 h-3.5" />
                      <span>Salin {activeCodeFile === 'code.gs' ? 'Code.gs' : 'index.html'}</span>
                    </>
                  )}
                </button>
              </div>
              <pre className="p-4 text-xs font-mono text-zinc-100 bg-zinc-950 overflow-x-auto max-h-80 leading-relaxed">
                <code>{displayedCode}</code>
              </pre>
            </div>
          </div>
        ) : (
          <div className="p-6 space-y-5 text-sm text-zinc-700">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="border border-[#EAE6E0] rounded-xl p-4 space-y-2 bg-[#FAF9F7]">
                <h4 className="font-semibold text-zinc-900">
                  1. Environment Variables di Vercel
                </h4>
                <p className="text-xs text-zinc-600 leading-relaxed">
                  Setelah mengunggah proyek ini ke GitHub dan mengimpornya di Vercel, buka{' '}
                  <strong>Project Settings &rarr; Environment Variables</strong> dan tambahkan:
                </p>
                <div className="bg-white border border-[#EAE6E0] rounded-lg p-3 font-mono text-xs space-y-1">
                  <div>
                    <span className="text-zinc-500">GAS_WEB_APP_URL=</span>
                    <span className="text-zinc-900">https://script.google.com/macros/s/.../exec</span>
                  </div>
                  <div>
                    <span className="text-zinc-500">GAS_API_SECRET=</span>
                    <span className="text-zinc-900">token-rahasia-anda</span>
                  </div>
                </div>
              </div>

              <div className="border border-[#EAE6E0] rounded-xl p-4 space-y-2 bg-[#FAF9F7]">
                <h4 className="font-semibold text-zinc-900">
                  2. Struktur Serverless &amp; Build Vercel
                </h4>
                <p className="text-xs text-zinc-600 leading-relaxed">
                  Repositori ini sudah dilengkapi <span className="font-mono">vercel.json</span>,{' '}
                  <span className="font-mono">api/gas.ts</span>, dan{' '}
                  <span className="font-mono">api/health.ts</span>. Vercel akan otomatis
                  membangun frontend ke <span className="font-mono">dist/</span> dan menjalankan
                  rute API serverless.
                </p>
              </div>
            </div>

            <div className="border border-[#EAE6E0] rounded-xl overflow-hidden">
              <div className="flex items-center justify-between px-4 py-2.5 bg-[#FAF9F7] border-b border-[#EAE6E0]">
                <span className="text-xs font-medium text-zinc-700">
                  Contoh Konsumsi Data Gudang dari Aplikasi Lain via Vercel API
                </span>
                <button
                  type="button"
                  onClick={handleCopyCurl}
                  className="inline-flex items-center gap-1.5 px-3 py-1 text-xs font-medium text-zinc-700 bg-white border border-[#EAE6E0] hover:bg-zinc-50 rounded-lg transition-colors"
                >
                  {copiedCurl ? (
                    <>
                      <Check className="w-3.5 h-3.5 text-emerald-600" />
                      <span>Tersalin</span>
                    </>
                  ) : (
                    <>
                      <Copy className="w-3.5 h-3.5" />
                      <span>Salin cURL</span>
                    </>
                  )}
                </button>
              </div>
              <pre className="p-4 text-xs font-mono text-zinc-800 bg-white overflow-x-auto leading-relaxed">
                <code>{`# Ambil seluruh data inventaris, mutasi, & pemasok dari Google Sheets via Vercel:\n${sampleVercelCurl}\n\n# Catat Barang Keluar (POST /api/gas):\ncurl -X POST -H "Content-Type: application/json" \\\n  -d '{"action":"recordMovement","movement":{"sku":"ELK-MON-024","type":"OUT","qty":2,"reference":"ORD-991","pic":"Admin"}}' \\\n  "${typeof window !== 'undefined' ? window.location.origin : 'https://domain-anda.vercel.app'}/api/gas"`}</code>
              </pre>
            </div>
          </div>
        )}
      </section>
    </div>
  );
}
